import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { UltimaNotificacaoCobranca } from "@/components/UltimaNotificacaoCobranca";
import { HistoricoAvisosPendencia } from "@/components/HistoricoAvisosPendencia";
import { EnviarCobrancaEmail } from "@/components/EnviarCobrancaEmail";
import { getPendenciasNotificaveis, type PendenciaNotificavel } from "@/lib/notificacoes-pendencias";
import { garantirMassaDemonstracaoFase1 } from "@/lib/massa-demonstracao-fase1";
import { useEffect, useMemo, useState } from "react";
import {
  X,
  Eye,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Ban,
  ArrowUpCircle,
  Undo2,
  FilePlus,
  FileSignature,
  Clock,
  FileSpreadsheet,
  ShieldCheck,
  PenLine,
  Mail,
} from "lucide-react";
import { ComprovanteStatusBadge } from "@/components/ComprovanteStatusBadge";
import { PlanilhaStatusBadge } from "@/components/PlanilhaStatusBadge";
import { DocPreview } from "@/components/DocPreview";
import { CamposExtraidosForm } from "@/components/CamposExtraidosForm";
import { DivergenciaAprovacaoModal } from "@/components/DivergenciaAprovacaoModal";
import { ResumoConfiancaLeitura } from "@/components/ResumoConfiancaLeitura";
import { useAdminRole } from "@/lib/use-admin-role";
import {
  beneficiariosPagamento,
  formatCompetencia,
  formatCurrency,
  analistaReferencia,
  gerenteReferencia,
  gerenteMatriculaReferencia,
  statusComprovanteLabels,
  tipoRequerimentoLabels,
  type CampoExtraido,
  type Comprovante,
  type StatusComprovante,
  type AcaoComprovante,
  type TipoRequerimento,
} from "@/lib/mock-data";
import {
  getComprovantesUnificados,
  updateComprovantePagamento,
  getBeneficiariosPagamentoAtual,
  atualizarValorCadastradoBeneficiario,
} from "@/lib/prosaude-storage";
import {
  getCamposDoBeneficiario,
  getDivergencia,
  getDivergenciaBoletoComprovante,
  getElegibilidade,
  recomputeStatusGeral,
  getListaStatusBeneficiario,
  pagadorEhTerceiro,
} from "@/lib/comprovante-status";
import { temPeloMenosNPalavras } from "@/lib/validation-pagamento";
import { estaDentroDoPrazoRelatorio } from "@/lib/prazo-competencia";
import { ROTULO_SITUACAO_COMPROVANTES, statusDaSituacaoComprovantes, type SituacaoComprovantes } from "@/lib/dashboard-gerdab";
import {
  listarPlanilhasAssociacao,
  garantirPlanilhaExemplo,
  statusAtualPlanilha,
  getAnaliseFinanceiraVigente,
  versaoVigente,
  linhaPodeSerConsiderada,
  type PlanilhaAssociacao,
} from "@/lib/planilhas-associacao";
import { BTN_NEUTRO, BTN_PRIMARIO } from "@/lib/ui-botoes";

/** Resumo neutro da conferência (só para planilhas com análise concluída): quantas linhas foram
 *  consideradas na composição do Fechamento, do total de linhas válidas da versão vigente. */
function resumoConferencia(p: PlanilhaAssociacao): string {
  const analise = getAnaliseFinanceiraVigente(p);
  if (!analise) return "—";
  const validos = versaoVigente(p).registros.filter(linhaPodeSerConsiderada).length;
  return `${analise.indicesConsiderados.length} de ${validos} linhas consideradas`;
}

/** Parâmetros de URL (Dashboard e demais atalhos): `competencia` (AAAA-MM), `situacao` (grupo de status
 *  do Dashboard) e `aba`. Sem parâmetros a tela se comporta exatamente como antes. */
type SearchComprovantes = { competencia?: string; situacao?: SituacaoComprovantes; aba?: "comprovantes" | "historico" | "planilhas" };

export const Route = createFileRoute("/admin/comprovantes")({
  validateSearch: (search: Record<string, unknown>): SearchComprovantes => ({
    competencia: typeof search.competencia === "string" && /^\d{4}-\d{2}$/.test(search.competencia) ? search.competencia : undefined,
    situacao: search.situacao === "aguardando" || search.situacao === "validados" || search.situacao === "devolvidos" ? search.situacao : undefined,
    aba: search.aba === "comprovantes" || search.aba === "historico" || search.aba === "planilhas" ? search.aba : undefined,
  }),
  component: Comprovantes,
});

// Navegação (revisão): a aba "Retroativos" saiu desta tela — o Ressarcimento Retroativo (novo
// módulo) já tem área própria no menu lateral ("Retroativos"), e mantê-la aqui também duplicava a
// entrada. Os comprovantes do retroativo "leve" legado (`Comprovante.isRetroativo`, status
// `retroativo_*` — ver `docs/MODULO_PAGAMENTO.md` §3.12/4.5, mecanismo distinto e mais antigo que
// o módulo novo) continuam existindo e intactos; só perderam uma aba dedicada nesta tela, sem
// remoção de dado ou de regra.
type Tab = "comprovantes" | "historico" | "planilhas";

const statusPorTab: Record<Tab, StatusComprovante[]> = {
  comprovantes: ["em_analise"],
  historico: [
    "aprovado",
    "aprovado_com_ressalva",
    "recusado",
    "retroativo_aprovado",
    "retroativo_recusado",
    "correcao_solicitada",
    "aprovado_pelo_gerente",
  ],
  // "Planilhas - Associações" não filtra `StatusComprovante` — tem seu próprio vocabulário de
  // status (`StatusPlanilhaAssociacao`) e sua própria listagem, renderizada à parte (ver
  // `tab === "planilhas"` abaixo). Presente aqui só para satisfazer o tipo `Record<Tab, ...>`.
  planilhas: [],
};

// Status em que há ação disponível — Analista e Gerência têm exatamente as mesmas ações
// (retroativo não exige mais 2ª alçada obrigatória). `retroativo_aguardando_analista` e
// `retroativo_aguardando_gerencia` são a mesma coisa que `retroativo_aguardando_aprovacao`,
// só com o nome antigo — registros presos neles (de antes da renomeação) continuam pendentes
// de decisão, então também ficam acionáveis por qualquer um dos dois papéis. Só
// `retroativo_devolvido` continua exclusivamente histórico (representa uma devolução já
// decidida sob a antiga 2ª alçada, não uma pendência equivalente à aprovação única).
const statusComAcaoDisponivel: StatusComprovante[] = [
  "em_analise",
  "retroativo_aguardando_aprovacao",
  "retroativo_aguardando_analista",
  "retroativo_aguardando_gerencia",
];

