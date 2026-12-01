/**
 * Fase 3 (HU01) — EMISSÃO OFICIAL do relatório "Aprovado pelo gerente" (aprovação por exceção da
 * Gerência), no mesmo padrão do Fechamento de Pagamento (`gerarRelatorioFechamento`): snapshot
 * IMUTÁVEL com número, data/hora e responsável; linhas congeladas (nunca recalculadas); um registro
 * já emitido não entra de novo na mesma competência/ciclo. Numeração PRÓPRIA, separada do Fechamento
 * normal: por competência (pagamento) e por ciclo (ressarcimento de meses anteriores).
 * Analista e Gerência emitem; só a Gerência gera a exceção (Fase 1).
 */
import { anexarEvento } from "./auditoria";
import { formatCompetencia, statusComprovanteLabels } from "./mock-data";
import { PROSAUDE_STORAGE_KEYS } from "./prosaude-storage";
import { getRegistrosFechamento } from "./fechamento-pagamento";
import { getRetroativosAprovadosPorExcecao, type LinhaRetroativoExcecao } from "./ressarcimento-retroativo";
import { getCicloOperacional } from "./retroativo-fluxo";
import type { RelatorioExportSpec } from "./relatorio-export";

export type OrigemAprovadosGerencia = "pagamento" | "ressarcimento";

/** Linha congelada (texto/valores já resolvidos) — vale para as duas origens. */
export interface LinhaAprovadoGerencia {
  chave: string;
  matricula: string;
  nome: string;
  competencia: string;
  /** Pagamento: total do plano e valor a ressarcir. Ressarcimento: valor pago e devido. */
  valorA?: number;
  valorB?: number;
  situacaoAnterior: string;
  gerente: string;
  matriculaGerente: string;
  dataHora: string;
  justificativa: string;
}

export interface EmissaoAprovadosGerencia {
  id: string;
  origem: OrigemAprovadosGerencia;
  /** Competência (pagamento) ou ciclo (ressarcimento) da numeração. */
  referencia: string;
  sequencia: number;
  geradoEm: string;
  responsavel: string;
  linhas: LinhaAprovadoGerencia[];
}

const ROTULO_ESTADO_RETRO: Record<string, string> = { aguardando_analise: "Em análise", negado: "Não autorizada", desabilitado: "Não habilitada" };

export function getEmissoesAprovadosGerencia(origem?: OrigemAprovadosGerencia, referencia?: string): EmissaoAprovadosGerencia[] {
  if (typeof window === "undefined") return [];
  let todas: EmissaoAprovadosGerencia[] = [];
  try {
    todas = JSON.parse(localStorage.getItem(PROSAUDE_STORAGE_KEYS.emissoesAprovadosGerencia) ?? "[]");
  } catch {
    todas = [];
  }
  return todas
    .filter((e) => (!origem || e.origem === origem) && (!referencia || e.referencia === referencia))
    .sort((a, b) => b.geradoEm.localeCompare(a.geradoEm));
}

/** Linhas atuais (ainda não congeladas) de "Aprovado pelo gerente". */
export function linhasAtuaisAprovados(origem: "pagamento", competencia: string): LinhaAprovadoGerencia[];
export function linhasAtuaisAprovados(origem: "ressarcimento"): LinhaAprovadoGerencia[];
export function linhasAtuaisAprovados(origem: OrigemAprovadosGerencia, competencia?: string): LinhaAprovadoGerencia[] {
  if (origem === "pagamento") {
    return getRegistrosFechamento(competencia!)
      .filter((r) => r.classificacao === "aprovado_gerencia")
      .map((r) => ({
        chave: `${r.beneficiarioId}:${r.competencia}`,
        matricula: r.matricula ?? "—",
        nome: r.nome,
        competencia: r.competencia,
        valorA: r.valor,
        valorB: r.valorRessarcir,
        situacaoAnterior: r.excecaoGerencia?.statusAnterior ? statusComprovanteLabels[r.excecaoGerencia.statusAnterior] : "—",
        gerente: r.excecaoGerencia?.gerente ?? "—",
        matriculaGerente: r.excecaoGerencia?.matricula ?? "—",
        dataHora: r.excecaoGerencia?.data ?? "",
        justificativa: r.excecaoGerencia?.justificativa ?? "—",
      }));
  }
  return getRetroativosAprovadosPorExcecao().map((l: LinhaRetroativoExcecao) => ({
    chave: `${l.solicitacaoId}:${l.competencia}`,
    matricula: l.matriculaTitular ?? "—",
    nome: l.nomeTitular,
    competencia: l.competencia,
    valorA: l.valorPago,
    valorB: l.valorDevido,
    situacaoAnterior: ROTULO_ESTADO_RETRO[l.estadoAnterior] ?? l.estadoAnterior,
    gerente: l.gerente,
    matriculaGerente: l.matriculaGerente,
    dataHora: l.dataHora,
    justificativa: l.justificativa ?? "—",
  }));
}

