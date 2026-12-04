/**
 * Fase 3 — HU01 "Envio de Relatórios por E-mail". Núcleo único (sem backend): tipos de relatório,
 * configuração do e-mail institucional (remetente fixo, domínios autorizados, limite de anexo),
 * modelos de e-mail (com versão e histórico append-only) e histórico de envios (com reenvio).
 *
 * O envio é SIMULADO: nenhum e-mail sai do protótipo. O anexo é o MESMO arquivo da exportação
 * (`buildRelatorioPdfBlob`/`buildRelatorioXlsxBlob`, com a mesma `RelatorioExportSpec`). Um
 * destinatário com "falha" no endereço simula recusa do serviço de e-mail (caso demonstrativo).
 * Endereços e domínios são fictícios (dados demonstrativos).
 */
import { anexarEvento } from "./auditoria";
import { PROSAUDE_STORAGE_KEYS } from "./prosaude-storage";
import type { RelatorioExportSpec } from "./relatorio-export";
import { gerarBlobAnexo, nomeArquivoAnexo, registrosDaSpec, type AnexoEnviado, type FormatoAnexo } from "./anexos-email";

/* ── Tipos de relatório ─────────────────────────────────────────────────────────────────────── */

export type TipoRelatorioEmail =
  | "fechamento_pagamento"
  | "ressarcimento_meses_anteriores"
  | "alteracoes"
  | "suspensoes"
  | "aprovados_gerencia_pagamento"
  | "aprovados_gerencia_ressarcimento"
  | "historico_comprovacoes"
  | "documentacao_pendencias"
  | "visoes_gerenciais"
  | "extrato_servidor"
  | "servidores"
  | "nupla"
  | "negociacoes"
  | "comprovante_rendimentos"
  | "cobranca_pendencias"
  | "outros";

export type FormatoEnvio = "pdf" | "xlsx" | "ambos";

export const TIPOS_RELATORIO_EMAIL: Record<TipoRelatorioEmail, { rotulo: string; oficial: boolean; formatoPrincipal: "pdf" | "xlsx" }> = {
  fechamento_pagamento: { rotulo: "Fechamento de Pagamento", oficial: true, formatoPrincipal: "xlsx" },
  ressarcimento_meses_anteriores: { rotulo: "Ressarcimento de meses anteriores", oficial: true, formatoPrincipal: "xlsx" },
  alteracoes: { rotulo: "Relatório de Alterações", oficial: true, formatoPrincipal: "pdf" },
  suspensoes: { rotulo: "Relatório de Suspensões", oficial: true, formatoPrincipal: "pdf" },
  aprovados_gerencia_pagamento: { rotulo: "Pagamentos aprovados pela Gerência", oficial: true, formatoPrincipal: "pdf" },
  aprovados_gerencia_ressarcimento: { rotulo: "Ressarcimento aprovado pela Gerência", oficial: true, formatoPrincipal: "pdf" },
  historico_comprovacoes: { rotulo: "Histórico de Comprovações", oficial: false, formatoPrincipal: "xlsx" },
  documentacao_pendencias: { rotulo: "Documentação e Pendências", oficial: false, formatoPrincipal: "xlsx" },
  visoes_gerenciais: { rotulo: "Visões Gerenciais", oficial: false, formatoPrincipal: "pdf" },
  extrato_servidor: { rotulo: "Extrato do Servidor", oficial: false, formatoPrincipal: "pdf" },
  servidores: { rotulo: "Servidores", oficial: false, formatoPrincipal: "xlsx" },
  nupla: { rotulo: "Movimentações do Pró-Saúde (NUPLA)", oficial: false, formatoPrincipal: "pdf" },
  negociacoes: { rotulo: "Ressarcimento de Negociações", oficial: false, formatoPrincipal: "xlsx" },
  comprovante_rendimentos: { rotulo: "Comprovante de Rendimentos", oficial: false, formatoPrincipal: "pdf" },
  /** Fase 4 (HU02) — e-mail de cobrança de pendências (sem anexo): o corpo traz {lista_pendencias}. */
  cobranca_pendencias: { rotulo: "Cobrança de pendências", oficial: false, formatoPrincipal: "pdf" },
  outros: { rotulo: "Outros relatórios", oficial: false, formatoPrincipal: "pdf" },
};

