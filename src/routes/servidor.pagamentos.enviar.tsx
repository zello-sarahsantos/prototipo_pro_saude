import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Stepper, StepNav } from "@/components/Stepper";
import { BeneficiarioSelector } from "@/components/BeneficiarioSelector";
import { ArquivosAnexadosUpload, type ArquivoComDocumentos } from "@/components/ArquivosAnexadosUpload";
import { ConsolidadoCompetencia } from "@/components/ConsolidadoCompetencia";
import {
  beneficiariosPagamento,
  competenciaAtual,
  competenciasFechadas,
  formatCompetencia,
  tiposDocumentoPorPlano,
  tipoPlanoPagamentoPadrao,
  type ArquivoAnexado,
  type Comprovante,
} from "@/lib/mock-data";
import { DURACAO_LEITURA_IA_MS } from "@/lib/ocr-mock";
import { extrairGruposDoEnvio } from "@/lib/leitura-ia";
import {
  getCoberturaDocumental,
  todosContemplados,
  todosDocumentosComCoberturaDefinida,
} from "@/lib/comprovante-status";
import { ComprovacaoPelaAssociacaoAviso } from "@/components/ComprovacaoPelaAssociacaoAviso";
import { getOrigemComprovacaoServidorLogado } from "@/lib/origem-comprovacao";
import { temPeloMenosNPalavras } from "@/lib/validation-pagamento";
import {
  addComprovantePagamento,
  getComprovantesUnificados,
  saveConclusaoCompetencia,
  getBeneficiariosPagamentoAtual,
} from "@/lib/prosaude-storage";
import { getCicloDeDestino, getDataReferencia } from "@/lib/dias-uteis";

export const Route = createFileRoute("/servidor/pagamentos/enviar")({
  validateSearch: (search: Record<string, unknown>): { competencia?: string; beneficiario?: string } => ({
    competencia: typeof search.competencia === "string" ? search.competencia : undefined,
    beneficiario: typeof search.beneficiario === "string" ? search.beneficiario : undefined,
  }),
  component: EnviarComprovanteGuard,
});

/**
 * Fase 1 (reunião 24/11/2026) — análise da IA em segundo plano: o wizard termina no envio
 * ("enviado"). A leitura acontece depois (`em_leitura_ia`), e a conferência dos campos pelo
 * Servidor é feita em `/servidor/pagamentos/conferir/$id` quando a leitura termina
 * (`aguardando_conferencia`). Os antigos passos síncronos "lendo", "conferencia_beneficiarios" e
 * "confirmar_documento" deixaram de existir neste wizard.
 */
type Step = "selecao" | "upload" | "enviado" | "resumo_competencia";

const stepLabels = ["Beneficiários", "Documento", "Enviado"];

function stepIndex(step: Step): number {
  if (step === "selecao") return 0;
  if (step === "upload") return 1;
  return 2;
}

/** Servidor de Associação não tem envio individual de comprovante (comprovação é da Associação). */
function EnviarComprovanteGuard() {
  const { associacao } = getOrigemComprovacaoServidorLogado();
  if (associacao) {
    return (
      <div className="p-4">
        <ComprovacaoPelaAssociacaoAviso associacao={associacao} />
      </div>
    );
  }
  return <EnviarComprovante />;
}