/** Fase 1 (reunião 24/11/2026) — status em que a Gerência pode "Aprovar por exceção": qualquer
 *  pagamento ainda não aprovado, inclusive os bloqueados (não elegível, comprovante de terceiro),
 *  os recusados e os com correção solicitada. */
const statusComExcecaoDisponivel: StatusComprovante[] = [
  ...statusComAcaoDisponivel,
  "correcao_solicitada",
  "recusado",
  "retroativo_recusado",
];

type SubFormTipo = "ressalva" | "correcao" | "recusar" | "complementar" | "requerimento" | "excecao" | "corrigir";

const titularDoGrupo = beneficiariosPagamento.find((b) => b.parentesco === "Titular");

const chaveCampoLabel: Record<CampoExtraido["chave"], string> = {
  nome: "Nome",
  cpf: "CPF",
  operadora: "Operadora",
  competencia: "Competência",
  vencimento: "Vencimento",
  valor: "Valor",
  dataPagamento: "Data do Pagamento",
  pagador: "Pagador",
};

const APENAS_GERENCIA = "Disponível apenas para a Gerência";

function nomeBeneficiario(id: string): string {
  return beneficiariosPagamento.find((b) => b.id === id)?.nome ?? id;
}

function Comprovantes() {
  const role = useAdminRole();
  const isGerencia = role === "gerencia";
  const autor = isGerencia ? gerenteReferencia : analistaReferencia;
  const etapaAtual: "analista" | "gerencia" = isGerencia ? "gerencia" : "analista";
  const [refreshKey, setRefreshKey] = useState(0);
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>(search.aba ?? (search.situacao && search.situacao !== "aguardando" ? "historico" : "comprovantes"));
  const [openId, setOpenId] = useState<string | null>(null);
  const [subForm, setSubForm] = useState<{ beneficiarioId: string; tipo: SubFormTipo } | null>(null);
  const [comentario, setComentario] = useState("");
  const [motivo, setMotivo] = useState("Documento ilegível");
  const [requerimentoTipo, setRequerimentoTipo] = useState<TipoRequerimento>("mudanca_plano");
  /** Campos em edição pela Gerência em "Corrigir valores extraídos". */
  const [camposEdicao, setCamposEdicao] = useState<CampoExtraido[]>([]);
  const [divergencia, setDivergencia] = useState<{
    comprovanteId: string;
    beneficiarioId: string;
    valorExtraido: number;
    valorCadastrado: number;
    justificativaServidor?: string;
  } | null>(null);

  const todos = useMemo(() => getComprovantesUnificados(), [refreshKey]);
  // Sempre o cadastro "atual" (seed + correções já aplicadas pela GERDAB) — nunca o seed puro,
  // para que uma divergência cadastral já resolvida não volte a aparecer em outro comprovante.
  const beneficiariosAtuais = useMemo(() => getBeneficiariosPagamentoAtual(), [refreshKey]);
  const cur = todos.find((c) => c.id === openId) ?? null;
  // Filtro vindo da URL (Dashboard): grupo de situação (substitui o filtro de status da aba) e competência.
  const filtrados = todos.filter(
    (c) =>
      (search.situacao ? statusDaSituacaoComprovantes(search.situacao).includes(c.status) : statusPorTab[tab].includes(c.status)) &&
      (!search.competencia || c.competencia === search.competencia),
  );
  const temFiltroUrl = !!(search.situacao || search.competencia);

  // Aba "Planilhas - Associações" — garante o exemplo permanente (mesmo padrão de
  // `garantirExemploDocumentoEmAnalise`, idempotente) e lê as planilhas já persistidas.
  useEffect(() => {
    garantirPlanilhaExemplo();
    garantirMassaDemonstracaoFase1(); // DEMONSTRAÇÃO (Fase 1)
    setRefreshKey((k) => k + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const planilhas = useMemo(() => listarPlanilhasAssociacao(), [refreshKey]);
  // Fase 4 (HU02) — pendências das associações (planilha não enviada ou com correção solicitada).
  const [pendenciasPlanilha, setPendenciasPlanilha] = useState<PendenciaNotificavel[]>([]);
  const [versaoCobranca, setVersaoCobranca] = useState(0);
  const [cobrandoPlanilha, setCobrandoPlanilha] = useState<PendenciaNotificavel | null>(null);
  useEffect(() => {
    if (tab === "planilhas") setPendenciasPlanilha(getPendenciasNotificaveis().filter((p) => p.tipo === "planilha_associacao" && p.destinatario.tipo === "associacao"));
  }, [tab, refreshKey, versaoCobranca]);
  const pendenciaDaPlanilha = (id: string) => pendenciasPlanilha.find((x) => x.id.startsWith(`plan-${id}@`));
  const naoEnviadas = pendenciasPlanilha.filter((x) => x.id.startsWith("plan-nao-enviada-"));

  function refresh() {
    setRefreshKey((k) => k + 1);
  }

  function fecharModal() {
    setOpenId(null);
    setSubForm(null);
    setComentario("");
    setMotivo("Documento ilegível");
    setRequerimentoTipo("mudanca_plano");
    setCamposEdicao([]);
  }

  /** Autoria das ações exclusivas da Gerência — nome e matrícula (Fase 1). */
  const autoriaGerencia = { aprovadoPor: gerenteReferencia, matricula: gerenteMatriculaReferencia, etapa: "gerencia" as const };

  function registrarAcao(
    comprovante: Comprovante,
    beneficiarioId: string,
    novoStatus: StatusComprovante,
    acao: Omit<AcaoComprovante, "beneficiarioId">,
  ) {
    const multi = comprovante.beneficiarioIds.length > 1;
    const acaoLog: AcaoComprovante = multi ? { ...acao, beneficiarioId } : acao;

    if (multi) {
      const listaAtual = getListaStatusBeneficiario(comprovante);
      const novaLista = listaAtual.map((s) =>
        s.beneficiarioId === beneficiarioId ? { ...s, status: novoStatus, comentario: acao.comentario } : s,
      );
      updateComprovantePagamento(comprovante.id, {
        statusPorBeneficiario: novaLista,
        status: recomputeStatusGeral(novaLista),
        aprovacoes: [...comprovante.aprovacoes, acaoLog],
      });
    } else {
      updateComprovantePagamento(comprovante.id, {
        status: novoStatus,
        aprovacoes: [...comprovante.aprovacoes, acaoLog],
      });
    }
    refresh();
    setSubForm(null);
    setComentario("");
  }

  /** Próximo status ao aprovar — retroativo tem aprovação única, por qualquer um dos dois papéis.
   *  Os 2 status legados "aguardando analista/gerência" resolvem para o mesmo lugar que o status
   *  atual (`retroativo_aguardando_aprovacao`) — são a mesma pendência, só com o nome antigo. */
  function proximoStatusAprovacao(statusAtual: StatusComprovante): StatusComprovante {
    if (
      statusAtual === "retroativo_aguardando_aprovacao" ||
      statusAtual === "retroativo_aguardando_analista" ||
      statusAtual === "retroativo_aguardando_gerencia"
    ) {
      return "retroativo_aprovado";
    }
    return "aprovado";
  }

  function aprovar(comprovante: Comprovante, beneficiarioId: string) {
    const beneficiario = beneficiariosAtuais.find((b) => b.id === beneficiarioId);
    if (!beneficiario) return;
    // "valorExtraido" aqui é o valor ELEGÍVEL (não o bruto/total) — é o que a divergência
    // cadastral compara com o cadastro, ver `getDivergencia`/`valorDivergeDoCadastro`.
    const { divergente, valorElegivel: valorExtraido } = getDivergencia(comprovante, beneficiario);

    if (divergente) {
      setDivergencia({
        comprovanteId: comprovante.id,
        beneficiarioId,
        valorExtraido,
        valorCadastrado: beneficiario.valorCadastrado,
        justificativaServidor: comprovante.justificativasDivergencia?.find(
          (j) => j.beneficiarioId === beneficiarioId,
        )?.texto,
      });
      return;
    }

    registrarAcao(comprovante, beneficiarioId, proximoStatusAprovacao(comprovante.status), {
      etapa: etapaAtual,
      acao: "aprovado",
      aprovadoPor: autor,
      data: new Date().toISOString(),
    });
  }

  /** GERDAB decide que o valor encontrado está correto: corrige o cadastro do beneficiário e
   *  aprova o comprovante normalmente (não é mais "com ressalva" — o cadastro passou a bater). */
  function aprovarEAtualizarCadastro(justificativaGerencia: string) {
    if (!divergencia || !isGerencia) return;
    const comprovante = todos.find((c) => c.id === divergencia.comprovanteId);
    if (!comprovante) return;

    // Fase 1: exclusivo da Gerência, com justificativa própria, nome e matrícula registrados.
    if (!atualizarValorCadastradoBeneficiario(divergencia.beneficiarioId, divergencia.valorExtraido)) return;
    registrarAcao(comprovante, divergencia.beneficiarioId, proximoStatusAprovacao(comprovante.status), {
      ...autoriaGerencia,
      acao: "valor_cadastral_atualizado",
      data: new Date().toISOString(),
      comentario: justificativaGerencia,
      motivo: divergencia.justificativaServidor ? `Justificativa do servidor: ${divergencia.justificativaServidor}` : undefined,
      valorAnterior: divergencia.valorCadastrado,
      valorNovo: divergencia.valorExtraido,
    });
    setDivergencia(null);
  }

  /** Fase 1 — "Aprovar por exceção" (exclusivo da Gerência): aprova qualquer pagamento, inclusive
   *  recusado ou bloqueado. Status próprio "Aprovado pelo gerente", fora do Fechamento normal. */
  function aprovarPorExcecao(comprovante: Comprovante, beneficiarioId: string) {
    if (!isGerencia) return;
    registrarAcao(comprovante, beneficiarioId, "aprovado_pelo_gerente", {
      ...autoriaGerencia,
      acao: "aprovado_por_excecao",
      data: new Date().toISOString(),
      comentario,
      statusAnterior: statusDoBeneficiario(comprovante, beneficiarioId),
    });
  }

  /** Fase 1 — "Corrigir valores extraídos" (exclusivo da Gerência): grava os campos corrigidos,
   *  com valores antes/depois, justificativa, nome e matrícula. Não muda o status. */
  function corrigirValoresExtraidos(comprovante: Comprovante, beneficiarioId: string) {
    if (!isGerencia) return;
    const antes = getCamposDoBeneficiario(comprovante, beneficiarioId);
    const camposAlterados = camposEdicao
      .map((c) => ({ chave: c.chave, antes: antes.find((a) => a.chave === c.chave)?.valor ?? "", depois: c.valor }))
      .filter((c) => c.antes !== c.depois);
    if (camposAlterados.length === 0) return;
    const patchCampos: Partial<Comprovante> = comprovante.gruposExtraidos
      ? {
          gruposExtraidos: comprovante.gruposExtraidos.map((g) =>
            g.beneficiarioId === beneficiarioId ? { ...g, campos: camposEdicao } : g,
          ),
        }
      : { camposExtraidos: camposEdicao };
    updateComprovantePagamento(comprovante.id, {
      ...patchCampos,
      aprovacoes: [
        ...comprovante.aprovacoes,
        {
          ...autoriaGerencia,
          acao: "campos_corrigidos_gerdab",
          data: new Date().toISOString(),
          comentario,
          camposAlterados,
          beneficiarioId: comprovante.beneficiarioIds.length > 1 ? beneficiarioId : undefined,
        },
      ],
    });
    refresh();
    setSubForm(null);
    setComentario("");
    setCamposEdicao([]);
  }

  function statusDoBeneficiario(comprovante: Comprovante, beneficiarioId: string): StatusComprovante {
    return getListaStatusBeneficiario(comprovante).find((s) => s.beneficiarioId === beneficiarioId)?.status ?? comprovante.status;
  }

  /** Fecha o modal de divergência e reabre o fluxo padrão de "Solicitar correção"/"Recusar" —
   *  reaproveita 100% da textarea/confirmação já existente, sem duplicar UI. */
  function solicitarCorrecaoDivergencia() {
    if (!divergencia) return;
    setSubForm({ beneficiarioId: divergencia.beneficiarioId, tipo: "correcao" });
    setDivergencia(null);
  }

  function recusarDivergencia() {
    if (!divergencia) return;
    setSubForm({ beneficiarioId: divergencia.beneficiarioId, tipo: "recusar" });
    setDivergencia(null);
  }

  function confirmarSubForm(comprovante: Comprovante) {
    if (!subForm) return;
    if (subForm.tipo === "excecao") {
      aprovarPorExcecao(comprovante, subForm.beneficiarioId);
    } else if (subForm.tipo === "corrigir") {
      corrigirValoresExtraidos(comprovante, subForm.beneficiarioId);
    } else if (subForm.tipo === "ressalva") {
      registrarAcao(comprovante, subForm.beneficiarioId, "aprovado_com_ressalva", {
        etapa: etapaAtual,
        acao: "aprovado_com_ressalva",
        aprovadoPor: autor,
        data: new Date().toISOString(),
        comentario,
      });
    } else if (subForm.tipo === "correcao") {
      registrarAcao(comprovante, subForm.beneficiarioId, "correcao_solicitada", {
        etapa: etapaAtual,
        acao: "correcao_solicitada",
        aprovadoPor: autor,
        data: new Date().toISOString(),
        comentario,
      });
    } else if (subForm.tipo === "recusar") {
      // Recusa em retroativo usa um status próprio, para distinguir de uma recusa comum
      // e permitir exibir a competência original e a justificativa do atraso — vale também
      // para os 2 status legados "aguardando analista/gerência" (mesma pendência de antes
      // da renomeação, ver `proximoStatusAprovacao`).
      const statusRecusa: StatusComprovante =
        comprovante.status === "retroativo_aguardando_aprovacao" ||
        comprovante.status === "retroativo_aguardando_analista" ||
        comprovante.status === "retroativo_aguardando_gerencia"
          ? "retroativo_recusado"
          : "recusado";
      registrarAcao(comprovante, subForm.beneficiarioId, statusRecusa, {
        etapa: etapaAtual,
        acao: "recusado",
        aprovadoPor: autor,
        data: new Date().toISOString(),
        motivo,
        comentario,
      });
    } else if (subForm.tipo === "complementar") {
      // Não altera o status — é apenas um pedido adicional, registrado no histórico e destacado ao Servidor.
      updateComprovantePagamento(comprovante.id, {
        solicitacaoComplementar: { motivo: comentario, solicitadoPor: autor, data: new Date().toISOString() },
        aprovacoes: [
          ...comprovante.aprovacoes,
          {
            etapa: etapaAtual,
            acao: "documento_complementar_solicitado",
            aprovadoPor: autor,
            data: new Date().toISOString(),
            comentario,
          },
        ],
      });
      refresh();
      setSubForm(null);
      setComentario("");
    } else if (subForm.tipo === "requerimento") {
      // Também não altera o status — generaliza o mesmo padrão de "complementar", mas aponta
      // para um requerimento em outro módulo (sem ponte automática de volta, ver mock-data.ts).
      const beneficiarioIdAlvo = comprovante.beneficiarioIds.length > 1 ? subForm.beneficiarioId : undefined;
      updateComprovantePagamento(comprovante.id, {
        solicitacaoRequerimento: {
          tipo: requerimentoTipo,
          motivo: comentario,
          solicitadoPor: autor,
          data: new Date().toISOString(),
          beneficiarioId: beneficiarioIdAlvo,
        },
        aprovacoes: [
          ...comprovante.aprovacoes,
          {
            etapa: etapaAtual,
            acao: "requerimento_solicitado",
            aprovadoPor: autor,
            data: new Date().toISOString(),
            comentario,
            beneficiarioId: beneficiarioIdAlvo,
          },
        ],
      });
      refresh();
      setSubForm(null);
      setComentario("");
      setRequerimentoTipo("mudanca_plano");
    }
  }

  return (
    <div className="p-4 sm:p-8 max-w-5xl mx-auto space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Comprovantes</h1>
        <p className="text-sm text-muted-foreground">
          Conferência de comprovantes do auxílio-saúde • Perfil ativo: {role === "gerencia" ? "Gerência" : "Analista"}
        </p>
      </header>

      <div className="flex gap-2 border-b border-border">
        {(
          [
            ["comprovantes", "Comprovantes"],
            ["planilhas", "Planilhas - Associações"],
            ["historico", "Histórico"],
          ] as [Tab, string][]
        ).map(([value, label]) => (
          <button
            key={value}
            onClick={() => {
              setTab(value);
              if (search.situacao) navigate({ to: "/admin/comprovantes", search: { competencia: search.competencia, aba: value } });
            }}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition ${
              tab === value ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab !== "planilhas" && temFiltroUrl && (
        <div className="flex flex-wrap items-center gap-2 text-sm" role="status">
          <span className="text-muted-foreground">Filtro aplicado:</span>
          {search.competencia && <span className="rounded-full bg-primary/10 text-primary px-2.5 py-0.5 text-xs font-medium">Competência {formatCompetencia(search.competencia)}</span>}
          {search.situacao && <span className="rounded-full bg-primary/10 text-primary px-2.5 py-0.5 text-xs font-medium">{ROTULO_SITUACAO_COMPROVANTES[search.situacao]}</span>}
          <button type="button" onClick={() => navigate({ to: "/admin/comprovantes", search: {} })} className="text-xs text-primary hover:underline">Limpar filtro</button>
        </div>
      )}

      {tab !== "planilhas" && (
        <div className="space-y-3">
          {filtrados.map((c) => (
            <article key={c.id} className="bg-card rounded-xl border border-border shadow-card p-5">
              <header className="flex justify-between items-start mb-3 gap-3">
                <div className="min-w-0">
                  <p className="font-semibold truncate">{c.arquivos.map((a) => a.nome).join(", ")}</p>
                  <p className="text-sm text-muted-foreground">
                    {c.beneficiarioIds.map(nomeBeneficiario).join(", ")} • {formatCompetencia(c.competencia)}
                    {c.isRetroativo && " • Retroativo"}
                  </p>
                  <UltimaNotificacaoCobranca trecho={c.id} />
                  {c.operadoraDivergenteCadastro && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-warning mt-1">
                      <AlertTriangle className="h-3 w-3" /> Operadora divergente do cadastro
                    </span>
                  )}
                </div>
                <ComprovanteStatusBadge status={c.status} />
              </header>

              {c.status === "retroativo_devolvido" && (
                <p className="text-xs text-muted-foreground italic mb-2 flex items-center gap-1.5">
                  <Undo2 className="h-3.5 w-3.5" /> Registro legado — devolução da antiga 2ª alçada.
                </p>
              )}

              <div className="flex flex-wrap gap-2 pt-3 border-t border-border">
                <button
                  onClick={() => setOpenId(c.id)}
                  className="text-sm border border-border rounded-md px-4 py-2 hover:bg-muted flex items-center gap-1.5"
                >
                  <Eye className="h-3.5 w-3.5" /> Visualizar
                </button>
              </div>
            </article>
          ))}
          {filtrados.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-8">Nenhum comprovante nesta aba.</p>
          )}
        </div>
      )}

      {tab === "planilhas" && (
        <div className="bg-card rounded-xl border border-border shadow-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-3">Associação</th>
                <th className="text-left px-4 py-3">Competência</th>
                <th className="text-left px-4 py-3">Data de Envio</th>
                <th className="text-center px-4 py-3">Qtd. Registros</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="text-left px-4 py-3">Conferência financeira</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {planilhas.map((p) => {
                const versao = versaoVigente(p);
                return (
                  <tr key={p.id} className="border-t border-border">
                    <td className="px-4 py-2 font-medium">{p.associacao}</td>
                    <td className="px-4 py-2">{formatCompetencia(p.competencia)}</td>
                    <td className="px-4 py-2 text-muted-foreground">
                      {new Date(versao.enviadoEm).toLocaleDateString("pt-BR")}
                      {p.versoes.length > 1 && (
                        <span className="text-xs"> (versão {versao.versao})</span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-center">{versao.registros.length}</td>
                    <td className="px-4 py-2">
                      <PlanilhaStatusBadge status={statusAtualPlanilha(p)} />
                      {pendenciaDaPlanilha(p.id) && <HistoricoAvisosPendencia pendenciaId={pendenciaDaPlanilha(p.id)!.id} versao={versaoCobranca} />}
                    </td>
                    <td className="px-4 py-2 text-muted-foreground">
                      {statusAtualPlanilha(p) === "aprovada" ? resumoConferencia(p) : "—"}
                    </td>
                    <td className="px-4 py-2 text-right whitespace-nowrap">
                      {pendenciaDaPlanilha(p.id) && (
                        <BotaoCobrarPlanilha pendencia={pendenciaDaPlanilha(p.id)!} onCobrar={setCobrandoPlanilha} />
                      )}
                      {/* Abre a tela ampla de análise (não mais um modal estreito). */}
                      <Link
                        to="/admin/planilhas/$id"
                        params={{ id: p.id }}
                        className={`inline-flex items-center gap-1.5 ${statusAtualPlanilha(p) === "em_analise" ? BTN_PRIMARIO : BTN_NEUTRO}`}
                      >
                        <Eye className="h-3.5 w-3.5" /> {statusAtualPlanilha(p) === "em_analise" ? "Analisar" : "Ver"}
                      </Link>
                    </td>
                  </tr>
                );
              })}
              {naoEnviadas.map((x) => {
                const [, comp] = x.id.match(/-(\d{4}-\d{2})$/) ?? [];
                return (
                  <tr key={x.id} className="border-t border-border">
                    <td className="px-4 py-2 font-medium">{x.destinatario.nome.charAt(0) + x.destinatario.nome.slice(1).toLowerCase()}</td>
                    <td className="px-4 py-2">{comp ? formatCompetencia(comp) : "—"}</td>
                    <td className="px-4 py-2 text-muted-foreground">—</td>
                    <td className="px-4 py-2 text-center text-muted-foreground">—</td>
                    <td className="px-4 py-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium bg-muted text-muted-foreground">
                        <span className="h-1.5 w-1.5 rounded-full bg-current" /> Não enviada
                      </span>
                      <HistoricoAvisosPendencia pendenciaId={x.id} versao={versaoCobranca} />
                    </td>
                    <td className="px-4 py-2 text-muted-foreground">—</td>
                    <td className="px-4 py-2 text-right">
                      <BotaoCobrarPlanilha pendencia={x} onCobrar={setCobrandoPlanilha} />
                    </td>
                  </tr>
                );
              })}
              {planilhas.length === 0 && naoEnviadas.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <FileSpreadsheet className="h-4 w-4" /> Nenhuma planilha de associação recebida ainda.
                    </span>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {cobrandoPlanilha && (
        <EnviarCobrancaEmail
          pendencias={[cobrandoPlanilha]}
          onEnviado={() => setVersaoCobranca((v) => v + 1)}
          onFechar={() => {
            setCobrandoPlanilha(null);
            setVersaoCobranca((v) => v + 1);
          }}
        />
      )}

      {/* Modal principal — visualização + ações por beneficiário */}
      {cur && (
        <div className="camada-modal-fundo fixed inset-0 flex items-end sm:items-center justify-center p-0 sm:p-4 z-50">
          <div className="bg-card rounded-t-2xl sm:rounded-2xl shadow-elevated max-w-2xl w-full max-h-[92vh] overflow-y-auto">
            <header className="px-6 py-4 border-b border-border flex justify-between items-center sticky top-0 bg-card z-10">
              <div>
                <h2 className="font-semibold">{cur.arquivos.map((a) => a.nome).join(", ")}</h2>
                <p className="text-xs text-muted-foreground">
                  {formatCompetencia(cur.competencia)}
                  {cur.isRetroativo && " • Retroativo"}
                </p>
                {cur.operadoraDivergenteCadastro && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-warning mt-1">
                    <AlertTriangle className="h-3 w-3" /> Operadora divergente do cadastro — considere solicitar
                    requerimento de mudança de plano
                  </span>
                )}
                <span
                  className={`inline-flex items-center gap-1 text-xs font-medium mt-1 ${
                    estaDentroDoPrazoRelatorio(cur.competencia, cur.dataEnvio) ? "text-muted-foreground" : "text-warning"
                  }`}
                >
                  <Clock className="h-3 w-3" />
                  {estaDentroDoPrazoRelatorio(cur.competencia, cur.dataEnvio)
                    ? `Dentro do prazo do relatório de ${formatCompetencia(cur.competencia)}`
                    : `Fora do prazo — computa como retroativo no relatório de ${formatCompetencia(cur.competencia)}`}
                </span>
              </div>
              <button onClick={fecharModal} className="p-1 hover:bg-muted rounded-md">
                <X className="h-4 w-4" />
              </button>
            </header>

            <div className="p-6 space-y-5">
              <div className="space-y-2">
                {cur.arquivos.map((a) => (
                  <DocPreview key={a.nome} filename={a.nome} />
                ))}
              </div>

              {cur.isRetroativo && cur.justificativaAtraso && (
                <div className="bg-muted/50 rounded-lg p-3 text-xs">
                  <p className="font-medium text-muted-foreground mb-1">Justificativa do atraso (servidor):</p>
                  <p>{cur.justificativaAtraso}</p>
                </div>
              )}

              {getListaStatusBeneficiario(cur).map(({ beneficiarioId, status: statusBeneficiario }) => {
                const beneficiario = beneficiariosAtuais.find((b) => b.id === beneficiarioId);
                const campos = getCamposDoBeneficiario(cur, beneficiarioId);
                const historico = cur.aprovacoes.filter(
                  (a) => !a.beneficiarioId || a.beneficiarioId === beneficiarioId,
                );
                const decisaoAnalista = [...historico]
                  .reverse()
                  .find((a) => a.etapa === "analista" && (a.acao === "aprovado" || a.acao === "aprovado_com_ressalva"));
                const devolucaoGerencia = [...historico].reverse().find((a) => a.acao === "devolvido_analista");

                const acoesDisponiveis = statusComAcaoDisponivel.includes(statusBeneficiario);
                const excecaoDisponivel = statusComExcecaoDisponivel.includes(statusBeneficiario);
                const emSubForm = subForm?.beneficiarioId === beneficiarioId;
                // Fase 1 — comprovante em nome de terceiro: Aprovar/Ressalva indisponíveis para os
                // dois perfis; só recusa/correção/solicitações ou a exceção da Gerência.
                const terceiro = pagadorEhTerceiro(campos, titularDoGrupo?.nome);
                const { elegivel, decomposicao } = beneficiario
                  ? getElegibilidade(cur, beneficiario)
                  : { elegivel: true, decomposicao: { itens: [], valorTotal: 0, valorElegivel: 0, valorNaoReembolsavel: 0 } };
                const { divergente: boletoComprovanteDivergente } = beneficiario
                  ? getDivergenciaBoletoComprovante(cur, beneficiario)
                  : { divergente: false };
                const justificativaDivergenciaServidor = cur.justificativasDivergencia?.find(
                  (j) => j.beneficiarioId === beneficiarioId,
                )?.texto;
                const requerimentoRelevante =
                  cur.solicitacaoRequerimento &&
                  (!cur.solicitacaoRequerimento.beneficiarioId || cur.solicitacaoRequerimento.beneficiarioId === beneficiarioId);

                return (
                  <div key={beneficiarioId} className="border border-border rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold">{beneficiario?.nome}</p>
                      <ComprovanteStatusBadge status={cur.beneficiarioIds.length > 1 ? statusBeneficiario : cur.status} />
                    </div>

                    {terceiro && (
                      <div className="bg-destructive/5 border border-destructive/20 rounded-lg p-3 text-xs" role="alert">
                        <p className="font-medium text-destructive flex items-center gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5" /> Comprovante em nome de terceiro
                        </p>
                        <p className="text-muted-foreground mt-1">
                          O comprovante de pagamento deve estar em nome do titular ({titularDoGrupo?.nome}). Aprovar e
                          Aprovar com ressalva ficam indisponíveis; cabe recusa, correção, solicitação ou aprovação por
                          exceção da Gerência.
                        </p>
                      </div>
                    )}

                    <ResumoConfiancaLeitura campos={campos} />

                    {emSubForm && subForm.tipo === "corrigir" ? (
                      <CamposExtraidosForm
                        titulo="Corrigir valores extraídos (Gerência)"
                        campos={camposEdicao}
                        onChange={setCamposEdicao}
                        valorCadastrado={beneficiario?.valorCadastrado}
                        nomeTitular={titularDoGrupo?.nome}
                      />
                    ) : (
                      <CamposExtraidosForm
                        campos={campos}
                        readOnly
                        valorCadastrado={beneficiario?.valorCadastrado}
                        valorEstimadoContrato={beneficiario?.valorContratoEstimado}
                        nomeTitular={titularDoGrupo?.nome}
                        decomposicaoValor={decomposicao}
                        divergenciaBoletoComprovante={boletoComprovanteDivergente}
                      />
                    )}

                    {justificativaDivergenciaServidor && (
                      <div className="bg-warning/10 border border-warning/30 rounded-lg p-3 text-xs space-y-1">
                        <p className="font-medium text-warning flex items-center gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5" /> Justificativa da divergência (servidor):
                        </p>
                        <p>{justificativaDivergenciaServidor}</p>
                      </div>
                    )}

                    {cur.solicitacaoComplementar && (
                      <p className="text-xs text-muted-foreground italic">
                        Documento complementar já solicitado em{" "}
                        {new Date(cur.solicitacaoComplementar.data).toLocaleString("pt-BR")} por{" "}
                        {cur.solicitacaoComplementar.solicitadoPor} — aguardando o Servidor anexar.
                      </p>
                    )}

                    {requerimentoRelevante && cur.solicitacaoRequerimento && (
                      <p className="text-xs text-muted-foreground italic">
                        Requerimento de {tipoRequerimentoLabels[cur.solicitacaoRequerimento.tipo]} já solicitado em{" "}
                        {new Date(cur.solicitacaoRequerimento.data).toLocaleString("pt-BR")} por{" "}
                        {cur.solicitacaoRequerimento.solicitadoPor} — aguardando o Servidor abrir.
                      </p>
                    )}

                    {statusBeneficiario === "retroativo_devolvido" && devolucaoGerencia && (
                      <div className="bg-warning/10 border border-warning/30 rounded-lg p-3 text-xs space-y-1">
                        <p className="font-medium text-warning flex items-center gap-1.5">
                          <Undo2 className="h-3.5 w-3.5" /> Devolvido pela Gerência — ajuste necessário
                        </p>
                        <p>{devolucaoGerencia.comentario}</p>
                        <p className="text-muted-foreground">
                          {devolucaoGerencia.aprovadoPor} em {new Date(devolucaoGerencia.data).toLocaleString("pt-BR")}
                        </p>
                      </div>
                    )}

                    {statusBeneficiario === "retroativo_aguardando_gerencia" && decisaoAnalista && (
                      <div className="bg-muted/50 rounded-lg p-3 text-xs space-y-1">
                        <p className="font-medium text-muted-foreground">Decisão do Analista (1ª alçada):</p>
                        <p>
                          {decisaoAnalista.acao === "aprovado_com_ressalva" ? "Aprovou com ressalva" : "Aprovou"}
                          {decisaoAnalista.comentario && ` — "${decisaoAnalista.comentario}"`}
                        </p>
                        <p className="text-muted-foreground">
                          {decisaoAnalista.aprovadoPor} em {new Date(decisaoAnalista.data).toLocaleString("pt-BR")}
                        </p>
                      </div>
                    )}

                    {acoesDisponiveis && !emSubForm && (
                      <div className="flex flex-wrap gap-2 pt-2">
                        {elegivel && (
                          <button
                            onClick={() => aprovar(cur, beneficiarioId)}
                            disabled={terceiro}
                            title={terceiro ? "Comprovante em nome de terceiro: apenas recusa ou aprovação por exceção da Gerência" : undefined}
                            className="text-sm bg-success text-success-foreground rounded-md px-3 py-2 hover:opacity-90 flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Aprovar
                          </button>
                        )}
                        {elegivel && (
                          <button
                            onClick={() => setSubForm({ beneficiarioId, tipo: "ressalva" })}
                            disabled={terceiro}
                            title={terceiro ? "Comprovante em nome de terceiro: apenas recusa ou aprovação por exceção da Gerência" : undefined}
                            className="text-sm border border-warning/40 text-warning rounded-md px-3 py-2 hover:bg-warning/5 flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <AlertTriangle className="h-3.5 w-3.5" /> Aprovar com ressalva
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setCamposEdicao(campos);
                            setSubForm({ beneficiarioId, tipo: "corrigir" });
                          }}
                          disabled={!isGerencia}
                          title={!isGerencia ? APENAS_GERENCIA : undefined}
                          className="text-sm border border-border rounded-md px-3 py-2 hover:bg-muted flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <PenLine className="h-3.5 w-3.5" /> Corrigir valores extraídos
                          {!isGerencia && <span className="text-[10px] text-muted-foreground">({APENAS_GERENCIA})</span>}
                        </button>
                        {!cur.solicitacaoComplementar && (
                          <button
                            onClick={() => setSubForm({ beneficiarioId, tipo: "complementar" })}
                            className="text-sm border border-border rounded-md px-3 py-2 hover:bg-muted flex items-center gap-1.5"
                          >
                            <FilePlus className="h-3.5 w-3.5" /> Solicitar documento complementar
                          </button>
                        )}
                        {!cur.solicitacaoRequerimento && (
                          <button
                            onClick={() => setSubForm({ beneficiarioId, tipo: "requerimento" })}
                            className="text-sm border border-border rounded-md px-3 py-2 hover:bg-muted flex items-center gap-1.5"
                          >
                            <FileSignature className="h-3.5 w-3.5" /> Solicitar requerimento
                          </button>
                        )}
                        <button
                          onClick={() => setSubForm({ beneficiarioId, tipo: "correcao" })}
                          className="text-sm border border-border rounded-md px-3 py-2 hover:bg-muted flex items-center gap-1.5"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Solicitar correção
                        </button>
                        <button
                          onClick={() => setSubForm({ beneficiarioId, tipo: "recusar" })}
                          className="text-sm border border-destructive/30 text-destructive rounded-md px-3 py-2 hover:bg-destructive/5 flex items-center gap-1.5"
                        >
                          <Ban className="h-3.5 w-3.5" /> Recusar
                        </button>
                      </div>
                    )}

                    {/* Fase 1 — aprovação por exceção (Gerência): também em recusados e com correção solicitada. */}
                    {/* HU03 (4.1.2, RF005): para o Analista, a ação aparece desabilitada com "Disponível apenas para a Gerência". */}
                    {excecaoDisponivel && !emSubForm && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          onClick={() => setSubForm({ beneficiarioId, tipo: "excecao" })}
                          disabled={!isGerencia}
                          title={!isGerencia ? APENAS_GERENCIA : undefined}
                          className="text-sm border border-sky-700/40 text-sky-800 dark:text-sky-300 rounded-md px-3 py-2 hover:bg-sky-500/10 flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" /> Aprovar por exceção
                          {!isGerencia && <span className="text-[10px] text-muted-foreground">({APENAS_GERENCIA})</span>}
                        </button>
                        {isGerencia && (
                          <span className="text-[11px] text-muted-foreground">
                            Gera o status "Aprovado pelo gerente" e sai no relatório separado.
                          </span>
                        )}
                      </div>
                    )}

                    {emSubForm && (
                      <div className="space-y-2 pt-2 border-t border-border">
                        {subForm.tipo === "recusar" && (
                          <select
                            value={motivo}
                            onChange={(e) => setMotivo(e.target.value)}
                            className="w-full border border-input rounded-md px-3 py-2 text-sm bg-background"
                          >
                            <option>Documento ilegível</option>
                            <option>Documento incompleto</option>
                            <option>Dados inconsistentes</option>
                            <option>Outro</option>
                          </select>
                        )}
                        {subForm.tipo === "requerimento" && (
                          <select
                            value={requerimentoTipo}
                            onChange={(e) => setRequerimentoTipo(e.target.value as TipoRequerimento)}
                            className="w-full border border-input rounded-md px-3 py-2 text-sm bg-background"
                          >
                            <option value="mudanca_plano">{tipoRequerimentoLabels.mudanca_plano}</option>
                            <option value="inclusao_dependente">{tipoRequerimentoLabels.inclusao_dependente}</option>
                          </select>
                        )}
                        <textarea
                          value={comentario}
                          onChange={(e) => setComentario(e.target.value)}
                          rows={3}
                          placeholder={
                            subForm.tipo === "excecao"
                              ? "Justificativa obrigatória da aprovação por exceção (mínimo 3 palavras)..."
                              : subForm.tipo === "corrigir"
                                ? "Justificativa obrigatória da correção dos valores (mínimo 3 palavras)..."
                                : subForm.tipo === "ressalva"
                              ? "Justificativa obrigatória para aprovar com ressalva..."
                              : subForm.tipo === "correcao"
                                ? "Descreva o que precisa ser corrigido..."
                                : subForm.tipo === "complementar"
                                  ? "Descreva qual documento complementar é necessário..."
                                  : subForm.tipo === "requerimento"
                                    ? "Descreva o motivo do requerimento..."
                                    : "Detalhe o motivo da recusa..."
                          }
                          className="w-full border border-input rounded-md px-3 py-2 text-sm bg-background"
                        />
                        <div className="flex gap-2 justify-end">
                          <button
                            onClick={() => {
                              setSubForm(null);
                              setComentario("");
                              setCamposEdicao([]);
                            }}
                            className="text-sm border border-border rounded-md px-3 py-2 hover:bg-muted"
                          >
                            Cancelar
                          </button>
                          <button
                            onClick={() => confirmarSubForm(cur)}
                            disabled={
                              subForm.tipo === "excecao" || subForm.tipo === "corrigir"
                                ? !temPeloMenosNPalavras(comentario)
                                : !comentario.trim()
                            }
                            className="text-sm bg-primary text-primary-foreground rounded-md px-3 py-2 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-primary-light"
                          >
                            Confirmar
                          </button>
                        </div>
                      </div>
                    )}

                    {emSubForm && (subForm.tipo === "excecao" || subForm.tipo === "corrigir") && (
                      <p className="text-[11px] text-muted-foreground">
                        Será registrado: {gerenteReferencia} (matrícula {gerenteMatriculaReferencia}), data e hora e a justificativa.
                      </p>
                    )}

                    {!acoesDisponiveis && !(excecaoDisponivel && isGerencia) && (
                      <p className="text-xs text-muted-foreground italic flex items-center gap-1.5">
                        <ArrowUpCircle className="h-3.5 w-3.5" /> Sem ações disponíveis neste status.
                      </p>
                    )}
                  </div>
                );
              })}

              {cur.aprovacoes.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-2">Histórico de ações</p>
                  <ul className="space-y-1.5 text-xs">
                    {cur.aprovacoes.map((a, i) => (
                      <li key={i} className="bg-muted/40 rounded-md px-3 py-2">
                        <strong>{a.aprovadoPor}</strong> ({a.etapa}) —{" "}
                        {a.acao === "aprovado" && "aprovou"}
                        {a.acao === "aprovado_com_ressalva" && "aprovou com ressalva"}
                        {a.acao === "correcao_solicitada" && "solicitou correção"}
                        {a.acao === "recusado" && "recusou"}
                        {a.acao === "devolvido_analista" && "devolveu ao Analista"}
                        {a.acao === "documento_substituido" && "substituiu o documento"}
                        {a.acao === "reenviado" && "reenviou o documento"}
                        {a.acao === "documento_complementar_solicitado" && "solicitou documento complementar"}
                        {a.acao === "requerimento_solicitado" && "solicitou requerimento"}
                        {a.acao === "valor_cadastral_atualizado" && "atualizou o valor cadastral"}
                        {a.acao === "aprovado_por_excecao" && "aprovou por exceção"}
                        {a.acao === "campos_corrigidos_gerdab" && "corrigiu valores extraídos"}
                        {a.acao === "conferencia_confirmada" && "conferiu e confirmou o envio"}
                        {a.matricula && ` (matrícula ${a.matricula})`}
                        {a.beneficiarioId && ` — ${nomeBeneficiario(a.beneficiarioId)}`}
                        {" em "}
                        {new Date(a.data).toLocaleString("pt-BR")}
                        {a.motivo && ` • Motivo: ${a.motivo}`}
                        {a.valorAnterior !== undefined &&
                          a.valorNovo !== undefined &&
                          ` • De ${formatCurrency(a.valorAnterior)} para ${formatCurrency(a.valorNovo)}`}
                        {a.statusAnterior && ` • Situação anterior: ${statusComprovanteLabels[a.statusAnterior]}`}
                        {a.camposAlterados?.map((c) => ` • ${chaveCampoLabel[c.chave]}: de "${c.antes || "—"}" para "${c.depois || "—"}"`)}
                        {a.comentario && ` • "${a.comentario}"`}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <footer className="px-6 py-4 border-t border-border flex justify-end sticky bottom-0 bg-card">
              <button onClick={fecharModal} className="text-sm border border-border rounded-md px-4 py-2 hover:bg-muted">
                Fechar
              </button>
            </footer>
          </div>
        </div>
      )}

      {divergencia && (
        <DivergenciaAprovacaoModal
          open
          beneficiarioNome={nomeBeneficiario(divergencia.beneficiarioId)}
          valorExtraido={divergencia.valorExtraido}
          valorCadastrado={divergencia.valorCadastrado}
          justificativaServidor={divergencia.justificativaServidor}
          podeAtualizarCadastro={isGerencia}
          onAprovarEAtualizar={aprovarEAtualizarCadastro}
          onSolicitarCorrecao={solicitarCorrecaoDivergencia}
          onRecusar={recusarDivergencia}
          onCancel={() => setDivergencia(null)}
        />
      )}
    </div>
  );
}


/** Fase 4 (HU02) — ação discreta "Cobrar por e-mail" da pendência de uma associação (desabilitada sem e-mail). */
function BotaoCobrarPlanilha({ pendencia, onCobrar }: { pendencia: PendenciaNotificavel; onCobrar: (p: PendenciaNotificavel) => void }) {
  const semEmail = !pendencia.destinatario.email;
  return (
    <button
      type="button"
      onClick={() => onCobrar(pendencia)}
      disabled={semEmail}
      title={semEmail ? "Sem e-mail para notificação" : undefined}
      className="mr-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline disabled:text-muted-foreground disabled:no-underline disabled:cursor-not-allowed"
    >
      <Mail className="h-3.5 w-3.5" /> {semEmail ? "Sem e-mail" : "Cobrar por e-mail"}
    </button>
  );
}