/** Versão oficial registrada (snapshot) que o envio usa — sem recálculo (HU01, RN002). */
export interface VersaoOficialEnvio {
  numero: number;
  geradoEm: string;
  responsavel: string;
  /** Texto curto exibido no painel e gravado no histórico (ex.: "Relatório nº 2 — Julho/2026"). */
  rotulo: string;
}

/** Versão oficial a partir de um snapshot registrado (Fechamento, Consolidação, Aprovados pela Gerência...). */
export function versaoDeSnapshot(s: { sequencia: number; geradoEm: string; responsavel: string }, referencia: string): VersaoOficialEnvio {
  return { numero: s.sequencia, geradoEm: s.geradoEm, responsavel: s.responsavel, rotulo: `Relatório nº ${s.sequencia} — ${referencia}` };
}

/* ── Configuração do e-mail institucional (Gerência) ───────────────────────────────────────── */

export interface ConfiguracaoEmail {
  remetente: string;
  dominiosAutorizados: string[];
  limiteAnexoMb: number;
}

const CONFIG_PADRAO: ConfiguracaoEmail = {
  remetente: "gerdab.prosaude@detran.df.gov.br",
  dominiosAutorizados: ["detran.df.gov.br", "df.gov.br"],
  limiteAnexoMb: 10,
};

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
  if (typeof window === "undefined") return;
  localStorage.setItem(chave, JSON.stringify(valor));
}

export function getConfiguracaoEmail(): ConfiguracaoEmail {
  return { ...CONFIG_PADRAO, ...ler<Partial<ConfiguracaoEmail>>(PROSAUDE_STORAGE_KEYS.emailConfiguracao, {}), remetente: CONFIG_PADRAO.remetente };
}

/** Só a Gerência mantém os domínios e o limite (HU01, RF006). O remetente é fixo e nunca muda. */
export function salvarConfiguracaoEmail(perfil: string, patch: Partial<Omit<ConfiguracaoEmail, "remetente">>) {
  if (perfil !== "gerencia") throw new Error("Somente a Gerência mantém os domínios autorizados.");
  gravar(PROSAUDE_STORAGE_KEYS.emailConfiguracao, { ...getConfiguracaoEmail(), ...patch });
}

export function dominioDe(email: string): string {
  return email.trim().toLowerCase().split("@")[1] ?? "";
}

/** Endereços fora dos domínios autorizados (exato ou subdomínio). Bloqueiam o envio (HU01, RN004). */
export function enderecosNaoAutorizados(enderecos: string[], dominios = getConfiguracaoEmail().dominiosAutorizados): string[] {
  return enderecos.filter((e) => {
    const d = dominioDe(e);
    return !d || !dominios.some((ok) => d === ok || d.endsWith(`.${ok}`));
  });
}

export const emailValido = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

/** "carlos.ramos@email-demo.gov.br" → "c***@email-demo.gov.br" (Portal do Servidor). */
export function mascararEmail(email: string): string {
  const [usuario, dominio] = email.split("@");
  if (!usuario || !dominio) return email;
  return `${usuario[0]}***@${dominio}`;
}

/* ── Modelos de e-mail (Analista e Gerência) ───────────────────────────────────────────────── */

export interface ConteudoModeloEmail {
  nome: string;
  tipos: TipoRelatorioEmail[];
  destinatariosSugeridos: string[];
  assunto: string;
  corpo: string;
  /** Tipos para os quais este é o modelo padrão (um padrão por tipo). */
  padraoPara: TipoRelatorioEmail[];
  ativo: boolean;
}

export interface EventoModeloEmail {
  dataHora: string;
  usuario: string;
  perfil: string;
  acao: "criado" | "alterado" | "desativado" | "reativado" | "definido_padrao";
  descricao: string;
  /** Conteúdo anterior à alteração (versão anterior), quando houver. */
  versaoAnterior?: ConteudoModeloEmail & { versao: number };
}

export interface ModeloEmail extends ConteudoModeloEmail {
  id: string;
  versao: number;
  historico: EventoModeloEmail[];
  /** Exemplo da demonstração (identificado na tela). */
  exemplo?: boolean;
}

export const CAMPOS_VARIAVEIS_EMAIL = ["{titulo}", "{competencia}", "{periodo}", "{setor}", "{quantidade}", "{versao}", "{data_geracao}", "{usuario}"] as const;
/** Fase 4 (HU02) — campos do modelo "Cobrança de pendências". `{lista_pendencias}` marca onde o sistema
 *  insere a lista: o texto antes dele é o cabeçalho e o texto depois é o rodapé. */