function EnviarComprovante() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  // Quando aberta a partir do alerta de "competência pendente", a competência vem preenchida e travada.
  const competenciaViaAlerta =
    search.competencia && competenciasFechadas.includes(search.competencia) ? search.competencia : undefined;
  const beneficiarioViaAlerta =
    search.beneficiario && beneficiariosPagamento.some((b) => b.id === search.beneficiario)
      ? search.beneficiario
      : undefined;

  const [step, setStep] = useState<Step>("selecao");
  const [travarCompetencia, setTravarCompetencia] = useState(!!competenciaViaAlerta);
  const [competencia, setCompetencia] = useState(competenciaViaAlerta ?? competenciaAtual);
  const [justificativaAtraso, setJustificativaAtraso] = useState("");
  const [beneficiariosSelecionados, setBeneficiariosSelecionados] = useState<string[]>(
    beneficiarioViaAlerta ? [beneficiarioViaAlerta] : [],
  );
  const [arquivosSelecionados, setArquivosSelecionados] = useState<ArquivoComDocumentos[]>([]);
  const [refreshResumoKey, setRefreshResumoKey] = useState(0);

  const comprovantesExistentes = useMemo(() => getComprovantesUnificados(), [step]);
  // Cadastro "atual" (seed + correções já aplicadas pela GERDAB) — garante que uma divergência
  // cadastral já resolvida não volte a ser sinalizada num novo envio deste beneficiário.
  const beneficiariosAtuais = useMemo(() => getBeneficiariosPagamentoAtual(), [step]);

  const isRetroativo = competencia !== competenciaAtual;

  // Fase 9 (complemento) — direcionamento efetivo ao ciclo vigente/seguinte (`getCicloDeDestino`,
  // `dias-uteis.ts`, Fase 0 — nenhuma fórmula de calendário nova). Só se aplica ao envio ORDINÁRIO
  // (`competencia === competenciaAtual`, seja na primeira etapa ou ao "anexar dependente" depois,
  // que trava a mesma competência); o caminho do alerta de retroativo LEGADO (`competencia` já
  // travada numa competência antiga e fechada) não é redirecionado — não faz sentido mover um
  // registro que já pertence, por natureza, a uma competência passada específica.
  //
  // Isto NÃO é o mesmo conceito de `isRetroativo`/justificativa do atraso acima: aquele é sobre o
  // SERVIDOR ter escolhido deliberadamente uma competência passada; isto é sobre, mesmo num envio
  // ordinário da competência aberta, o RELÓGIO já ter passado do 3º dia útil — o envio continua
  // ordinário (sem justificativa, sem aprovação especial), só é contado no Fechamento do ciclo
  // seguinte em vez do vigente.
  const cicloOrdinario = getCicloDeDestino(competenciaAtual, getDataReferencia());
  const direcionadoAoCicloSeguinte = competencia === competenciaAtual && cicloOrdinario.direcionadoAoCicloSeguinte;
  const competenciaEfetiva = competencia === competenciaAtual ? cicloOrdinario.competenciaDestino : competencia;
  const beneficiariosEscolhidos = beneficiariosAtuais.filter((b) =>
    beneficiariosSelecionados.includes(b.id),
  );
  // Modalidade do grupo selecionado determina os tipos de documento permitidos — não é mais
  // um valor único e global do sistema (ver mock-data.ts, BeneficiarioPagamento.modalidadePlano).
  const modalidadeDoGrupo = beneficiariosEscolhidos[0]?.modalidadePlano ?? tipoPlanoPagamentoPadrao;
  const tiposPermitidos = tiposDocumentoPorPlano[modalidadeDoGrupo];

  const podeAvancarSelecao =
    beneficiariosSelecionados.length > 0 && (!isRetroativo || temPeloMenosNPalavras(justificativaAtraso));
  const coberturaDocumental = getCoberturaDocumental(beneficiariosEscolhidos, arquivosSelecionados, modalidadeDoGrupo);
  const podeAvancarUpload =
    arquivosSelecionados.length > 0 &&
    todosContemplados(coberturaDocumental) &&
    todosDocumentosComCoberturaDefinida(arquivosSelecionados, beneficiariosEscolhidos.length);

  /** Fase 1 — envia o documento para leitura da IA em segundo plano. Os campos são extraídos e
   *  guardados agora (o mock é determinístico), mas só ficam visíveis ao Servidor na conferência,
   *  depois de `leituraConcluiEm` (tempo demonstrativo). */
  function enviarParaLeitura() {
    const arquivosDoEnvio: ArquivoAnexado[] = arquivosSelecionados.map((a) => ({
      nome: a.file.name,
      documentos: a.documentos,
    }));
    const grupos = extrairGruposDoEnvio(beneficiariosEscolhidos, arquivosDoEnvio, competencia);
    const novoComprovante: Comprovante = {
      id: `comp-${Date.now()}`,
      arquivos: arquivosDoEnvio,
      beneficiarioIds: beneficiariosSelecionados,
      // `competenciaEfetiva`, não `competencia`: o registro é gravado no ciclo de destino
      // (vigente ou seguinte, conforme o 2º/3º dia útil) — ver nota acima de `cicloOrdinario`.
      competencia: competenciaEfetiva,
      isRetroativo,
      justificativaAtraso: isRetroativo ? justificativaAtraso : undefined,
      camposExtraidos: grupos[0]?.campos ?? [],
      gruposExtraidos: grupos.length > 1 ? grupos : undefined,
      status: "em_leitura_ia",
      statusPorBeneficiario:
        beneficiariosSelecionados.length > 1
          ? beneficiariosSelecionados.map((id) => ({ beneficiarioId: id, status: "em_leitura_ia" as const }))
          : undefined,
      aprovacoes: [],
      dataEnvio: new Date().toISOString(),
      leituraConcluiEm: new Date(Date.now() + DURACAO_LEITURA_IA_MS).toISOString(),
    };
    addComprovantePagamento(novoComprovante);
    setRefreshResumoKey((k) => k + 1);
    setStep("enviado");
  }

  /** "Anexar comprovante do dependente" a partir do Resumo — mantém a competência travada,
   *  preserva tudo já salvo e reabre o wizard só com o beneficiário faltante pré-selecionado. */
  function handleAnexarDependente(beneficiarioId: string) {
    setJustificativaAtraso("");
    setArquivosSelecionados([]);
    setBeneficiariosSelecionados([beneficiarioId]);
    setTravarCompetencia(true);
    setStep("selecao");
  }

  function handleConcluir() {
    saveConclusaoCompetencia(competenciaEfetiva);
    navigate({ to: "/servidor/pagamentos" });
  }

  return (
    <div className="p-4">
      {step !== "resumo_competencia" && step !== "enviado" && (
        <>
          <h2 className="text-lg font-semibold mb-1">Enviar Comprovante</h2>
          <p className="text-xs text-muted-foreground mb-4">
            Etapa {stepIndex(step) + 1} de {stepLabels.length}
          </p>
          <Stepper steps={stepLabels} current={stepIndex(step)} />
        </>
      )}

      {step === "selecao" && (
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1.5">Competência</label>
            <select
              value={competencia}
              onChange={(e) => setCompetencia(e.target.value)}
              disabled={travarCompetencia}
              className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm disabled:opacity-70"
            >
              <option value={competenciaAtual}>{formatCompetencia(competenciaAtual)} (aberta)</option>
              {/* Revisão (integração com o Ressarcimento Retroativo): o envio ordinário não abre mais
                  competências passadas para escolha livre — o novo módulo é a única porta de entrada
                  para elas (`/servidor/retroativo/novo`, via o bloco "Ressarcimento de meses anteriores" em
                  `servidor.pagamentos.index.tsx`). A única exceção é completar um envio retroativo
                  LEGADO já existente (ex.: "Anexar documento complementar" de um registro antigo),
                  quando a competência chega travada por link — nunca escolhida aqui. */}
              {travarCompetencia && competencia !== competenciaAtual && (
                <option value={competencia}>{formatCompetencia(competencia)} (retroativo — registro legado)</option>
              )}
            </select>
            {travarCompetencia ? (
              <p className="text-xs text-muted-foreground mt-1">
                Competência preenchida automaticamente — os comprovantes já enviados foram preservados.
              </p>
            ) : (
              <p className="text-xs text-muted-foreground mt-1">
                Para uma competência anterior, use o Ressarcimento de meses anteriores, no menu Pagamentos.
              </p>
            )}
            {/* Ciclo de destino efetivo — mostrado antes da confirmação do envio (não só no resumo
                final), conforme o 2º/3º dia útil (`cicloOrdinario`). Só se aplica ao caminho
                ordinário; o alerta de retroativo legado não é redirecionado. */}
            {competencia === competenciaAtual && (
              <p
                className={`text-xs mt-1 ${
                  direcionadoAoCicloSeguinte ? "text-status-pendente-fg font-medium" : "text-muted-foreground"
                }`}
              >
                {direcionadoAoCicloSeguinte
                  ? `${formatCompetencia(competenciaAtual)} já encerrou automaticamente (a partir do 3º dia útil) — este envio será registrado na competência seguinte: ${formatCompetencia(competenciaEfetiva)}.`
                  : `Este envio será registrado em ${formatCompetencia(competenciaEfetiva)} (competência vigente).`}
              </p>
            )}
          </div>

          {isRetroativo && (
            <div>
              <label className="block text-sm font-medium mb-1.5">
                Justificativa do atraso <span className="text-destructive">*</span>
              </label>
              <textarea
                value={justificativaAtraso}
                onChange={(e) => setJustificativaAtraso(e.target.value)}
                rows={3}
                placeholder="Explique o motivo do envio retroativo (mínimo 3 palavras)..."
                className={`w-full rounded-md border bg-background px-3 py-2 text-sm ${
                  justificativaAtraso.trim().length > 0 && !temPeloMenosNPalavras(justificativaAtraso)
                    ? "border-destructive/50"
                    : "border-input"
                }`}
              />
              {justificativaAtraso.trim().length > 0 && !temPeloMenosNPalavras(justificativaAtraso) ? (
                <p className="text-xs text-destructive mt-1">Escreva pelo menos 3 palavras.</p>
              ) : (
                <p className="text-xs text-muted-foreground mt-1">
                  Envios retroativos são aprovados pela GERDAB (Analista ou Gerência) antes de valer para fins de reembolso.
                </p>
              )}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium mb-1.5">Beneficiários</label>
            <BeneficiarioSelector
              beneficiarios={beneficiariosAtuais}
              competencia={competencia}
              comprovantesExistentes={comprovantesExistentes}
              selecionados={beneficiariosSelecionados}
              onChange={setBeneficiariosSelecionados}
            />
          </div>

          <StepNav
            onNext={() => setStep("upload")}
            nextLabel="Próximo"
            disabled={!podeAvancarSelecao}
            cancelTo="/servidor/pagamentos"
          />
        </div>
      )}

      {step === "upload" && (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Envie o(s) comprovante(s) para {beneficiariosEscolhidos.map((b) => b.nome).join(", ")}. Você pode
            anexar mais de um arquivo quando as informações estiverem em documentos complementares (ex: fatura
            técnica + comprovante de pagamento).
          </p>
          <ArquivosAnexadosUpload
            arquivos={arquivosSelecionados}
            tiposPermitidos={tiposPermitidos}
            beneficiarios={beneficiariosEscolhidos}
            modalidadePlano={modalidadeDoGrupo}
            onChange={setArquivosSelecionados}
          />
          <StepNav
            onPrev={() => setStep("selecao")}
            onNext={enviarParaLeitura}
            nextLabel="Enviar"
            disabled={!podeAvancarUpload}
          />
        </div>
      )}

      {step === "enviado" && (
        <div className="space-y-4 text-center py-6">
          <CheckCircle2 className="h-12 w-12 text-status-aprovado-fg mx-auto" />
          <div className="space-y-1">
            <h2 className="text-lg font-semibold">Comprovante enviado</h2>
            <p className="text-sm text-muted-foreground">
              Situação: <strong>Em análise</strong>. Estamos lendo o documento — você pode continuar usando o sistema.
            </p>
            <p className="text-sm text-muted-foreground">
              Quando a leitura terminar, você recebe um aviso no sino e por e-mail para conferir os dados e confirmar o
              envio. O comprovante só vai para a GERDAB depois da sua confirmação.
            </p>
          </div>
          <p className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" /> Simulação — a leitura leva cerca de{" "}
            {Math.round(DURACAO_LEITURA_IA_MS / 1000)} segundos neste protótipo
          </p>
          <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
            <Link
              to="/servidor/pagamentos"
              className="bg-primary text-primary-foreground rounded-md px-4 py-2.5 text-sm font-medium hover:bg-primary-light"
            >
              Voltar para Pagamentos
            </Link>
            <button
              onClick={() => setStep("resumo_competencia")}
              className="border border-border rounded-md px-4 py-2.5 text-sm font-medium hover:bg-muted"
            >
              Ver resumo da competência
            </button>
          </div>
        </div>
      )}

      {step === "resumo_competencia" && (
        <ConsolidadoCompetencia
          // `competenciaEfetiva`: o resumo precisa refletir o ciclo em que o envio foi
          // efetivamente gravado (`confirmarDocumento`), não necessariamente a competência aberta.
          competencia={competenciaEfetiva}
          onAnexarDependente={handleAnexarDependente}
          onConcluir={handleConcluir}
          onRefresh={() => setRefreshResumoKey((k) => k + 1)}
          refreshKey={refreshResumoKey}
        />
      )}
    </div>
  );
}
