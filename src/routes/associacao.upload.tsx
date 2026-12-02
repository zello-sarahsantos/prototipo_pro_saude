import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  Upload,
  FileSpreadsheet,
  Download,
  Info,
  CheckCircle2,
  AlertCircle,
  XCircle,
  ArrowRight,
  RotateCcw,
  Eye,
  X,
  Loader2,
} from "lucide-react";
import { Field, inputCls } from "@/components/Stepper";
import { formatCurrency, formatCompetencia } from "@/lib/mock-data";
import { PlanilhaStatusBadge } from "@/components/PlanilhaStatusBadge";
import {
  getRegistrosPlanilhaExemplo,
  getRegistrosValidosExemplo,
  getAssociacaoModelo,
  getColunasModelo,
  getNomeArquivoModelo,
  ROTULO_PLANO_POR_ASSOCIACAO,
  getPlanilhaAssociacao,
  getAnaliseFinanceiraVigente,
  listarPlanilhasPorAssociacao,
  enviarPlanilhaAssociacao,
  statusAtualPlanilha,
  statusPlanilhaLabels,
  versaoVigente,
  type RegistroPlanilhaAssociacao,
  type PlanilhaAssociacao,
  type VersaoPlanilhaAssociacao,
} from "@/lib/planilhas-associacao";

export const Route = createFileRoute("/associacao/upload")({
  component: UploadPlanilha,
});

// "não_cadastrado" foi condensado em "não_elegível": se o CPF do titular e/ou do
// beneficiário não bate com a base cadastral, ou se o vínculo não é previsto pelo
// Pró-Saúde, o resultado prático é o mesmo — a pessoa não é elegível ao ressarcimento. Um
// dependente com vínculo fora das regras nem estaria cadastrado, então tratar os dois casos
// como categorias separadas não agregava. Ver docs/MODULO_RELATORIOS.md.
type ValidationStatus = RegistroPlanilhaAssociacao["status"];