export const CAMPOS_VARIAVEIS_COBRANCA = ["{destinatario}", "{data}", "{quantidade}", "{lista_pendencias}"] as const;
export const MARCADOR_LISTA_PENDENCIAS = "{lista_pendencias}";

/** Fase 4 (HU02) — modelo padrão demonstrativo da cobrança de pendências (texto a validar com a GERDAB). */
const MODELO_COBRANCA_EXEMPLO: Omit<ModeloEmail, "historico"> = {
  id: "modelo-cobranca-pendencias",
  versao: 1,
  exemplo: true,
  nome: "Cobrança de pendências — padrão",
  tipos: ["cobranca_pendencias"],
  destinatariosSugeridos: [],
  assunto: "Pró-Saúde — {quantidade} pendência(s) de comprovação em {data}",
  corpo:
    "Olá, {destinatario}.\n\nHá pendências de comprovação do Pró-Saúde sob sua responsabilidade. Confira cada item e envie o que falta pelo link indicado:\n\n{lista_pendencias}\n\nSe você já enviou, desconsidere este aviso: a pendência deixa de ser cobrada assim que é atendida.\n\nE-mail automático, não responda.\nGERDAB — Pró-Saúde",
  padraoPara: ["cobranca_pendencias"],
  ativo: true,
};

const MODELOS_EXEMPLO: Omit<ModeloEmail, "historico">[] = [
  {
    id: "modelo-nurfi-padrao",
    versao: 1,
    exemplo: true,
    nome: "Envio ao NURFI — relatório oficial",
    tipos: ["fechamento_pagamento", "ressarcimento_meses_anteriores", "alteracoes", "suspensoes", "aprovados_gerencia_pagamento", "aprovados_gerencia_ressarcimento"],
    destinatariosSugeridos: ["nurfi@detran.df.gov.br"],
    assunto: "Pró-Saúde — {titulo} — {competencia}",
    corpo:
      "Prezados,\n\nEncaminhamos o {titulo} referente a {competencia} ({versao}), gerado em {data_geracao}, com {quantidade} registro(s).\n\nAtenciosamente,\n{usuario}\n{setor}",
    padraoPara: ["fechamento_pagamento", "ressarcimento_meses_anteriores", "alteracoes", "suspensoes", "aprovados_gerencia_pagamento", "aprovados_gerencia_ressarcimento"],
    ativo: true,
  },
  {
    id: "modelo-gestores-consulta",
    versao: 1,
    exemplo: true,
    nome: "Consulta para gestores",
    tipos: ["historico_comprovacoes", "documentacao_pendencias", "visoes_gerenciais", "extrato_servidor", "servidores", "nupla", "negociacoes", "outros", "fechamento_pagamento"],
    destinatariosSugeridos: ["gestao.gerdab@detran.df.gov.br"],
    assunto: "Pró-Saúde — {titulo}",
    corpo: "Prezados,\n\nSegue o relatório {titulo} ({periodo}), com {quantidade} registro(s), gerado em {data_geracao}.\n\nAtenciosamente,\n{usuario}\n{setor}",
    padraoPara: ["historico_comprovacoes", "documentacao_pendencias", "visoes_gerenciais", "extrato_servidor", "servidores", "nupla", "negociacoes", "outros"],
    ativo: true,
  },
  {
    id: "modelo-comprovante-rendimentos",
    versao: 1,
    exemplo: true,
    nome: "Comprovante de Rendimentos (Portal do Servidor)",
    tipos: ["comprovante_rendimentos"],
    destinatariosSugeridos: [],
    assunto: "Pró-Saúde — Comprovante de Rendimentos {periodo}",
    corpo: "Olá,\n\nSegue o seu Comprovante de Rendimentos do auxílio-saúde referente a {periodo}.\n\nGERDAB — Pró-Saúde",
    padraoPara: ["comprovante_rendimentos"],
    ativo: true,
  },
  MODELO_COBRANCA_EXEMPLO,
];

const historicoExemplo = (): EventoModeloEmail[] => [{ dataHora: "2026-11-25T09:00:00-03:00", usuario: "Sistema", perfil: "demonstração", acao: "criado", descricao: "Modelo de exemplo da demonstração." }];

