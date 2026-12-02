/**
 * Fase 4 — HU02 "Notificações por E-mail de Pendências Comprobatórias".
 *
 * Fonte ÚNICA das pendências que geram cobrança por e-mail (RF001). Não cria pendência nova (RN006):
 * cada tipo é um adaptador de leitura sobre o que o sistema já identifica.
 *  - Comprovante mensal não enviado / competência incompleta → `competencias-pendentes.ts`.
 *  - Correção solicitada, documento complementar, complementação de ressarcimento, requerimentos e
 *    planilha com correção → `getSolicitacoesComplementares` (estado "aguardando envio").
 *  - Documento periódico (matrícula, IRPF, laudo) → `pendencias-documentais.ts`.
 *  - Planilha mensal não enviada → `planilhas-associacao.ts` (competências fechadas sem planilha).
 *  - Conferência pendente após a leitura da IA → comprovantes `aguardando_conferencia` (definição da
 *    GERDAB, 02/12/2026: prazo da competência, régua normal, encerra na confirmação; substituir o
 *    comprovante encerra esta e abre outra quando a nova leitura terminar).
 *
 * Régua (RN005), consolidação diária por destinatário (RN002), encerramento automático (RN003: a
 * pendência atendida deixa de ser listada pela fonte), histórico por pendência (RN007) e lote (4.6).
 * O envio é SIMULADO (nenhum e-mail sai do protótipo). O controle "Simular processamento do dia"
 * (Gerência) grava avisos/e-mails marcados como simulação, que podem ser desfeitos.
 */
import { anexarEvento } from "./auditoria";
import {
  beneficiariosPagamento,
  competenciasFechadas,
  formatCompetencia,
  servidorAtual,
  servidoresList,
} from "./mock-data";
import { PROSAUDE_STORAGE_KEYS, getComprovantesUnificados, loadObservacoesGerdab } from "./prosaude-storage";
import { getBeneficiariosFaltantes, getCompetenciasPendentes } from "./competencias-pendentes";
import { getSolicitacoesComplementares, type SolicitacaoComplementar } from "./acompanhamento-documental";
import { DESCRICAO_CONSEQUENCIA, getPendenciasDocumentaisDoServidor } from "./pendencias-documentais";
import { ASSOCIACOES_MODELO, getPlanilhaAssociacao } from "./planilhas-associacao";
import { segundoDiaUtilMesSeguinte } from "./prazo-competencia";
import { getConfiguracaoEmail, MARCADOR_LISTA_PENDENCIAS, modeloPadraoDoTipo, preencherCampos, type ModeloEmail } from "./email-relatorios";

/* ── Tipos ──────────────────────────────────────────────────────────────────────────────────── */

export type TipoPendenciaNotificavel =
  | "comprovante_nao_enviado"
  | "competencia_incompleta"
  | "correcao_comprovante"
  | "documento_complementar"
  | "documento_periodico"
  | "complementacao_ressarcimento"
  | "planilha_associacao"
  | "conferencia_pendente";

export const ROTULO_TIPO_PENDENCIA: Record<TipoPendenciaNotificavel, string> = {
  comprovante_nao_enviado: "Comprovante mensal não enviado",
  competencia_incompleta: "Competência incompleta",
  correcao_comprovante: "Correção solicitada no comprovante",
  documento_complementar: "Documento complementar solicitado",
  documento_periodico: "Documento periódico com prazo",
  complementacao_ressarcimento: "Complementação de ressarcimento de meses anteriores",
  planilha_associacao: "Planilha mensal não enviada ou com correção",
  conferencia_pendente: "Conferência pendente após a leitura da IA",
};

export const TIPOS_PENDENCIA_NOTIFICAVEL = Object.keys(ROTULO_TIPO_PENDENCIA) as TipoPendenciaNotificavel[];

export interface DestinatarioCobranca {
  /** `servidor:<nome>` ou `associacao:<nome>`. */
  id: string;
  tipo: "servidor" | "associacao";
  nome: string;
  /** Ausente = "Sem e-mail para notificação" (5.1). */
  email?: string;
}

export type SituacaoPrazo = "a_vencer" | "vence_hoje" | "vencida" | "sem_prazo";
export const ROTULO_SITUACAO_PRAZO: Record<SituacaoPrazo, string> = { a_vencer: "A vencer", vence_hoje: "Vence hoje", vencida: "Vencida", sem_prazo: "Sem prazo" };

export interface PendenciaNotificavel {
  /** Estável enquanto a mesma pendência estiver aberta; um novo pedido (recusa/reenvio) gera outro id (4.4). */
  id: string;
  tipo: TipoPendenciaNotificavel;
  destinatario: DestinatarioCobranca;
  /** Titular ou dependente (ou a associação, para a planilha). */
  beneficiario: string;
  acao: string;
  /** "AAAA-MM-DD" (dia local) ou null quando não há prazo. */
  prazo: string | null;
  consequencia?: string;
  /** Caminho do Portal do Servidor ou da Área da Associação onde a ação é feita (RF004). */
  link: string;
  /** "AAAA-MM-DD" — dia em que a pendência foi aberta (aviso de abertura). */
  abertura: string;
  origem: string;
}