function UploadPlanilha() {
  const [step, setStep] = useState<"upload" | "conferencia" | "sucesso">("upload");
  const [competencia, setCompetencia] = useState("2026-05");
  const [associacao, setAssociacao] = useState("Assefaz");
  const [baixandoModelo, setBaixandoModelo] = useState(false);
  // Planilha (competência) aberta no modal "Histórico de versões" — deriva tudo do próprio
  // objeto já carregado (nunca uma entidade paralela de histórico).
  const [detalheAberto, setDetalheAberto] = useState<PlanilhaAssociacao | null>(null);

  // Estado real da competência selecionada para esta associação — nunca mockado: reflete o que
  // já foi persistido em `prosaude-storage.ts` (P6). Determina se um novo envio é permitido:
  // liberado quando não existe planilha ainda, ou quando a vigente está "Correção Solicitada"
  // (reenvio); bloqueado quando já está "Em Análise", "Aprovada" ou "Negada" — "Negar" é sempre
  // terminal, mesmo precedente já usado no fluxo de comprovante individual ("Recusar é sempre
  // terminal; apenas Solicitar Correção permite reenvio", docs/MODULO_PAGAMENTO.md §3.15).
  const planilhaExistente = getPlanilhaAssociacao(associacao, competencia);
  const statusExistente = planilhaExistente ? statusAtualPlanilha(planilhaExistente) : undefined;
  const ehReenvio = statusExistente === "correcao_solicitada";
  const podeEnviarNestaCompetencia = !planilhaExistente || ehReenvio;
  const justificativaCorrecao = ehReenvio ? versaoVigente(planilhaExistente!).decisao?.justificativa : undefined;

  // Mesmo conteúdo de exemplo já validado no protótipo (3 válidos, 1 atenção, 3 não elegíveis),
  // agora centralizado em `planilhas-associacao.ts` — a leitura real do arquivo `.xlsx`/`.csv`
  // continua não implementada nesta rodada (persistência do fluxo é real; parsing, não). Como
  // este conjunto fixo nunca chega sozinho a 100% válido (é usado justamente para demonstrar o
  // bloqueio da HU01), um reenvio pós-correção usa só o subconjunto já válido — representando a
  // planilha já corrigida pela associação — para que o fluxo de reenvio (P6) seja demonstrável de
  // ponta a ponta, sem inventar conteúdo novo (é o mesmo subconjunto já existente no protótipo).
  const dadosSimulados = ehReenvio ? getRegistrosValidosExemplo(associacao) : getRegistrosPlanilhaExemplo(associacao);

  const totalRegistros = dadosSimulados.length;
  const validos = dadosSimulados.filter(d => d.status === "válido").length;
  const atencao = dadosSimulados.filter(d => d.status === "atenção").length;
  const naoElegiveis = dadosSimulados.filter(d => d.status === "não_elegível").length;
  const registrosComPendencia = totalRegistros - validos;
  // Fase 1 (reunião 24/11/2026): registro "Com atenção" segue para a análise da GERDAB (o Analista ou
  // a Gerência decide); só "Não elegível" bloqueia o envio. Substitui a regra anterior (HU01 RN002:
  // envio só com 100% dos registros válidos).
  const podeEnviar = naoElegiveis === 0;
  const valorConsiderado = dadosSimulados.filter(d => d.status === "válido").reduce((acc, curr) => acc + curr.valor, 0);

  const historicoAssociacao = listarPlanilhasPorAssociacao(associacao);

  function handleEnviar() {
    const registrosValidos = dadosSimulados.filter((d) => d.status === "válido");
    enviarPlanilhaAssociacao(associacao, competencia, registrosValidos);
    setStep("sucesso");
  }

  // Abre o fluxo de upload já existente (formulário acima), pré-vinculado à mesma associação e
  // competência da linha do histórico — sem pedir para o usuário selecionar de novo. O banner de
  // "GERDAB solicitou correção" (já existente, linhas abaixo) é 100% derivado desse mesmo estado
  // (`ehReenvio`/`justificativaCorrecao`), então já aparece automaticamente com a justificativa
  // como contexto assim que a competência muda — nenhuma lógica nova precisa duplicar isso.
  function handleCorrigirEReenviar(p: PlanilhaAssociacao) {
    setAssociacao(p.associacao);
    setCompetencia(p.competencia);
    setDetalheAberto(null);
  }

  // Modelo em branco (docs/modelo_envio_mensal_associacoes.xlsx) — gerado em código a partir da
  // mesma fonte única de colunas usada pela reconstrução da GERDAB (`planilha-arquivo-versao.ts`),
  // eliminando a divergência entre "o que o modelo anuncia" e "o que a GERDAB baixa depois".
  // Fase 5: o modelo baixado é o da associação selecionada (que no protótipo simula a associação
  // autenticada) — ASSEFAZ → "Nome do Plano"; ASSETRAN → "Operadora do Plano".
  async function handleBaixarModelo() {
    setBaixandoModelo(true);
    try {
      const [{ buildModeloBlob }, { baixarBlob }] = await Promise.all([
        import("@/lib/planilha-modelo"),
        import("@/lib/relatorio-export"),
      ]);
      const blob = await buildModeloBlob(associacao, "ordinario");
      baixarBlob(blob, getNomeArquivoModelo(associacao, "ordinario"));
    } finally {
      setBaixandoModelo(false);
    }
  }

  if (step === "sucesso") {
    return (
      <div className="p-8 flex flex-col items-center justify-center min-h-[80vh] text-center space-y-6">
        <div className="h-20 w-20 bg-green-100 rounded-full flex items-center justify-center">
          <CheckCircle2 className="h-12 w-12 text-green-600" />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-bold text-slate-900">Solicitação enviada com sucesso!</h2>
          <div className="flex items-center justify-center gap-2">
            <span className="text-sm text-slate-500 uppercase font-semibold">Status:</span>
            <span className="px-3 py-1 rounded-full text-sm font-bold bg-[#fff7ed] text-[#d75c00] border border-[#ffedd5]">
              Em análise
            </span>
          </div>
        </div>
        <p className="max-w-md text-slate-600 leading-relaxed">
          A planilha foi enviada para conferência da GERDAB. Os registros sinalizados com atenção serão analisados pela equipe responsável, que decide se serão considerados.
        </p>
        <button
          onClick={() => setStep("upload")}
          className="bg-primary text-white px-6 py-2.5 rounded-lg font-medium hover:bg-primary-dark transition shadow-md"
        >
          Voltar ao Início
        </button>
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-8 space-y-8 max-w-6xl mx-auto">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Upload de Planilha Mensal</h1>
        <p className="text-slate-500 mt-1">
          Envie a planilha mensal de pagamentos conforme o modelo padronizado do Pró-Saúde.
          <br />
          <strong className="text-primary">Nota:</strong> A própria planilha enviada representa e substitui os comprovantes mensais individuais.
        </p>
      </header>

      {step === "upload" && (
        <div className="grid lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            {/* Estado real da competência selecionada — nunca mockado (P6). */}
            {statusExistente && (
              <div className="bg-card rounded-xl border border-border shadow-card p-4 flex items-start gap-3">
                <div className="flex-1 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">
                      {competencia.split("-").reverse().join("/")} • {associacao}
                    </span>
                    <PlanilhaStatusBadge status={statusExistente} />
                  </div>
                  {statusExistente === "em_analise" && (
                    <p className="text-xs text-muted-foreground">
                      Esta competência já foi enviada e está em análise pela GERDAB. Aguarde a decisão antes de um novo envio.
                    </p>
                  )}
                  {statusExistente === "aprovada" && (
                    <p className="text-xs text-muted-foreground">
                      A planilha desta competência foi aprovada pela GERDAB; a habilitação financeira de cada titular é decidida individualmente.
                    </p>
                  )}
                  {statusExistente === "negada" && (
                    <p className="text-xs text-muted-foreground">
                      Esta competência foi negada pela GERDAB
                      {versaoVigente(planilhaExistente!).decisao?.justificativa &&
                        ` — "${versaoVigente(planilhaExistente!).decisao?.justificativa}"`}.
                    </p>
                  )}
                  {ehReenvio && (
                    <div className="pendency-banner mt-1">
                      <Info className="h-4 w-4 shrink-0" />
                      <span>
                        <strong>GERDAB solicitou correção:</strong> {justificativaCorrecao}
                        <br />
                        Corrija o arquivo e reenvie abaixo — o novo envio volta para "Em Análise".
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-6 border-b border-slate-100">
                <h2 className="text-lg font-semibold flex items-center gap-2">
                  <Upload className="h-5 w-5 text-primary" /> Selecionar Arquivo
                </h2>
              </div>
              <div className="p-6 space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Competência" required>
                    <input className={inputCls} type="month" value={competencia} onChange={e => setCompetencia(e.target.value)} />
                  </Field>
                  {/* Regra de acesso a formalizar em produção (não implementada nesta rodada, registrada
                      aqui explicitamente): a associação deve ser determinada pelo usuário autenticado,
                      nunca escolhida livremente — ASSETRAN só acessa envio/histórico/decisões da
                      ASSETRAN, ASSEFAZ só os da ASSEFAZ, sem nenhuma associação enxergar a outra. Este
                      <select> é só um recurso de navegação/demonstração entre cenários do protótipo, não
                      representa o comportamento definitivo de produção — não remover nesta rodada, mas
                      nunca tratar como especificação de acesso real. */}
                  <Field label="Associação" required>
                    <select className={inputCls} value={associacao} onChange={e => setAssociacao(e.target.value)}>
                      <option>Assefaz</option>
                      <option>Assetran</option>
                    </select>
                  </Field>
                </div>

                <div className="border-2 border-dashed border-slate-200 rounded-xl p-12 text-center hover:bg-slate-50 transition cursor-pointer group">
                  <div className="h-12 w-12 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4 group-hover:scale-110 transition">
                    <FileSpreadsheet className="h-6 w-6 text-slate-500" />
                  </div>
                  <p className="text-sm font-medium text-slate-700">Arraste a planilha ou clique para selecionar</p>
                  <p className="text-xs text-slate-400 mt-1">Formatos aceitos: .xlsx ou .csv</p>
                </div>

                <div className="bg-amber-50 border border-amber-100 rounded-xl p-4 flex gap-3">
                  <Info className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="text-xs text-amber-800 leading-relaxed">
                    <p className="font-bold mb-1">Só envie quem já está cadastrado:</p>
                    <p>
                      A planilha é conferida linha a linha contra o cadastro do sistema, usando o CPF do
                      servidor titular e o CPF do beneficiário (a associação não tem acesso à matrícula do
                      DETRAN, então a matrícula não é mais usada como chave). Pessoas que não se enquadram
                      nas regras do Pró-Saúde (pais, mães, irmãos ou outros vínculos não previstos) ou que não
                      forem encontradas no cadastro aparecerão como pendência na conferência. O mesmo vale para titulares que não são vinculados a esta associação (sem associação responsável ou vinculados a outra): cada associação só envia os seus titulares. Registros não elegíveis bloqueiam o envio;
                      registros com atenção seguem para a GERDAB, que decide se serão considerados.
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setStep("conferencia")}
                  disabled={!podeEnviarNestaCompetencia}
                  className="w-full bg-primary text-white py-3 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-primary-dark transition shadow-lg shadow-primary/20 disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none"
                >
                  <Eye className="h-4 w-4" /> {ehReenvio ? "Pré-visualizar dados (reenvio)" : "Pré-visualizar dados"}
                </button>
                {!podeEnviarNestaCompetencia && (
                  <p className="text-xs text-slate-500 text-center -mt-3">
                    Selecione outra competência para enviar uma nova planilha.
                  </p>
                )}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-slate-900">Histórico de Envios</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-100">
                      <th className="text-left py-3 font-semibold text-slate-500">Competência</th>
                      <th className="text-left py-3 font-semibold text-slate-500">Versão atual</th>
                      <th className="text-left py-3 font-semibold text-slate-500">Data do envio</th>
                      <th className="text-left py-3 font-semibold text-slate-500">Status atual</th>
                      <th className="text-left py-3 font-semibold text-slate-500">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {historicoAssociacao.map((p) => {
                      const v = versaoVigente(p);
                      const status = statusAtualPlanilha(p);
                      const pendente = status === "correcao_solicitada";
                      return (
                        <tr key={p.id} className={pendente ? "bg-amber-50/60" : undefined}>
                          <td className="py-3 font-medium">{p.competencia.split("-").reverse().join("/")}</td>
                          <td className="py-3 text-slate-500">V{v.versao}</td>
                          <td className="py-3 text-slate-500">{new Date(v.enviadoEm).toLocaleDateString("pt-BR")}</td>
                          <td className="py-3">
                            <div className="space-y-1">
                              <PlanilhaStatusBadge status={status} />
                              {pendente && (
                                <p className="text-[10px] font-semibold text-amber-700 uppercase tracking-wide">
                                  Aguardando novo envio
                                </p>
                              )}
                            </div>
                          </td>
                          <td className="py-3">
                            <div className="flex items-center gap-2 flex-wrap">
                              <button
                                onClick={() => setDetalheAberto(p)}
                                className="text-xs border border-slate-200 rounded-md px-2.5 py-1.5 hover:bg-slate-50 inline-flex items-center gap-1.5"
                              >
                                <Eye className="h-3.5 w-3.5" /> {status === "negada" ? "Ver justificativa" : "Ver detalhes"}
                              </button>
                              {pendente && (
                                <button
                                  onClick={() => handleCorrigirEReenviar(p)}
                                  className="text-xs bg-primary text-white rounded-md px-2.5 py-1.5 hover:bg-primary-dark inline-flex items-center gap-1.5"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" /> Corrigir e reenviar
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {historicoAssociacao.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-400">
                          Nenhum envio registrado ainda para {associacao}.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <div className="bg-slate-900 rounded-2xl p-6 text-white space-y-4">
              <h3 className="font-bold flex items-center gap-2 text-primary-light">
                <Download className="h-5 w-5" /> Modelo de Planilha
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Modelo da {associacao.toUpperCase()} — mesma estrutura que a GERDAB usa para conferir e baixar
                cada versão do seu envio. Muda só a identificação do plano: <strong className="text-slate-300">{ROTULO_PLANO_POR_ASSOCIACAO[getAssociacaoModelo(associacao) ?? "Assetran"]}</strong>.
              </p>
              <button
                onClick={handleBaixarModelo}
                disabled={baixandoModelo}
                className="w-full bg-slate-800 hover:bg-slate-700 text-white py-2.5 rounded-lg text-sm font-medium transition flex items-center justify-center gap-2 border border-slate-700 disabled:opacity-60"
              >
                <Download className="h-4 w-4" /> {baixandoModelo ? "Gerando modelo…" : "Baixar Modelo (.xlsx)"}
              </button>

              <div className="pt-4 border-t border-slate-800">
                <p className="text-[10px] uppercase font-bold text-slate-500 tracking-wider mb-3">Campos esperados na planilha</p>
                <div className="grid grid-cols-1 gap-1.5 text-[10px] text-slate-300">
                  {getColunasModelo(associacao, "ordinario").map(col => (
                    <div key={col} className="flex items-center gap-2">
                      <div className="h-1 w-1 bg-primary rounded-full" />
                      {col}
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-800 flex gap-2 text-[11px] text-slate-400 leading-relaxed">
                <Info className="h-3.5 w-3.5 text-primary-light shrink-0 mt-0.5" />
                <p>
                  A Competência não é uma coluna do arquivo — ela é selecionada obrigatoriamente ao lado, e
                  identifica o envio junto com a Associação. A conferência automática dos campos por{" "}
                  <strong className="text-slate-300">OCR</strong> continua não implementada nesta rodada —
                  a estrutura acima é o que já esperamos de cada envio.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {step === "conferencia" && (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
          {/* Visão macro — é a visão primária da conferência. */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <CardResumo label="Total de Registros" value={totalRegistros} icon={FileSpreadsheet} color="slate" />
            <CardResumo label="Válidos" value={validos} icon={CheckCircle2} color="green" />
            <CardResumo label="Com Atenção" value={atencao} icon={AlertCircle} color="amber" />
            <CardResumo label="Não Elegíveis" value={naoElegiveis} icon={XCircle} color="red" />
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between flex-wrap gap-3">
              <div>
                <h2 className="text-lg font-semibold flex items-center gap-2">
                  <RotateCcw className="h-5 w-5 text-primary" /> Conferência da Planilha
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  {podeEnviar ? (
                    registrosComPendencia === 0 ? (
                      <span className="text-green-700 font-medium">Todos os {totalRegistros} registros estão válidos.</span>
                    ) : (
                      <>
                        <span className="font-semibold text-slate-900">{validos} de {totalRegistros}</span> registros válidos e{" "}
                        <span className="font-semibold text-amber-700">{atencao} com atenção</span>, que seguem para análise da GERDAB.
                      </>
                    )
                  ) : (
                    <>
                      <span className="font-semibold text-slate-900">{validos} de {totalRegistros}</span> registros válidos.{" "}
                      Corrija ou remova <span className="font-semibold text-red-600">{naoElegiveis} linha{naoElegiveis > 1 ? "s" : ""} {naoElegiveis > 1 ? "não elegíveis" : "não elegível"}</span> antes de enviar.
                    </>
                  )}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500 uppercase font-bold tracking-wider">Valor Considerado (Pró-Saúde)</p>
                <p className="text-xl font-bold text-primary">{formatCurrency(valorConsiderado)}</p>
              </div>
            </div>

            {/* Detalhamento linha a linha — só os registros com pendência, para facilitar a correção
                sem precisar rolar os que já estão válidos. */}
            {registrosComPendencia > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 text-left">
                      <th className="px-6 py-3 font-semibold uppercase tracking-wider text-[10px]">Servidor (Titular)</th>
                      <th className="px-6 py-3 font-semibold uppercase tracking-wider text-[10px]">Beneficiário</th>
                      <th className="px-6 py-3 font-semibold uppercase tracking-wider text-[10px]">Vínculo</th>
                      <th className="px-6 py-3 font-semibold uppercase tracking-wider text-[10px]">Valor Mensal Individual (R$)</th>
                      <th className="px-6 py-3 font-semibold uppercase tracking-wider text-[10px]">Situação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dadosSimulados.filter((item) => item.status !== "válido").map((item, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50 transition">
                        <td className="px-6 py-4">
                          <p className="font-medium text-slate-900">{item.servidor}</p>
                          <p className="text-xs text-slate-500">CPF: {item.cpfTitular}</p>
                        </td>
                        <td className="px-6 py-4">
                          <p className="font-medium text-slate-900">{item.beneficiario}</p>
                          <p className="text-xs text-slate-500">{item.cpf || "CPF ausente"}</p>
                        </td>
                        <td className="px-6 py-4 text-slate-600">{item.vinculo}</td>
                        <td className="px-6 py-4 font-medium text-slate-900">{formatCurrency(item.valor)}</td>
                        <td className="px-6 py-4">
                          <BadgeStatus status={item.status} motivo={item.motivo} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="px-6 py-10 text-center text-sm text-slate-500">
                <CheckCircle2 className="h-8 w-8 text-green-600 mx-auto mb-2" />
                Nenhuma pendência. Todos os registros já estão válidos.
              </div>
            )}

            <div className="p-6 bg-slate-50 border-t border-slate-100 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
              <button
                onClick={() => setStep("upload")}
                className="text-slate-600 font-medium flex items-center gap-2 hover:text-slate-900"
              >
                <RotateCcw className="h-4 w-4" /> Voltar e substituir planilha
              </button>
              <div className="text-right">
                <button
                  onClick={handleEnviar}
                  disabled={!podeEnviar}
                  className="bg-primary text-white px-8 py-3 rounded-lg font-bold flex items-center gap-2 hover:bg-primary-dark shadow-lg shadow-primary/20 transition disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none disabled:hover:bg-primary ml-auto"
                >
                  Enviar para análise da GERDAB <ArrowRight className="h-4 w-4" />
                </button>
                {!podeEnviar && (
                  <p className="text-xs text-slate-500 mt-2 max-w-xs">
                    O envio só é liberado quando não houver registro não elegível. Corrija ou remova as {naoElegiveis} linha{naoElegiveis > 1 ? "s" : ""} {naoElegiveis > 1 ? "não elegíveis" : "não elegível"} e reenvie a planilha. Registros com atenção podem seguir: a GERDAB decide.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {detalheAberto && (
        <HistoricoVersoesModal
          planilha={detalheAberto}
          onFechar={() => setDetalheAberto(null)}
          onCorrigirEReenviar={() => handleCorrigirEReenviar(detalheAberto)}
        />
      )}
    </div>
  );
}

function CardResumo({ label, value, icon: Icon, color }: { label: string, value: string | number, icon: any, color: "slate" | "green" | "amber" | "red" }) {
  const colors = {
    slate: "bg-slate-50 text-slate-600 border-slate-200",
    green: "bg-green-50 text-green-700 border-green-100",
    amber: "bg-amber-50 text-amber-700 border-amber-100",
    red: "bg-red-50 text-red-700 border-red-100",
  };

  return (
    <div className={`p-4 rounded-2xl border ${colors[color]} space-y-2 bg-white`}>
      <div className="flex justify-between items-start">
        <span className="text-[10px] uppercase font-bold tracking-wider opacity-70">{label}</span>
        <Icon className="h-4 w-4 opacity-50" />
      </div>
      <p className="text-2xl font-bold leading-none">{value}</p>
    </div>
  );
}

function BadgeStatus({ status, motivo }: { status: ValidationStatus, motivo?: string }) {
  const config = {
    válido: { label: "Válido", cls: "bg-green-100 text-green-700" },
    atenção: { label: "Atenção", cls: "bg-amber-100 text-amber-700" },
    não_elegível: { label: "Não Elegível", cls: "bg-red-100 text-red-700" },
  };

  return (
    <div className="space-y-1">
      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${config[status].cls}`}>
        {config[status].label}
      </span>
      {motivo && <p className="text-[10px] text-slate-500 italic max-w-[150px]">{motivo}</p>}
    </div>
  );
}

/**
 * Histórico simples de versões de uma competência, visto pela própria Associação — derivado
 * inteiramente de `PlanilhaAssociacao.versoes` (nunca uma entidade paralela de histórico).
 * Mesmo padrão visual do modal de análise da GERDAB (`AnalisePlanilhaModal.tsx`) e do fluxo de
 * substituição/reenvio de comprovante do Portal do Servidor (`ServidorComprovanteDetail.tsx`):
 * justificativa em caixa `bg-muted/50`, ação "Corrigir e reenviar" só quando há correção
 * pendente, download por versão reaproveitando `buildArquivoVersaoBlob` (mesma função que a
 * GERDAB usa — nunca uma segunda lógica de geração de arquivo).
 */
function HistoricoVersoesModal({
  planilha,
  onFechar,
  onCorrigirEReenviar,
}: {
  planilha: PlanilhaAssociacao;
  onFechar: () => void;
  onCorrigirEReenviar: () => void;
}) {
  const [baixandoVersao, setBaixandoVersao] = useState<number | null>(null);
  const status = statusAtualPlanilha(planilha);
  const pendente = status === "correcao_solicitada";
  // Fase 7 (revisão): conferência financeira por linha — visível à associação como transparência,
  // sem expor a seleção linha a linha (isso fica só na tela ampla da GERDAB).
  const planilhaAtual = getPlanilhaAssociacao(planilha.associacao, planilha.competencia) ?? planilha;
  const versaoAtual = versaoVigente(planilhaAtual);
  const analise = status === "aprovada" ? getAnaliseFinanceiraVigente(planilhaAtual) : undefined;
  const totalValidos = versaoAtual.registros.filter((r) => r.status === "válido").length;
  const naoConsideradas = analise ? totalValidos - analise.indicesConsiderados.length : 0;

  async function baixarVersao(v: VersaoPlanilhaAssociacao) {
    setBaixandoVersao(v.versao);
    try {
      const [{ buildArquivoVersaoBlob }, { baixarBlob }] = await Promise.all([
        import("@/lib/planilha-arquivo-versao"),
        import("@/lib/relatorio-export"),
      ]);
      const blob = await buildArquivoVersaoBlob(planilha, v);
      baixarBlob(blob, `pro-saude_planilha_${planilha.associacao}_${planilha.competencia}_v${v.versao}.xlsx`);
    } finally {
      setBaixandoVersao(null);
    }
  }

  return (
    <div className="camada-modal-fundo fixed inset-0 flex items-center justify-center p-4 z-50">
      <div className="bg-card rounded-2xl shadow-elevated max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <header className="px-6 py-4 border-b border-border flex justify-between items-center sticky top-0 bg-card">
          <div>
            <h2 className="font-semibold">
              {planilha.associacao} — {formatCompetencia(planilha.competencia)}
            </h2>
            <p className="text-xs text-muted-foreground">Histórico de versões desta competência</p>
          </div>
          <button onClick={onFechar} className="p-1 hover:bg-muted rounded-md">
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="p-6 space-y-5">
          <div className="flex items-center gap-3">
            <PlanilhaStatusBadge status={status} />
            <span className="text-xs text-muted-foreground">
              Versão {versaoVigente(planilha).versao} de {planilha.versoes.length}
            </span>
          </div>

          {pendente && (
            <div className="pendency-banner">
              <Info className="h-4 w-4 shrink-0" />
              <span>
                Existe uma ação pendente nesta competência — a GERDAB solicitou correção na versão
                vigente. Corrija a planilha e reenvie para que ela volte a "Em Análise".
              </span>
            </div>
          )}

          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              Versões enviadas
            </p>
            <ul className="space-y-2">
              {planilha.versoes.map((v) => (
                <li key={v.versao} className="bg-muted/40 rounded-lg px-3 py-2.5 text-xs space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">
                        Versão {v.versao} — enviada em {new Date(v.enviadoEm).toLocaleString("pt-BR")}
                      </p>
                      <p className="text-muted-foreground">{v.registros.length} registro(s)</p>
                    </div>
                    <button
                      onClick={() => baixarVersao(v)}
                      disabled={baixandoVersao !== null}
                      title={`Baixar planilha enviada (versão ${v.versao})`}
                      className="shrink-0 text-muted-foreground hover:text-primary disabled:opacity-50"
                    >
                      {baixandoVersao === v.versao ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                  {v.decisao ? (
                    <div className="bg-background/60 rounded-md p-2 space-y-1">
                      <p>
                        <strong>{statusPlanilhaLabels[v.decisao.status]}</strong> em{" "}
                        {new Date(v.decisao.decididoEm).toLocaleString("pt-BR")} por {v.decisao.decididoPor}
                      </p>
                      {v.decisao.justificativa && (
                        <p>
                          <strong>Justificativa da GERDAB:</strong> "{v.decisao.justificativa}"
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-muted-foreground italic">Aguardando decisão da GERDAB.</p>
                  )}
                </li>
              ))}
            </ul>
          </div>

          {status === "aprovada" && (
            <div className="space-y-2" data-testid="conferencia-financeira-associacao">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Conferência financeira pela GERDAB</p>
              {analise ? (
                <p className="text-xs">
                  {analise.indicesConsiderados.length} de {totalValidos} linha(s) consideradas para o Fechamento, confirmado por {analise.responsavel} em{" "}
                  {new Date(analise.concluidaEm).toLocaleString("pt-BR")}. {naoConsideradas > 0 && `${naoConsideradas} linha(s) não foram consideradas.`}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">Conferência ainda não concluída.</p>
              )}
            </div>
          )}
        </div>

        <div className="p-6 border-t border-border flex justify-end gap-2 sticky bottom-0 bg-card">
          {pendente && (
            <button
              onClick={onCorrigirEReenviar}
              className="text-sm bg-primary text-primary-foreground rounded-md px-4 py-2 hover:bg-primary-light flex items-center gap-1.5 font-medium"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Corrigir e reenviar
            </button>
          )}
          <button onClick={onFechar} className="text-sm border border-border rounded-md px-4 py-2 hover:bg-muted">
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