export function getModelosEmail(): ModeloEmail[] {
  const salvos = ler<ModeloEmail[] | null>(PROSAUDE_STORAGE_KEYS.emailModelos, null);
  if (salvos) {
    // Fase 4: navegadores com modelos da Fase 3 recebem UMA vez o modelo de cobrança (não volta se for excluído).
    if (typeof window !== "undefined" && !localStorage.getItem(PROSAUDE_STORAGE_KEYS.modeloCobrancaSemeado)) {
      localStorage.setItem(PROSAUDE_STORAGE_KEYS.modeloCobrancaSemeado, "1");
      if (!salvos.some((m) => m.id === MODELO_COBRANCA_EXEMPLO.id)) {
        const comCobranca = [...salvos, { ...MODELO_COBRANCA_EXEMPLO, historico: historicoExemplo() }];
        gravar(PROSAUDE_STORAGE_KEYS.emailModelos, comCobranca);
        return comCobranca;
      }
    }
    return salvos;
  }
  if (typeof window !== "undefined") localStorage.setItem(PROSAUDE_STORAGE_KEYS.modeloCobrancaSemeado, "1");
  const iniciais = MODELOS_EXEMPLO.map((m) => ({
    ...m,
    historico: [{ dataHora: "2026-11-25T09:00:00-03:00", usuario: "Sistema", perfil: "demonstração", acao: "criado" as const, descricao: "Modelo de exemplo da demonstração." }],
  }));
  gravar(PROSAUDE_STORAGE_KEYS.emailModelos, iniciais);
  return iniciais;
}

function salvarModelos(modelos: ModeloEmail[]) {
  gravar(PROSAUDE_STORAGE_KEYS.emailModelos, modelos);
}

function conteudo(m: ModeloEmail): ConteudoModeloEmail & { versao: number } {
  const { nome, tipos, destinatariosSugeridos, assunto, corpo, padraoPara, ativo, versao } = m;
  return { nome, tipos, destinatariosSugeridos, assunto, corpo, padraoPara, ativo, versao };
}

/** Garante um único modelo padrão por tipo: ao marcar `tipos` como padrão em `idPadrao`, retira dos demais. */
function aplicarUnicoPadrao(modelos: ModeloEmail[], idPadrao: string, tipos: TipoRelatorioEmail[]): ModeloEmail[] {
  return modelos.map((m) => (m.id === idPadrao ? m : { ...m, padraoPara: m.padraoPara.filter((t) => !tipos.includes(t)) }));
}

export function criarModeloEmail(dados: ConteudoModeloEmail, usuario: string, perfil: string): ModeloEmail {
  const novo: ModeloEmail = {
    ...dados,
    padraoPara: dados.padraoPara.filter((t) => dados.tipos.includes(t)),
    id: `modelo-${Date.now()}`,
    versao: 1,
    historico: [{ dataHora: new Date().toISOString(), usuario, perfil, acao: "criado", descricao: "Modelo criado" }],
  };
  salvarModelos(aplicarUnicoPadrao([...getModelosEmail(), novo], novo.id, novo.padraoPara));
  return novo;
}

export function alterarModeloEmail(id: string, dados: ConteudoModeloEmail, usuario: string, perfil: string) {
  const todos = getModelosEmail();
  const atual = todos.find((m) => m.id === id);
  if (!atual) throw new Error("Modelo não encontrado.");
  // Descrições no padrão da referência ("Corpo de texto modificado", "Modelo desativado"...).
  const mudou: string[] = [];
  if (atual.nome !== dados.nome) mudou.push("Nome modificado");
  if (atual.assunto !== dados.assunto) mudou.push("Assunto modificado");
  if (atual.corpo !== dados.corpo) mudou.push("Corpo de texto modificado");
  if (atual.tipos.join() !== dados.tipos.join()) mudou.push("Tipos de relatório modificados");
  if (atual.destinatariosSugeridos.join() !== dados.destinatariosSugeridos.join()) mudou.push("Destinatários modificados");
  if (atual.padraoPara.join() !== dados.padraoPara.join()) mudou.push("Modelo padrão modificado");
  if (atual.ativo !== dados.ativo) mudou.push(dados.ativo ? "Modelo reativado" : "Modelo desativado");
  if (mudou.length === 0) return;
  const acao: EventoModeloEmail["acao"] = atual.ativo !== dados.ativo && mudou.length === 1 ? (dados.ativo ? "reativado" : "desativado") : "alterado";
  const atualizado: ModeloEmail = {
    ...atual,
    ...dados,
    padraoPara: dados.padraoPara.filter((t) => dados.tipos.includes(t)),
    versao: atual.versao + 1,
    historico: anexarEvento(atual.historico, {
      dataHora: new Date().toISOString(),
      usuario,
      perfil,
      acao,
      descricao: mudou.join(" · "),
      versaoAnterior: conteudo(atual),
    }),
  };
  salvarModelos(aplicarUnicoPadrao(todos.map((m) => (m.id === id ? atualizado : m)), id, atualizado.padraoPara));
}