export type TipoAviso = "abertura" | "lembrete" | "vencimento" | "pos_prazo" | "lote" | "manual";
export const ROTULO_TIPO_AVISO: Record<TipoAviso, string> = {
  abertura: "Abertura",
  lembrete: "Lembrete",
  vencimento: "Vencimento",
  pos_prazo: "Pós-prazo",
  lote: "Lote",
  manual: "Manual",
};

/** Avisos da régua (automáticos). Lote e manual são cobranças da GERDAB e não entram na régua. */
const ehAutomatico = (a: Pick<AvisoPendencia, "tipo">) => a.tipo !== "lote" && a.tipo !== "manual";

export interface AvisoPendencia {
  id: string;
  pendenciaId: string;
  tipoPendencia: TipoPendenciaNotificavel;
  destinatarioId: string;
  emailId: string;
  /** Dia do processamento ("AAAA-MM-DD"); na simulação, o dia simulado. */
  dia: string;
  dataHora: string;
  tipo: TipoAviso;
  situacao: "enviado" | "falhou";
  /** Nova tentativa após falha de entrega (5.2). */
  retentativa?: boolean;
  simulacao: boolean;
}

export interface ItemEmailCobranca {
  pendenciaId: string;
  tipoPendencia: TipoPendenciaNotificavel;
  tipoAviso: TipoAviso;
  beneficiario: string;
  acao: string;
  prazo: string | null;
  situacaoPrazo: SituacaoPrazo;
  consequencia?: string;
  link: string;
}

export interface EmailCobranca {
  id: string;
  dia: string;
  dataHora: string;
  origem: "automatico" | "lote" | "manual";
  /** E-mail de origem quando for reenvio (Configurações › E-mails enviados). */
  reenvioDe?: string;
  /** Endereços efetivamente usados (cobrança manual pode trocar ou incluir endereços). */
  enderecos?: string[];
  copia?: string[];
  simulacao: boolean;
  remetente: string;
  destinatario: DestinatarioCobranca;
  assunto: string;
  corpo: string;
  itens: ItemEmailCobranca[];
  situacao: "enviado" | "falhou";
  motivoFalha?: string;
  modeloId?: string;
  modeloVersao?: number;
  usuario: string;
  perfil: string;
}

/* ── Datas (dia local "AAAA-MM-DD") ─────────────────────────────────────────────────────────── */