/** Registros ainda não incluídos em nenhuma emissão da mesma referência (sem duplicidade). */
export function linhasDisponiveisParaEmissao(origem: OrigemAprovadosGerencia, referencia: string): LinhaAprovadoGerencia[] {
  const atuais = origem === "pagamento" ? linhasAtuaisAprovados("pagamento", referencia) : linhasAtuaisAprovados("ressarcimento");
  const jaEmitidas = new Set(getEmissoesAprovadosGerencia(origem, referencia).flatMap((e) => e.linhas.map((l) => l.chave)));
  return atuais.filter((l) => !jaEmitidas.has(l.chave));
}

/** Referência da numeração: competência (pagamento) ou ciclo operacional vigente (ressarcimento). */
export function referenciaRessarcimento(): string {
  return getCicloOperacional();
}

export function emitirAprovadosGerencia(origem: OrigemAprovadosGerencia, referencia: string, responsavel: string): EmissaoAprovadosGerencia {
  const linhas = linhasDisponiveisParaEmissao(origem, referencia);
  if (linhas.length === 0) throw new Error("Não há registros aprovados pelo gerente ainda não incluídos em um relatório desta referência.");
  const anteriores = getEmissoesAprovadosGerencia(origem, referencia);
  const emissao: EmissaoAprovadosGerencia = {
    id: `aprov-ger-${origem}-${referencia}-${anteriores.length + 1}-${Date.now()}`,
    origem,
    referencia,
    sequencia: anteriores.length + 1,
    geradoEm: new Date().toISOString(),
    responsavel,
    linhas,
  };
  const todas = getEmissoesAprovadosGerencia();
  localStorage.setItem(PROSAUDE_STORAGE_KEYS.emissoesAprovadosGerencia, JSON.stringify(anexarEvento(todas, emissao)));
  return emissao;
}

/** Spec única (tela, emissão e e-mail): mesmas colunas para linhas atuais ou congeladas. */
export function montarSpecAprovadosGerencia(params: {
  origem: OrigemAprovadosGerencia;
  linhas: LinhaAprovadoGerencia[];
  referencia?: string;
  filtrosAplicados: string[];
  nomeArquivoBase: string;
}): RelatorioExportSpec<LinhaAprovadoGerencia> {
  const pagamento = params.origem === "pagamento";
  const dinheiro = (v?: number) => (v === undefined ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
  return {
    titulo: pagamento ? "Pagamentos aprovados pela Gerência (aprovação por exceção)" : "Ressarcimento de meses anteriores — aprovados pela Gerência (exceção)",
    origem: pagamento ? "Fechamento de Pagamento" : "Ressarcimento de meses anteriores",
    competencia: params.referencia ? formatCompetencia(params.referencia) : undefined,
    rotuloCompetencia: pagamento ? "Competência" : "Ciclo",
    filtrosAplicados: params.filtrosAplicados,
    colunas: [
      { header: "Matrícula", valor: (l) => l.matricula, tipo: "texto" },
      { header: pagamento ? "Servidor" : "Titular", valor: (l) => l.nome, tipo: "texto", width: 26 },
      { header: "Competência", valor: (l) => formatCompetencia(l.competencia), tipo: "texto" },
      { header: pagamento ? "Valor Total do Plano" : "Valor Pago", valor: (l) => dinheiro(l.valorA), tipo: "texto" },
      { header: pagamento ? "Valor a Ressarcir" : "Valor Devido", valor: (l) => dinheiro(l.valorB), tipo: "texto" },
      { header: "Situação anterior", valor: (l) => l.situacaoAnterior, tipo: "texto" },
      { header: "Gerente", valor: (l) => l.gerente, tipo: "texto" },
      { header: "Matrícula do gerente", valor: (l) => l.matriculaGerente, tipo: "texto" },
      { header: "Data/hora da aprovação", valor: (l) => (l.dataHora ? new Date(l.dataHora).toLocaleString("pt-BR") : "—"), tipo: "texto" },
      { header: "Justificativa", valor: (l) => l.justificativa, tipo: "texto", width: 34 },
    ],
    linhas: params.linhas,
    nomeArquivoBase: params.nomeArquivoBase,
  };
}

export function specDaEmissaoAprovados(e: EmissaoAprovadosGerencia): RelatorioExportSpec<LinhaAprovadoGerencia> {
  return montarSpecAprovadosGerencia({
    origem: e.origem,
    linhas: e.linhas,
    referencia: e.referencia,
    filtrosAplicados: [`Relatório nº ${e.sequencia} — ${formatCompetencia(e.referencia)}`, `Emitido em ${new Date(e.geradoEm).toLocaleString("pt-BR")} por ${e.responsavel}`],
    nomeArquivoBase: `pro-saude_aprovados_gerencia_${e.origem}_${e.referencia}_n${e.sequencia}`,
  });
}