export function modeloJaUsado(id: string): boolean {
  // Fase 4: e-mails de cobrança (HU02) também contam como uso do modelo.
  return getEnviosEmail().some((e) => e.modeloId === id) || ler<{ modeloId?: string }[]>(PROSAUDE_STORAGE_KEYS.notificacoesEmails, []).some((e) => e.modeloId === id);
}

/** Modelo excluído: cópia completa (com o histórico) e o evento de exclusão — append-only. */
export interface ModeloEmailExcluido {
  modelo: ModeloEmail;
  excluidoEm: string;
  usuario: string;
  perfil: string;
}

export function getModelosExcluidos(): ModeloEmailExcluido[] {
  return ler<ModeloEmailExcluido[]>(PROSAUDE_STORAGE_KEYS.emailModelosExcluidos, []);
}

/** Exclusão só para modelo nunca usado em envio — usado pode ser apenas desativado (HU01, RF006).
 *  O modelo excluído fica guardado para o "Histórico de alterações" de Configurações. */
export function excluirModeloEmail(id: string, usuario: string, perfil: string) {
  if (modeloJaUsado(id)) throw new Error("Modelo já usado em envio: desative em vez de excluir.");
  const modelo = getModelosEmail().find((m) => m.id === id);
  if (modelo) gravar(PROSAUDE_STORAGE_KEYS.emailModelosExcluidos, anexarEvento(getModelosExcluidos(), { modelo, excluidoEm: new Date().toISOString(), usuario, perfil }));
  salvarModelos(getModelosEmail().filter((m) => m.id !== id));
}

/* ── Leitura do histórico dos modelos (Configurações) ─────────────────────────────────────── */

export type CategoriaAcaoModelo = "conteudo" | "alteracao";

/** Ações de um evento do histórico, já no padrão "Corpo de texto modificado", "Modelo desativado"…
 *  Lê também o formato antigo ("Alterado: corpo de texto, tipos de relatório."). */
export function acoesDoEvento(e: EventoModeloEmail): { acao: string; categoria: CategoriaAcaoModelo }[] {
  const conteudo = new Set(["Assunto modificado", "Corpo de texto modificado"]);
  const antigo: Record<string, string> = {
    nome: "Nome modificado",
    assunto: "Assunto modificado",
    "corpo de texto": "Corpo de texto modificado",
    "tipos de relatório": "Tipos de relatório modificados",
    "destinatários sugeridos": "Destinatários modificados",
    "modelo padrão": "Modelo padrão modificado",
    reativado: "Modelo reativado",
    desativado: "Modelo desativado",
  };
  let acoes: string[];
  if (e.acao === "criado") acoes = ["Modelo criado"];
  else if (e.descricao.startsWith("Alterado:")) acoes = e.descricao.replace("Alterado:", "").replace(/\.$/, "").split(",").map((t) => antigo[t.trim()] ?? t.trim());
  else acoes = e.descricao.replace(/\.$/, "").split(" · ").map((t) => t.trim());
  return acoes.filter(Boolean).map((acao) => ({ acao, categoria: conteudo.has(acao) ? "conteudo" : "alteracao" }));
}

/** Conteúdo do modelo logo DEPOIS do evento `i` (a versão anterior do próximo evento, ou o modelo atual). */
export function versaoDepoisDoEvento(m: ModeloEmail, i: number): { assunto: string; corpo: string; versao: number } {
  const proximo = m.historico.slice(i + 1).find((h) => h.versaoAnterior);
  return proximo?.versaoAnterior ? { assunto: proximo.versaoAnterior.assunto, corpo: proximo.versaoAnterior.corpo, versao: proximo.versaoAnterior.versao } : { assunto: m.assunto, corpo: m.corpo, versao: m.versao };
}

export interface LinhaHistoricoModelos {
  id: string;
  dataHora: string;
  usuario: string;
  perfil: string;
  modeloId: string;
  modeloNome: string;
  acao: string;
  categoria: CategoriaAcaoModelo | "exclusao";
  excluido: boolean;
  antes?: { assunto: string; corpo: string; versao: number };
  depois?: { assunto: string; corpo: string; versao: number };
}