const pad = (n: number) => String(n).padStart(2, "0");
export function diaLocal(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function dataDoDia(dia: string): Date {
  const [a, m, d] = dia.split("-").map(Number);
  return new Date(a, m - 1, d, 12);
}
/** Dias corridos de `de` até `ate` (positivo quando `ate` é depois). */
export function diferencaDias(de: string, ate: string): number {
  return Math.round((dataDoDia(ate).getTime() - dataDoDia(de).getTime()) / 86_400_000);
}
export function somarDias(dia: string, n: number): string {
  const d = dataDoDia(dia);
  d.setDate(d.getDate() + n);
  return diaLocal(d);
}
export function formatarDia(dia: string): string {
  return dia.split("-").reverse().join("/");
}
/** Dia seguinte ao fim da competência ("AAAA-MM" → 1º dia do mês seguinte). */
function inicioMesSeguinte(competencia: string): string {
  const [a, m] = competencia.split("-").map(Number);
  return m === 12 ? `${a + 1}-01-01` : `${a}-${pad(m + 1)}-01`;
}
const prazoDaCompetencia = (competencia: string) => diaLocal(segundoDiaUtilMesSeguinte(competencia));

export function situacaoDoPrazo(prazo: string | null, dia: string): SituacaoPrazo {
  if (!prazo) return "sem_prazo";
  const d = diferencaDias(dia, prazo);
  return d > 0 ? "a_vencer" : d === 0 ? "vence_hoje" : "vencida";
}

/* ── Destinatários (e-mails do Cadastro — fictícios) ───────────────────────────────────────── */

/** Representantes das associações — DADOS DEMONSTRATIVOS. A ASSEFAZ fica sem e-mail de propósito,
 *  para demonstrar "Sem e-mail para notificação" (HU02, 5.1). */
const REPRESENTANTES_ASSOCIACAO: Record<string, { email?: string }> = {
  Assetran: { email: "representante.assetran@email-demo.org.br" },
  Assefaz: {},
};

function normalizarAssociacao(nome: string): string {
  const n = nome.trim().toLowerCase();
  return ASSOCIACOES_MODELO.find((a) => a.toLowerCase() === n) ?? nome.trim();
}

export function destinatarioServidor(nome: string): DestinatarioCobranca {
  const email =
    beneficiariosPagamento.find((b) => b.parentesco === "Titular" && b.nome === nome)?.email ??
    servidoresList.find((s) => s.nome === nome)?.email ??
    (servidorAtual.nome === nome ? servidorAtual.email : undefined);
  return { id: `servidor:${nome}`, tipo: "servidor", nome, email: email || undefined };
}

export function destinatarioAssociacao(nome: string): DestinatarioCobranca {
  const assoc = normalizarAssociacao(nome);
  return { id: `associacao:${assoc}`, tipo: "associacao", nome: assoc.toUpperCase(), email: REPRESENTANTES_ASSOCIACAO[assoc]?.email };
}

const titularPortal = () => beneficiariosPagamento.find((b) => b.parentesco === "Titular");
const nomeBeneficiario = (id: string) => beneficiariosPagamento.find((b) => b.id === id)?.nome ?? id;

/* ── Adaptadores (RF001) ────────────────────────────────────────────────────────────────────── */

function deCompetencias(): PendenciaNotificavel[] {
  const titular = titularPortal();
  if (!titular || titular.situacao === "inativo") return [];
  const dest = destinatarioServidor(titular.nome);
  const out: PendenciaNotificavel[] = [];
  // RN004: integrantes com comprovação coletiva já ficam fora de `getBeneficiariosFaltantes`; a competência
  // sem envio é do grupo individual (titular), e a cobrança da associação vem da planilha.
  for (const comp of getCompetenciasPendentes()) {
    out.push({
      id: `comp-nao-enviado-${comp}`,
      tipo: "comprovante_nao_enviado",
      destinatario: dest,
      beneficiario: `${titular.nome} e dependentes do envio individual`,
      acao: `Enviar o comprovante mensal de ${formatCompetencia(comp)}`,
      prazo: prazoDaCompetencia(comp),
      link: "/servidor/pagamentos",
      abertura: inicioMesSeguinte(comp),
      origem: "Módulo de Pagamento",
    });
  }
  const competenciasComEnvio = [...new Set(getComprovantesUnificados().map((c) => c.competencia))];
  for (const comp of competenciasComEnvio) {
    for (const f of getBeneficiariosFaltantes(comp)) {
      const ben = beneficiariosPagamento.find((b) => b.id === f.beneficiarioId);
      if (!ben || ben.situacao === "inativo") continue; // 5.4
      out.push({
        id: `comp-incompleta-${comp}-${f.beneficiarioId}`,
        tipo: "competencia_incompleta",
        destinatario: dest,
        beneficiario: ben.nome,
        acao: f.motivo === "sem_comprovante" ? `Enviar o documento de ${ben.nome} em ${formatCompetencia(comp)}` : `Reenviar documento legível de ${ben.nome} em ${formatCompetencia(comp)}`,
        prazo: prazoDaCompetencia(comp),
        link: "/servidor/pagamentos",
        abertura: inicioMesSeguinte(comp),
        origem: "Módulo de Pagamento",
      });
    }
  }
  return out;
}

function deConferencias(): PendenciaNotificavel[] {
  const titular = titularPortal();
  if (!titular) return [];
  return getComprovantesUnificados()
    .filter((c) => c.status === "aguardando_conferencia")
    .map((c) => ({
      id: `conf-${c.id}`,
      tipo: "conferencia_pendente" as const,
      destinatario: destinatarioServidor(titular.nome),
      beneficiario: c.beneficiarioIds.map(nomeBeneficiario).join(", "),
      acao: `Conferir os dados lidos do comprovante de ${formatCompetencia(c.competencia)} e confirmar o envio`,
      prazo: prazoDaCompetencia(c.competencia),
      link: `/servidor/pagamentos/conferir/${c.id}`,
      abertura: diaLocal(new Date(c.leituraConcluiEm ?? c.dataEnvio)),
      origem: "Módulo de Pagamento",
    }));
}

function tipoDaComplementar(s: SolicitacaoComplementar): TipoPendenciaNotificavel {
  if (s.id.startsWith("comp-corr-")) return "correcao_comprovante";
  if (s.id.startsWith("ress-")) return "complementacao_ressarcimento";
  if (s.id.startsWith("plan-")) return "planilha_associacao";
  return "documento_complementar";
}

function linkDaComplementar(s: SolicitacaoComplementar, assoc: boolean): string {
  if (s.id.startsWith("comp-")) return "/servidor/pagamentos";
  if (s.id.startsWith("ress-")) return assoc ? "/associacao/retroativo" : "/servidor/pagamentos";
  if (s.id.startsWith("plan-")) return "/associacao/upload";
  if (s.id.startsWith("req-serv-")) return "/servidor/inicio";
  return "/associacao/gerenciamento";
}

function deComplementares(): PendenciaNotificavel[] {
  return getSolicitacoesComplementares()
    .filter((s) => s.estado === "aguardando_envio" && s.destinatario)
    .map((s) => {
      const assoc = s.destinatario!.tipo === "associacao";
      return {
        // O dia do pedido entra no id: um novo pedido (recusa ou reenvio) abre outra pendência e a régua recomeça (4.4).
        id: `${s.id}@${s.data.slice(0, 10)}`,
        tipo: tipoDaComplementar(s),
        destinatario: assoc ? destinatarioAssociacao(s.destinatario!.nome) : destinatarioServidor(s.destinatario!.nome),
        beneficiario: s.servidor,
        acao: `${s.titulo}: ${s.documento}`,
        prazo: null,
        link: linkDaComplementar(s, assoc),
        abertura: diaLocal(new Date(s.data)),
        origem: s.origem,
      };
    });
}

function deDocumentosPeriodicos(hoje: Date): PendenciaNotificavel[] {
  const observacoes = loadObservacoesGerdab().filter((o) => o.tipo === "solicitacao_documento" && o.servidorMatricula === servidorAtual.matricula);
  const out: PendenciaNotificavel[] = [];
  for (const destino of ["servidor", "associacao"] as const) {
    for (const p of getPendenciasDocumentaisDoServidor(servidorAtual.matricula, destino, hoje)) {
      // Pendência de sistema: abertura = primeira solicitação registrada (automática) para o mesmo documento e beneficiário.
      const primeira = observacoes
        .filter((o) => o.documento === p.documento && (o.beneficiarioId === p.dependenteId || (!p.dependenteId && o.beneficiarioId === "titular")))
        .map((o) => o.criadoEm)
        .sort()[0];
      const destinatario =
        destino === "associacao" ? destinatarioAssociacao(servidorAtual.associacao !== "—" ? servidorAtual.associacao : "Associação não identificada") : destinatarioServidor(servidorAtual.nome);
      out.push({
        id: `doc-${p.id}`,
        tipo: "documento_periodico",
        destinatario,
        beneficiario: p.dependenteNome ?? servidorAtual.nome,
        acao: `Enviar ${p.documento}${p.prazo ? ` (${p.prazo.texto})` : ""}`,
        prazo: p.prazo ? diaLocal(p.prazo.data) : null,
        consequencia: p.prazo ? DESCRICAO_CONSEQUENCIA[p.consequencia] : undefined,
        link: destino === "associacao" ? "/associacao/gerenciamento" : "/servidor/dependentes",
        abertura: diaLocal(new Date(primeira ?? p.criadoEm)),
        origem: "Documentação e Pendências",
      });
    }
  }
  return out;
}

/** Planilha mensal NÃO enviada: competências fechadas sem planilha da associação. Prazo: o mesmo
 *  encerramento da competência (2º dia útil do mês seguinte) — interpretação a confirmar com a GERDAB. */
function dePlanilhasNaoEnviadas(): PendenciaNotificavel[] {
  const out: PendenciaNotificavel[] = [];
  for (const assoc of ASSOCIACOES_MODELO) {
    for (const comp of competenciasFechadas) {
      if (getPlanilhaAssociacao(assoc, comp)) continue;
      out.push({
        id: `plan-nao-enviada-${assoc}-${comp}`,
        tipo: "planilha_associacao",
        destinatario: destinatarioAssociacao(assoc),
        beneficiario: `Beneficiários vinculados à ${assoc.toUpperCase()}`,
        acao: `Enviar a planilha mensal de ${formatCompetencia(comp)}`,
        prazo: prazoDaCompetencia(comp),
        link: "/associacao/upload",
        abertura: inicioMesSeguinte(comp),
        origem: "Envio mensal das associações",
      });
    }
  }
  return out;
}

/** Pendências comprobatórias abertas na data (sem duplicar — RF001). Abertas depois de `dia` ficam de fora. */
export function getPendenciasNotificaveis(dia: string = diaLocal(new Date())): PendenciaNotificavel[] {
  if (typeof window === "undefined") return [];
  const hoje = dataDoDia(dia);
  const todas = [...deConferencias(), ...deCompetencias(), ...deComplementares(), ...deDocumentosPeriodicos(hoje), ...dePlanilhasNaoEnviadas()];
  const vistos = new Set<string>();
  return todas.filter((p) => {
    if (vistos.has(p.id) || p.abertura > dia) return false;
    vistos.add(p.id);
    return true;
  });
}

/* ── Régua de lembretes (Gerência — RN005) ─────────────────────────────────────────────────── */

export interface ParametrosRegua {
  /** Lembrete N dias antes do prazo. */
  diasAntes: number;
  /** Após o prazo: a cada N dias... */
  intervaloPosPrazo: number;
  /** ...até este número de lembretes. */
  limitePosPrazo: number;
  /** Sem prazo: a cada N dias após a abertura... */
  frequenciaSemPrazo: number;
  /** ...até este número de lembretes. */
  limiteSemPrazo: number;
}

/** Valores iniciais DEMONSTRATIVOS — os definitivos são informados pela GERDAB (HU02, 10.4). */
export const REGUA_PADRAO: ParametrosRegua = { diasAntes: 3, intervaloPosPrazo: 3, limitePosPrazo: 3, frequenciaSemPrazo: 7, limiteSemPrazo: 4 };
/** Tentativas de entrega antes de marcar "Falha de notificação" (5.2) — valor demonstrativo. */
export const LIMITE_TENTATIVAS_ENTREGA = 3;

export const ROTULO_PARAMETRO_REGUA: Record<keyof ParametrosRegua, string> = {
  diasAntes: "Lembrete antes do prazo (dias)",
  intervaloPosPrazo: "Após o prazo: a cada (dias)",
  limitePosPrazo: "Após o prazo: limite de lembretes",
  frequenciaSemPrazo: "Sem prazo: a cada (dias)",
  limiteSemPrazo: "Sem prazo: limite de lembretes",
};

export interface AlteracaoRegua {
  dataHora: string;
  usuario: string;
  tipo: TipoPendenciaNotificavel;
  parametro: keyof ParametrosRegua;
  de: number;
  para: number;
  justificativa: string;
}

interface ReguaArmazenada {
  porTipo: Partial<Record<TipoPendenciaNotificavel, ParametrosRegua>>;
  historico: AlteracaoRegua[];
}

function ler<T>(chave: string, padrao: T): T {
  if (typeof window === "undefined") return padrao;
  try {
    const raw = localStorage.getItem(chave);
    return raw ? (JSON.parse(raw) as T) : padrao;
  } catch {
    return padrao;
  }
}
function gravar(chave: string, valor: unknown) {
  if (typeof window !== "undefined") localStorage.setItem(chave, JSON.stringify(valor));
}

export function getRegua(tipo: TipoPendenciaNotificavel): ParametrosRegua {
  return { ...REGUA_PADRAO, ...ler<ReguaArmazenada>(PROSAUDE_STORAGE_KEYS.reguaLembretes, { porTipo: {}, historico: [] }).porTipo[tipo] };
}

export function getHistoricoRegua(): AlteracaoRegua[] {
  return ler<ReguaArmazenada>(PROSAUDE_STORAGE_KEYS.reguaLembretes, { porTipo: {}, historico: [] }).historico;
}

/** Só a Gerência mantém a régua; toda alteração exige justificativa e fica no histórico (RF008). */
export function alterarRegua(perfil: string, usuario: string, tipo: TipoPendenciaNotificavel, novos: ParametrosRegua, justificativa: string): AlteracaoRegua[] {
  if (perfil !== "gerencia") throw new Error("Somente a Gerência mantém a régua de lembretes.");
  if (!justificativa.trim()) throw new Error("Informe a justificativa da alteração.");
  for (const [k, v] of Object.entries(novos)) {
    if (!Number.isInteger(v) || v < (k === "diasAntes" ? 0 : 1)) throw new Error(`Valor inválido em "${ROTULO_PARAMETRO_REGUA[k as keyof ParametrosRegua]}".`);
  }
  const atual = getRegua(tipo);
  const dataHora = new Date().toISOString();
  const mudancas: AlteracaoRegua[] = (Object.keys(novos) as (keyof ParametrosRegua)[])
    .filter((k) => novos[k] !== atual[k])
    .map((k) => ({ dataHora, usuario, tipo, parametro: k, de: atual[k], para: novos[k], justificativa: justificativa.trim() }));
  if (mudancas.length === 0) return [];
  const armazenada = ler<ReguaArmazenada>(PROSAUDE_STORAGE_KEYS.reguaLembretes, { porTipo: {}, historico: [] });
  gravar(PROSAUDE_STORAGE_KEYS.reguaLembretes, {
    porTipo: { ...armazenada.porTipo, [tipo]: novos },
    historico: mudancas.reduce((h, m) => anexarEvento(h, m), armazenada.historico),
  });
  return mudancas;
}

/* ── Histórico (avisos e e-mails) ───────────────────────────────────────────────────────────── */

export function getAvisos(): AvisoPendencia[] {
  return ler<AvisoPendencia[]>(PROSAUDE_STORAGE_KEYS.notificacoesAvisos, []);
}
export function getEmailsCobranca(): EmailCobranca[] {
  return ler<EmailCobranca[]>(PROSAUDE_STORAGE_KEYS.notificacoesEmails, []);
}
export function avisosDaPendencia(pendenciaId: string): AvisoPendencia[] {
  return getAvisos().filter((a) => a.pendenciaId === pendenciaId);
}

export interface ResumoNotificacao {
  ultima?: AvisoPendencia;
  enviados: number;
  falhaNotificacao: boolean;
}

/** Falhas consecutivas mais recentes dos avisos AUTOMÁTICOS (o lote não entra na régua). */
function falhasConsecutivas(avisos: AvisoPendencia[]): number {
  const auto = avisos.filter(ehAutomatico);
  let n = 0;
  for (let i = auto.length - 1; i >= 0 && auto[i].situacao === "falhou"; i--) n++;
  return n;
}

export function resumoDaPendencia(pendenciaId: string, avisos: AvisoPendencia[] = getAvisos()): ResumoNotificacao {
  const dela = avisos.filter((a) => a.pendenciaId === pendenciaId).sort((a, b) => a.dataHora.localeCompare(b.dataHora));
  return { ultima: dela[dela.length - 1], enviados: dela.filter((a) => a.situacao === "enviado").length, falhaNotificacao: falhasConsecutivas(dela) >= LIMITE_TENTATIVAS_ENTREGA };
}

/** Resumo para as filas (Comprovantes, Ressarcimentos): avisos de todas as pendências cujo id contém `trecho`. */
export function resumoNotificacoesPorTrecho(trecho: string): ResumoNotificacao | null {
  const avisos = getAvisos()
    .filter((a) => a.pendenciaId.includes(trecho))
    .sort((a, b) => a.dataHora.localeCompare(b.dataHora));
  if (avisos.length === 0) return null;
  return { ultima: avisos[avisos.length - 1], enviados: avisos.filter((a) => a.situacao === "enviado").length, falhaNotificacao: false };
}

/* ── Régua: aviso do dia (RF002) ────────────────────────────────────────────────────────────── */

export interface AvisoDoDia {
  tipo: Exclude<TipoAviso, "lote">;
  retentativa?: boolean;
}

/**
 * Decide se a pendência tem aviso automático no `dia`: abertura (primeiro aviso), lembrete N dias antes,
 * vencimento, pós-prazo a cada N dias até o limite; sem prazo, a cada N dias até o limite. Após falha
 * de entrega, repete no ciclo seguinte até o limite de tentativas (5.2). Nunca dois avisos no mesmo dia.
 */
export function avisoDoDia(p: PendenciaNotificavel, dia: string, historico: AvisoPendencia[]): AvisoDoDia | null {
  if (p.abertura > dia) return null;
  const auto = historico.filter((a) => a.pendenciaId === p.id && ehAutomatico(a)).sort((a, b) => a.dataHora.localeCompare(b.dataHora));
  if (auto.some((a) => a.dia === dia)) return null;
  const falhas = falhasConsecutivas(auto);
  if (falhas >= LIMITE_TENTATIVAS_ENTREGA) return null; // "Falha de notificação": sai da régua automática

  const r = getRegua(p.tipo);
  let tipo: AvisoDoDia["tipo"] | null = null;
  if (auto.length === 0) tipo = "abertura";
  else if (p.prazo) {
    const ate = diferencaDias(dia, p.prazo);
    const posPrazoEnviados = auto.filter((a) => a.tipo === "pos_prazo" && a.situacao === "enviado").length;
    if (ate === r.diasAntes && ate > 0 && diferencaDias(p.abertura, dia) > 0) tipo = "lembrete";
    else if (ate === 0) tipo = "vencimento";
    else if (ate < 0 && -ate % r.intervaloPosPrazo === 0 && posPrazoEnviados < r.limitePosPrazo) tipo = "pos_prazo";
  } else {
    const desde = diferencaDias(p.abertura, dia);
    const lembretes = auto.filter((a) => a.tipo === "lembrete" && a.situacao === "enviado").length;
    if (desde > 0 && desde % r.frequenciaSemPrazo === 0 && lembretes < r.limiteSemPrazo) tipo = "lembrete";
  }
  if (tipo) return { tipo };
  // Sem aviso previsto hoje: se a última tentativa falhou, tenta de novo (mesmo tipo).
  const ultima = auto[auto.length - 1];
  if (falhas > 0 && ultima) return { tipo: ultima.tipo as AvisoDoDia["tipo"], retentativa: true };
  return null;
}

/* ── Montagem do e-mail consolidado (modelo "Cobrança de pendências") ──────────────────────── */

function textoItem(i: ItemEmailCobranca, n: number, origemUrl: string): string {
  const linhas = [
    `${n}. ${ROTULO_TIPO_PENDENCIA[i.tipoPendencia]} — ${i.beneficiario}`,
    `   Ação: ${i.acao}`,
    `   Prazo: ${i.prazo ? `${formatarDia(i.prazo)} (${ROTULO_SITUACAO_PRAZO[i.situacaoPrazo].toLowerCase()})` : "sem prazo definido"}`,
  ];
  if (i.consequencia) linhas.push(`   Consequência: ${i.consequencia}`);
  linhas.push(`   Onde resolver: ${origemUrl}${i.link}`);
  return linhas.join("\n");
}

export function montarEmail(
  destinatario: DestinatarioCobranca,
  pendencias: { p: PendenciaNotificavel; tipoAviso: TipoAviso }[],
  dia: string,
  modeloEscolhido?: ModeloEmail,
): Pick<EmailCobranca, "assunto" | "corpo" | "itens" | "modeloId" | "modeloVersao" | "remetente"> {
  const itens: ItemEmailCobranca[] = pendencias.map(({ p, tipoAviso }) => ({
    pendenciaId: p.id,
    tipoPendencia: p.tipo,
    tipoAviso,
    beneficiario: p.beneficiario,
    acao: p.acao,
    prazo: p.prazo,
    situacaoPrazo: situacaoDoPrazo(p.prazo, dia),
    // Consequência só é informada quando houver (e sempre no pós-prazo, se existir).
    consequencia: p.consequencia,
    link: p.link,
  }));
  const modelo = modeloEscolhido ?? modeloPadraoDoTipo("cobranca_pendencias");
  const origemUrl = typeof window !== "undefined" ? window.location.origin : "";
  const lista = itens.map((i, n) => textoItem(i, n + 1, origemUrl)).join("\n\n");
  const valores = { "{destinatario}": destinatario.nome, "{data}": formatarDia(dia), "{quantidade}": String(itens.length), "{lista_pendencias}": lista };
  const corpoModelo = modelo?.corpo ?? `Olá, {destinatario}.\n\n${MARCADOR_LISTA_PENDENCIAS}\n\nGERDAB — Pró-Saúde`;
  // Se o modelo não tiver o marcador, a lista vai ao final (nunca é omitida).
  const corpo = preencherCampos(corpoModelo.includes(MARCADOR_LISTA_PENDENCIAS) ? corpoModelo : `${corpoModelo}\n\n${MARCADOR_LISTA_PENDENCIAS}`, valores);
  return {
    assunto: preencherCampos(modelo?.assunto ?? "Pró-Saúde — pendências de comprovação", valores),
    corpo,
    itens,
    modeloId: modelo?.id,
    modeloVersao: modelo?.versao,
    remetente: getConfiguracaoEmail().remetente,
  };
}

/** Pré-visualização (sem registro) do e-mail consolidado de um destinatário com as pendências abertas. */
export function previaDoDestinatario(destinatarioId: string, dia: string = diaLocal(new Date()), pendencias?: PendenciaNotificavel[]) {
  const doDest = (pendencias ?? getPendenciasNotificaveis(dia)).filter((p) => p.destinatario.id === destinatarioId);
  if (doDest.length === 0) return null;
  return { destinatario: doDest[0].destinatario, ...montarEmail(doDest[0].destinatario, doDest.map((p) => ({ p, tipoAviso: "lote" as TipoAviso })), dia) };
}

/* ── Envio (simulado) ───────────────────────────────────────────────────────────────────────── */

function registrarEnvio(
  destinatario: DestinatarioCobranca,
  itens: { p: PendenciaNotificavel; tipoAviso: TipoAviso; retentativa?: boolean }[],
  ctx: { dia: string; dataHora: string; origem: EmailCobranca["origem"]; simulacao: boolean; usuario: string; perfil: string },
  override?: { assunto: string; corpo: string; enderecos: string[]; copia: string[]; modeloId?: string },
): EmailCobranca {
  const montado = montarEmail(destinatario, itens, ctx.dia);
  const conteudo = override ? { ...montado, assunto: override.assunto, corpo: override.corpo, modeloId: override.modeloId ?? montado.modeloId } : montado;
  const enderecos = override ? [...override.enderecos, ...override.copia] : [destinatario.email ?? ""];
  const falhou = enderecos.some((e) => e.toLowerCase().includes("falha"));
  const email: EmailCobranca = {
    id: `cobranca-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    dia: ctx.dia,
    dataHora: ctx.dataHora,
    origem: ctx.origem,
    simulacao: ctx.simulacao,
    destinatario,
    ...conteudo,
    situacao: falhou ? "falhou" : "enviado",
    motivoFalha: falhou ? "O serviço de e-mail recusou a entrega (simulação)." : undefined,
    enderecos: override?.enderecos,
    copia: override?.copia,
    usuario: ctx.usuario,
    perfil: ctx.perfil,
  };
  gravar(PROSAUDE_STORAGE_KEYS.notificacoesEmails, anexarEvento(getEmailsCobranca(), email));
  let avisos = getAvisos();
  for (const i of itens) {
    avisos = anexarEvento(avisos, {
      id: `aviso-${email.id}-${i.p.id}`,
      pendenciaId: i.p.id,
      tipoPendencia: i.p.tipo,
      destinatarioId: destinatario.id,
      emailId: email.id,
      dia: ctx.dia,
      dataHora: ctx.dataHora,
      tipo: i.tipoAviso,
      situacao: email.situacao,
      retentativa: i.retentativa,
      simulacao: ctx.simulacao,
    } satisfies AvisoPendencia);
  }
  gravar(PROSAUDE_STORAGE_KEYS.notificacoesAvisos, avisos);
  return email;
}

function agruparPorDestinatario<T extends { p: PendenciaNotificavel }>(itens: T[]): Map<string, T[]> {
  const grupos = new Map<string, T[]>();
  for (const i of itens) grupos.set(i.p.destinatario.id, [...(grupos.get(i.p.destinatario.id) ?? []), i]);
  return grupos;
}

export interface ResultadoProcessamento {
  dia: string;
  emails: EmailCobranca[];
  semEmail: DestinatarioCobranca[];
  /** Destinatários que já tinham recebido o e-mail automático deste dia (RN002). */
  jaProcessados: DestinatarioCobranca[];
  pendenciasAvaliadas: number;
}

/**
 * Processamento diário (RF002, RF003): reúne as pendências com aviso no dia e gera UM e-mail por
 * destinatário (RN002). Pendência atendida antes do processamento já não está na fonte (5.3).
 */
export function processarDia(dia: string, ctx: { simulacao: boolean; usuario: string; perfil: string }): ResultadoProcessamento {
  const pendencias = getPendenciasNotificaveis(dia);
  const historico = getAvisos();
  const emailsDoDia = getEmailsCobranca().filter((e) => e.dia === dia && e.origem === "automatico");
  const comAviso = pendencias.flatMap((p) => {
    const a = avisoDoDia(p, dia, historico);
    return a ? [{ p, tipoAviso: a.tipo as TipoAviso, retentativa: a.retentativa }] : [];
  });
  const resultado: ResultadoProcessamento = { dia, emails: [], semEmail: [], jaProcessados: [], pendenciasAvaliadas: pendencias.length };
  const dataHora = ctx.simulacao ? dataDoDia(dia).toISOString().slice(0, 11) + "11:00:00.000Z" : new Date().toISOString();
  for (const [, itens] of agruparPorDestinatario(comAviso)) {
    const dest = itens[0].p.destinatario;
    if (!dest.email) {
      resultado.semEmail.push(dest);
      continue;
    }
    if (emailsDoDia.some((e) => e.destinatario.id === dest.id)) {
      resultado.jaProcessados.push(dest);
      continue;
    }
    resultado.emails.push(registrarEnvio(dest, itens, { dia, dataHora, origem: "automatico", ...ctx }));
  }
  return resultado;
}

/** Cobrança manual em lote (4.6): um e-mail consolidado por destinatário, registrado como "lote". */
export function notificarEmLote(pendencias: PendenciaNotificavel[], ctx: { usuario: string; perfil: string }): ResultadoProcessamento {
  const dia = diaLocal(new Date());
  const resultado: ResultadoProcessamento = { dia, emails: [], semEmail: [], jaProcessados: [], pendenciasAvaliadas: pendencias.length };
  const dataHora = new Date().toISOString();
  for (const [, itens] of agruparPorDestinatario(pendencias.map((p) => ({ p, tipoAviso: "lote" as TipoAviso })))) {
    const dest = itens[0].p.destinatario;
    if (!dest.email) {
      resultado.semEmail.push(dest);
      continue;
    }
    resultado.emails.push(registrarEnvio(dest, itens, { dia, dataHora, origem: "lote", simulacao: false, ...ctx }));
  }
  return resultado;
}

/** Desfaz TUDO o que a simulação gravou (avisos e e-mails marcados como simulação). */
export function desfazerSimulacoes(): number {
  const emails = getEmailsCobranca();
  const removidos = emails.filter((e) => e.simulacao).length;
  gravar(PROSAUDE_STORAGE_KEYS.notificacoesEmails, emails.filter((e) => !e.simulacao));
  gravar(PROSAUDE_STORAGE_KEYS.notificacoesAvisos, getAvisos().filter((a) => !a.simulacao));
  return removidos;
}

export function haSimulacoes(): boolean {
  return getEmailsCobranca().some((e) => e.simulacao);
}


/* ── Cobrança manual (ficha do servidor, Planilhas) ─────────────────────────────────────────── */

/** Pendências abertas hoje de um destinatário (`servidor:<nome>` ou `associacao:<nome>`). */
export function pendenciasDoDestinatario(destinatarioId: string, dia: string = diaLocal(new Date())): PendenciaNotificavel[] {
  return getPendenciasNotificaveis(dia).filter((p) => p.destinatario.id === destinatarioId);
}

/** Id da pendência de cobrança de um documento periódico (`pendencias-documentais.ts`). */
export const idPendenciaDocumento = (pendenciaDocumentalId: string) => `doc-${pendenciaDocumentalId}`;

/**
 * Envio manual pela GERDAB a partir do painel de e-mail: grava o texto editado no painel e um aviso
 * "Manual" no histórico de cada pendência. Não entra na régua automática.
 */
export function enviarCobrancaManual(
  pendencias: PendenciaNotificavel[],
  dados: { assunto: string; corpo: string; enderecos: string[]; copia: string[]; usuario: string; perfil: string; modeloId?: string },
): EmailCobranca {
  if (pendencias.length === 0) throw new Error("Nenhuma pendência para cobrar.");
  const destinatario = pendencias[0].destinatario;
  return registrarEnvio(
    destinatario,
    pendencias.map((p) => ({ p, tipoAviso: "manual" as TipoAviso })),
    { dia: diaLocal(new Date()), dataHora: new Date().toISOString(), origem: "manual", simulacao: false, usuario: dados.usuario, perfil: dados.perfil },
    { assunto: dados.assunto, corpo: dados.corpo, enderecos: dados.enderecos, copia: dados.copia, modeloId: dados.modeloId },
  );
}

/** Situação de notificação de um destinatário, para o aviso discreto na ficha. */
export function alertaDoDestinatario(pendencias: PendenciaNotificavel[], avisos: AvisoPendencia[] = getAvisos()): "sem_email" | "falha" | null {
  if (pendencias.length === 0) return null;
  if (!pendencias[0].destinatario.email) return "sem_email";
  return pendencias.some((p) => resumoDaPendencia(p.id, avisos).falhaNotificacao) ? "falha" : null;
}

/**
 * Reenvio de um e-mail de cobrança (Configurações › E-mails enviados): grava um novo e-mail com o texto do
 * painel, marcado como reenvio. As pendências do e-mail original que ainda estão abertas registram o aviso
 * "Manual"; as já encerradas não recebem aviso.
 */
export function reenviarCobranca(
  original: EmailCobranca,
  dados: { assunto: string; corpo: string; enderecos: string[]; copia: string[]; usuario: string; perfil: string; modeloId?: string },
): EmailCobranca {
  const hoje = diaLocal(new Date());
  const ids = new Set(original.itens.map((i) => i.pendenciaId));
  const abertas = getPendenciasNotificaveis(hoje).filter((p) => ids.has(p.id));
  const falhou = [...dados.enderecos, ...dados.copia].some((e) => e.toLowerCase().includes("falha"));
  const email: EmailCobranca = {
    ...original,
    id: `cobranca-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    dia: hoje,
    dataHora: new Date().toISOString(),
    origem: "manual",
    simulacao: false,
    remetente: getConfiguracaoEmail().remetente,
    assunto: dados.assunto,
    corpo: dados.corpo,
    enderecos: dados.enderecos,
    copia: dados.copia,
    situacao: falhou ? "falhou" : "enviado",
    motivoFalha: falhou ? "O serviço de e-mail recusou a entrega (simulação)." : undefined,
    reenvioDe: original.id,
    modeloId: dados.modeloId ?? original.modeloId,
    usuario: dados.usuario,
    perfil: dados.perfil,
  };
  gravar(PROSAUDE_STORAGE_KEYS.notificacoesEmails, anexarEvento(getEmailsCobranca(), email));
  let avisos = getAvisos();
  for (const p of abertas) {
    avisos = anexarEvento(avisos, {
      id: `aviso-${email.id}-${p.id}`,
      pendenciaId: p.id,
      tipoPendencia: p.tipo,
      destinatarioId: original.destinatario.id,
      emailId: email.id,
      dia: hoje,
      dataHora: email.dataHora,
      tipo: "manual",
      situacao: email.situacao,
      simulacao: false,
    } satisfies AvisoPendencia);
  }
  gravar(PROSAUDE_STORAGE_KEYS.notificacoesAvisos, avisos);
  return email;
}