/** Todas as ações sobre modelos (atuais e excluídos), uma linha por ação, mais recentes primeiro. */
export function getHistoricoGeralModelos(): LinhaHistoricoModelos[] {
  const linhas: LinhaHistoricoModelos[] = [];
  const doModelo = (m: ModeloEmail, excluido: boolean) =>
    m.historico.forEach((h, i) =>
      acoesDoEvento(h).forEach((a, k) =>
        linhas.push({
          id: `${m.id}-${i}-${k}`,
          dataHora: h.dataHora,
          usuario: h.usuario,
          perfil: h.perfil,
          modeloId: m.id,
          modeloNome: m.nome,
          acao: a.acao,
          categoria: a.categoria,
          excluido,
          antes: a.categoria === "conteudo" && h.versaoAnterior ? { assunto: h.versaoAnterior.assunto, corpo: h.versaoAnterior.corpo, versao: h.versaoAnterior.versao } : undefined,
          depois: a.categoria === "conteudo" ? versaoDepoisDoEvento(m, i) : undefined,
        }),
      ),
    );
  getModelosEmail().forEach((m) => doModelo(m, false));
  for (const x of getModelosExcluidos()) {
    doModelo(x.modelo, true);
    linhas.push({ id: `${x.modelo.id}-excluido`, dataHora: x.excluidoEm, usuario: x.usuario, perfil: x.perfil, modeloId: x.modelo.id, modeloNome: x.modelo.nome, acao: "Modelo excluído", categoria: "exclusao", excluido: true });
  }
  return linhas.sort((a, b) => b.dataHora.localeCompare(a.dataHora));
}

export function modelosDoTipo(tipo: TipoRelatorioEmail): ModeloEmail[] {
  return getModelosEmail().filter((m) => m.ativo && m.tipos.includes(tipo));
}

export function modeloPadraoDoTipo(tipo: TipoRelatorioEmail): ModeloEmail | undefined {
  const ativos = modelosDoTipo(tipo);
  return ativos.find((m) => m.padraoPara.includes(tipo)) ?? ativos[0];
}

/** Preenche os campos variáveis do modelo. Campo sem valor fica vazio ("—"). */
export function preencherCampos(
  texto: string,
  valores: Partial<Record<(typeof CAMPOS_VARIAVEIS_EMAIL)[number] | (typeof CAMPOS_VARIAVEIS_COBRANCA)[number], string>>,
): string {
  return texto.replace(/\{[a-z_]+\}/g, (campo) => valores[campo as keyof typeof valores] ?? "—");
}

/* ── Envios ────────────────────────────────────────────────────────────────────────────────── */

export type SituacaoEnvio = "enviado" | "falhou" | "reenviado";

export interface EnvioEmail {
  id: string;
  dataHora: string;
  usuario: string;
  perfil: string;
  tipo: TipoRelatorioEmail;
  titulo: string;
  remetente: string;
  destinatarios: string[];
  copia: string[];
  /** Registros anteriores aos anexos explícitos: formato escolhido no antigo seletor. */
  formato?: FormatoEnvio;
  /** Arquivos efetivamente anexados (nome, formato, registros e tamanho). */
  anexos?: AnexoEnviado[];
  assunto: string;
  mensagem: string;
  modeloId?: string;
  versao?: VersaoOficialEnvio;
  filtros: string[];
  quantidadeRegistros: number;
  situacao: SituacaoEnvio;
  motivoFalha?: string;
  /** Envio de origem quando for reenvio. */
  reenvioDe?: string;
  /** Spec serializada para permitir reenviar exatamente o mesmo conteúdo a partir do histórico. */
  specSerializada?: string;
  /** Anexos adicionais do mesmo e-mail (ex.: Fechamento — Adimplentes + Inadimplentes), serializados. */
  anexosExtrasSerializados?: string[];
  /** Títulos de todos os anexos do e-mail (principal + adicionais). */
  titulosAnexos?: string[];
}

export function getEnviosEmail(): EnvioEmail[] {
  return ler<EnvioEmail[]>(PROSAUDE_STORAGE_KEYS.emailEnvios, []);
}

export function contatosUsados(tipo: TipoRelatorioEmail): string[] {
  const todos = getEnviosEmail()
    .filter((e) => e.tipo === tipo)
    .flatMap((e) => [...e.destinatarios, ...e.copia]);
  return [...new Set(todos)];
}

export function quantidadeDeRegistros<T>(spec: RelatorioExportSpec<T>): number {
  return spec.secoes ? spec.secoes.reduce((t, s) => t + s.linhas.length, 0) : spec.linhas.length;
}

export interface PedidoEnvio<T> {
  tipo: TipoRelatorioEmail;
  spec: RelatorioExportSpec<T>;
  /** Relatórios adicionais no MESMO e-mail (ex.: Fechamento — Inadimplentes). */
  anexosExtras?: RelatorioExportSpec<unknown>[];
  versao?: VersaoOficialEnvio;
  destinatarios: string[];
  copia: string[];
  /** Arquivos marcados no painel: qual relatório (0 = principal) e em qual formato. */
  anexos: { specIndex: number; formato: FormatoAnexo }[];
  assunto: string;
  mensagem: string;
  modeloId?: string;
  usuario: string;
  perfil: string;
  reenvioDe?: string;
}

export type ResultadoEnvio =
  | { ok: true; envio: EnvioEmail }
  | { ok: false; bloqueio: "dominio"; enderecos: string[] }
  | { ok: false; bloqueio: "tamanho"; tamanhoMb: number; limiteMb: number }
  | { ok: false; bloqueio: "validacao"; mensagem: string }
  | { ok: false; falha: true; envio: EnvioEmail };

/**
 * Gera o anexo pela camada compartilhada de exportação e "envia" (simulado). Bloqueios (domínio,
 * tamanho, validação) não geram registro; falha de entrega gera registro "falhou" (HU01, RN007).
 */
export async function enviarRelatorioPorEmail<T>(p: PedidoEnvio<T>): Promise<ResultadoEnvio> {
  const config = getConfiguracaoEmail();
  const todos = [...p.destinatarios, ...p.copia];
  if (p.destinatarios.length === 0) return { ok: false, bloqueio: "validacao", mensagem: "Informe pelo menos um destinatário." };
  const invalidos = todos.filter((e) => !emailValido(e));
  if (invalidos.length > 0) return { ok: false, bloqueio: "validacao", mensagem: `Endereço inválido: ${invalidos.join(", ")}.` };
  if (!p.assunto.trim()) return { ok: false, bloqueio: "validacao", mensagem: "Informe o assunto." };
  // Portal do Servidor: o destino é sempre o próprio e-mail cadastrado — sem regra de domínio institucional.
  if (p.tipo !== "comprovante_rendimentos") {
    const fora = enderecosNaoAutorizados(todos, config.dominiosAutorizados);
    if (fora.length > 0) return { ok: false, bloqueio: "dominio", enderecos: fora };
  }

  if (p.anexos.length === 0) return { ok: false, bloqueio: "validacao", mensagem: "Selecione ao menos um anexo." };

  // Mesmo arquivo da exportação (tamanho real) — o limite considera a SOMA dos anexos marcados.
  const todasSpecs: RelatorioExportSpec<unknown>[] = [p.spec as RelatorioExportSpec<unknown>, ...(p.anexosExtras ?? [])];
  const anexos: AnexoEnviado[] = [];
  for (const a of p.anexos) {
    const s = todasSpecs[a.specIndex];
    if (!s) continue;
    const tamanhoBytes = (await gerarBlobAnexo(s, a.formato)).size;
    anexos.push({ specIndex: a.specIndex, formato: a.formato, nome: nomeArquivoAnexo(s, a.formato, p.versao), registros: registrosDaSpec(s), tamanhoBytes });
  }
  const bytes = anexos.reduce((t, a) => t + (a.tamanhoBytes ?? 0), 0);
  const tamanhoMb = bytes / (1024 * 1024);
  if (tamanhoMb > config.limiteAnexoMb) return { ok: false, bloqueio: "tamanho", tamanhoMb, limiteMb: config.limiteAnexoMb };

  const falhou = todos.some((e) => e.toLowerCase().includes("falha"));
  const envio: EnvioEmail = {
    id: `envio-${Date.now()}`,
    dataHora: new Date().toISOString(),
    usuario: p.usuario,
    perfil: p.perfil,
    tipo: p.tipo,
    titulo: p.spec.titulo,
    remetente: config.remetente,
    destinatarios: p.destinatarios,
    copia: p.copia,
    anexos,
    assunto: p.assunto,
    mensagem: p.mensagem,
    modeloId: p.modeloId,
    versao: p.versao,
    filtros: p.spec.filtrosAplicados,
    quantidadeRegistros: [...new Set(anexos.map((a) => a.specIndex))].reduce((t, i) => t + quantidadeDeRegistros(todasSpecs[i]), 0),
    situacao: falhou ? "falhou" : p.reenvioDe ? "reenviado" : "enviado",
    motivoFalha: falhou ? "O serviço de e-mail recusou a entrega (simulação)." : undefined,
    reenvioDe: p.reenvioDe,
    specSerializada: serializarSpec(p.spec),
    anexosExtrasSerializados: p.anexosExtras?.map((s) => serializarSpec(s)),
    titulosAnexos: todasSpecs.map((s) => s.titulo),
  };
  gravar(PROSAUDE_STORAGE_KEYS.emailEnvios, anexarEvento(getEnviosEmail(), envio));
  return falhou ? { ok: false, falha: true, envio } : { ok: true, envio };
}

/**
 * A spec tem funções (`valor` das colunas), que não vão para o localStorage. Para reenviar o MESMO
 * conteúdo a partir do histórico, congela as células já formatadas em colunas de texto.
 */
function serializarSpec<T>(spec: RelatorioExportSpec<T>): string {
  const congelarLinhas = (linhas: T[]) => linhas.map((l) => spec.colunas.map((c) => c.valor(l)));
  return JSON.stringify({
    ...spec,
    colunas: spec.colunas.map((c) => ({ header: c.header, tipo: c.tipo, width: c.width, align: c.align, larguraPdf: c.larguraPdf })),
    linhas: congelarLinhas(spec.linhas),
    // `ordenarPor` é função: aplica a ordenação antes de congelar, para o reenvio sair na mesma ordem.
    secoes: spec.secoes?.map((s) => ({
      ...s,
      linhas: congelarLinhas(spec.ordenarPor ? [...s.linhas].sort((a, b) => spec.ordenarPor!(a).localeCompare(spec.ordenarPor!(b), "pt-BR", { sensitivity: "base" })) : s.linhas),
    })),
    ordenarPor: undefined,
  });
}

/** Reconstrói a spec congelada de um envio (reenvio a partir do histórico). */
export function specDoEnvio(envio: EnvioEmail): RelatorioExportSpec<(string | number)[]> | undefined {
  return envio.specSerializada ? desserializarSpec(envio.specSerializada) : undefined;
}

/** Anexos adicionais congelados de um envio (reenvio do mesmo e-mail completo). */
export function anexosExtrasDoEnvio(envio: EnvioEmail): RelatorioExportSpec<(string | number)[]>[] {
  return (envio.anexosExtrasSerializados ?? []).map(desserializarSpec);
}

function desserializarSpec(serializada: string): RelatorioExportSpec<(string | number)[]> {
  const bruto = JSON.parse(serializada) as RelatorioExportSpec<(string | number)[]> & {
    colunas: { header: string; tipo?: string; width?: number }[];
  };
  return {
    ...bruto,
    colunas: bruto.colunas.map((c, i) => ({ ...c, tipo: c.tipo as never, valor: (l: (string | number)[]) => l[i] })),
  } as RelatorioExportSpec<(string | number)[]>;
}

/**
 * Anexos de um envio registrado. Registros anteriores aos anexos explícitos (e a massa
 * demonstrativa) derivam a lista do antigo `formato` e das specs congeladas.
 */
export function anexosDoRegistro(envio: EnvioEmail): AnexoEnviado[] {
  if (envio.anexos?.length) return envio.anexos;
  const specs = [specDoEnvio(envio), ...anexosExtrasDoEnvio(envio)];
  const formatos: FormatoAnexo[] = envio.formato === "ambos" ? ["pdf", "xlsx"] : [envio.formato === "xlsx" ? "xlsx" : "pdf"];
  const titulos = envio.titulosAnexos ?? [envio.titulo];
  return titulos.flatMap((titulo, specIndex) =>
    formatos.map((formato) => {
      const spec = specs[specIndex];
      return {
        specIndex,
        formato,
        nome: spec ? nomeArquivoAnexo(spec, formato, envio.versao) : `${titulo}.${formato}`,
        registros: spec ? registrosDaSpec(spec) : specIndex === 0 ? envio.quantidadeRegistros : 0,
      };
    }),
  );
}
