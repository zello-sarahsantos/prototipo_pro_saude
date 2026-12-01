import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useId, useMemo, useState } from "react";
import {
  ChevronRight,
  FileUp,
  ShieldAlert,
  AlertTriangle,
  RefreshCw,
  Paperclip,
  Receipt,
  ArrowRight,
} from "lucide-react";
import { BotaoExpansao } from "@/components/ControleExpansao";
import { ComprovanteStatusBadge } from "@/components/ComprovanteStatusBadge";
import { ServidorComprovanteDetail } from "@/components/ServidorComprovanteDetail";
import {
  beneficiariosPagamento,
  competenciaAtual,
  formatCompetencia,
  formatCurrency,
  servidorAtual,
  type Comprovante,
} from "@/lib/mock-data";
import { getComprovantesUnificados } from "@/lib/prosaude-storage";
import { getCompetenciasPendentes, getBeneficiariosFaltantes } from "@/lib/competencias-pendentes";
import { getOrigemComprovacaoServidorLogado } from "@/lib/origem-comprovacao";
import { getExtratoServidor } from "@/lib/fechamento-pagamento";
import { ComprovacaoPelaAssociacaoAviso } from "@/components/ComprovacaoPelaAssociacaoAviso";
import { AvisoComplementacaoRetroativa, RessarcimentoRetroativoBloco } from "@/components/RessarcimentoRetroativoBloco";
import { garantirMassaDemonstracaoFase1 } from "@/lib/massa-demonstracao-fase1";

export const Route = createFileRoute("/servidor/pagamentos/")({
  component: PagamentosHome,
});

// Servidores vinculados a associação enviam comprovação coletiva (mesma regra de /servidor/requerimento/novo)

function PagamentosHome() {
  const associacao = getOrigemComprovacaoServidorLogado().associacao ?? null;
  const [refreshKey, setRefreshKey] = useState(0);
  const [detalhe, setDetalhe] = useState<{ comprovante: Comprovante; beneficiarioId?: string } | null>(null);
  // Histórico de Comprovações: começa RECOLHIDO; o controle só mostra/oculta a listagem (dados e detalhes por competência não mudam).
  const [historicoAberto, setHistoricoAberto] = useState(false);
  const historicoId = useId();

  // DEMONSTRAÇÃO DO PROTÓTIPO (Fase 1): semeia o envio "Aguardando sua conferência" — não é comportamento de produção.
  useEffect(() => {
    garantirMassaDemonstracaoFase1();
    setRefreshKey((k) => k + 1);
  }, []);
  const comprovantes = useMemo(() => getComprovantesUnificados(), [refreshKey]);
  // Fase 1 — leitura da IA em segundo plano: enquanto houver comprovante "em análise" pela IA,
  // relê a lista periodicamente para mostrar "Aguardando sua conferência" assim que a leitura
  // simulada terminar (sem backend, a transição é resolvida na leitura dos dados).
  const temLeituraEmAndamento = comprovantes.some((c) => c.status === "em_leitura_ia");
  useEffect(() => {
    if (!temLeituraEmAndamento) return;
    const timer = window.setInterval(() => setRefreshKey((k) => k + 1), 3000);
    return () => window.clearInterval(timer);
  }, [temLeituraEmAndamento]);
  const aguardandoConferencia = comprovantes.filter((c) => c.status === "aguardando_conferencia");
  const daCompetenciaAtual = comprovantes.filter((c) => c.competencia === competenciaAtual);
  const competenciasPendentes = useMemo(() => getCompetenciasPendentes(), [refreshKey]);
  const beneficiariosFaltantes = useMemo(() => getBeneficiariosFaltantes(competenciaAtual), [refreshKey]);

  // Grupo familiar sem comprovação coletiva (mesma regra usada em toda a tela acima) — usado
  // para casar cada comprovante com a competência a que ele pertence no Histórico de Comprovações.
  const grupo = beneficiariosPagamento.filter((b) => !b.associacao);
  const titular = beneficiariosPagamento.find((b) => b.parentesco === "Titular");


  // Histórico de Comprovações — evolução do antigo "Histórico de envios": em vez de listar
  // documentos soltos, resume por competência (reaproveita `getExtratoServidor`, a mesma fonte
  // já usada no Extrato administrativo — nenhum motor de cálculo/classificação novo). O nome e o
  // conceito foram corrigidos: é o histórico das comprovações apresentadas por competência, não
  // um "histórico de pagamentos" — o reembolso só acontece depois da comprovação ser aprovada.
  const historicoComprovacoes = useMemo(() => {
    if (!titular) return [];
    return [...getExtratoServidor(titular.id)].reverse().map((linha) => {
      const doCompetencia = comprovantes.filter(
        (c) => c.competencia === linha.competencia && c.beneficiarioIds.some((id) => grupo.some((b) => b.id === id)),
      );
      return {
        ...linha,
        documentos: doCompetencia.flatMap((c) => c.arquivos.map((a) => a.nome)),
        comprovanteMaisRecente: doCompetencia[doCompetencia.length - 1],
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [comprovantes, titular?.id]);

  function abrirDetalheDoBeneficiario(beneficiarioId: string) {
    const doBeneficiario = daCompetenciaAtual.filter((c) => c.beneficiarioIds.includes(beneficiarioId));
    const maisRecente = doBeneficiario[doBeneficiario.length - 1];
    if (maisRecente) setDetalhe({ comprovante: maisRecente, beneficiarioId });
  }

  function refresh() {
    setRefreshKey((k) => k + 1);
  }

  return (
    <div className="p-4 space-y-5">
      <section>
        <h2 className="text-lg font-semibold">Pagamentos</h2>
        <p className="text-sm text-muted-foreground">
          Envio de comprovantes do auxílio-saúde — competência {formatCompetencia(competenciaAtual)}.
        </p>
      </section>

      {associacao ? (
        <ComprovacaoPelaAssociacaoAviso associacao={associacao} />
      ) : (
        <Link
          to="/servidor/pagamentos/enviar"
          className="flex items-center gap-3 p-4 bg-primary text-primary-foreground rounded-xl shadow-card hover:bg-primary-light transition"
        >
          <div className="h-10 w-10 rounded-lg bg-white/15 flex items-center justify-center">
            <FileUp className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <p className="font-semibold text-sm">Enviar comprovante de pagamento</p>
            <p className="text-xs opacity-90">
              Competência vigente ({formatCompetencia(competenciaAtual)}) — boleto e comprovante de pagamento, recibo ou
              demonstrativo
            </p>
          </div>
        </Link>
      )}

      {/* Fase 1 — conferência pendente após a leitura da IA em segundo plano. */}
      {aguardandoConferencia.length > 0 && (
        <section className="rounded-xl border border-primary/30 bg-primary/5 p-4 space-y-2" role="status">
          <p className="text-sm font-medium">
            {aguardandoConferencia.length === 1
              ? "A leitura de 1 comprovante foi concluída."
              : `A leitura de ${aguardandoConferencia.length} comprovantes foi concluída.`}{" "}
            Confira os dados e confirme o envio.
          </p>
          <div className="flex flex-wrap gap-2">
            {aguardandoConferencia.map((c) => (
              <Link
                key={c.id}
                to="/servidor/pagamentos/conferir/$id"
                params={{ id: c.id }}
                className="text-xs font-medium bg-primary text-primary-foreground rounded-md px-3 py-1.5 hover:bg-primary-light"
              >
                Conferir {c.arquivos.map((a) => a.nome).join(", ")}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Contexto 2 — QUALQUER competência anterior: um único bloco "Ressarcimento retroativo" (períodos
          identificados pelo sistema + inclusão manual + acompanhamento). Contexto 1 (competência
          vigente) é o card "Enviar comprovante de pagamento" acima. */}
      {!associacao && <AvisoComplementacaoRetroativa key={refreshKey} cpfTitular={titular?.cpf} />}
      {!associacao && <RessarcimentoRetroativoBloco competenciasIdentificadas={competenciasPendentes} cpfTitular={titular?.cpf} onAtualizado={refresh} />}

      {beneficiariosFaltantes.length > 0 && (
        <section className="rounded-xl border border-warning/40 bg-warning/5 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-warning shrink-0" />
            <h3 className="font-semibold text-warning text-sm">
              Competência {formatCompetencia(competenciaAtual)} incompleta
            </h3>
          </div>
          <div className="space-y-2">
            {beneficiariosFaltantes.map(({ beneficiarioId, motivo }) => {
              const beneficiario = beneficiariosPagamento.find((b) => b.id === beneficiarioId);
              if (!beneficiario) return null;
              return (
                <div key={beneficiarioId} className="bg-card rounded-lg p-3 border border-border space-y-2">
                  <p className="text-sm font-medium">
                    {beneficiario.nome} {motivo === "sem_comprovante" ? "ainda não possui comprovante." : "possui documento ilegível."}
                  </p>
                  {motivo === "sem_comprovante" ? (
                    <Link
                      to="/servidor/pagamentos/enviar"
                      search={{ competencia: competenciaAtual, beneficiario: beneficiarioId }}
                      className="inline-flex text-xs font-medium bg-primary text-primary-foreground rounded-md px-3 py-2 hover:bg-primary-light items-center gap-1.5"
                    >
                      <Paperclip className="h-3.5 w-3.5" /> Anexar comprovante
                    </Link>
                  ) : (
                    <button
                      onClick={() => abrirDetalheDoBeneficiario(beneficiarioId)}
                      className="inline-flex text-xs font-medium border border-border rounded-md px-3 py-2 hover:bg-muted items-center gap-1.5"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Substituir documento
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section>
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground mb-2">
          Situação da competência {formatCompetencia(competenciaAtual)}
        </h3>
        <div className="space-y-2">
          {beneficiariosPagamento.map((b) => {
            // Vinculados a associação têm comprovação coletiva — nunca enviam individualmente
            // nesta competência, então não faz sentido mostrar "Sem comprovante" para eles.
            if (b.associacao) {
              return (
                <div
                  key={b.id}
                  className="w-full bg-card rounded-xl p-3 border border-border flex items-center gap-3"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{b.nome}</p>
                    <p className="text-xs text-muted-foreground">{b.parentesco} • Vinculado à {b.associacao}</p>
                  </div>
                  <span className="text-xs font-medium text-muted-foreground italic">Comprovação coletiva</span>
                </div>
              );
            }

            const doBeneficiario = daCompetenciaAtual.filter((c) => c.beneficiarioIds.includes(b.id));
            // Último envio da lista = mais recente (seed em ordem cronológica + envios da sessão ao final)
            const maisRecente = doBeneficiario[doBeneficiario.length - 1];
            return (
              <button
                key={b.id}
                onClick={() => maisRecente && setDetalhe({ comprovante: maisRecente, beneficiarioId: b.id })}
                disabled={!maisRecente}
                className="w-full text-left bg-card rounded-xl p-3 border border-border flex items-center gap-3 disabled:cursor-default hover:border-primary/40 disabled:hover:border-border transition"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{b.nome}</p>
                  <p className="text-xs text-muted-foreground">{b.parentesco}</p>
                </div>
                {!maisRecente ? (
                  <ComprovanteStatusBadge status="ilegivel" label="Sem comprovante" />
                ) : (
                  <>
                    <ComprovanteStatusBadge status={maisRecente.status} />
                    <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                  </>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <Link
        to="/servidor/comprovante-rendimentos"
        className="flex items-center gap-3 bg-card rounded-xl p-3 border border-border hover:border-primary/40 transition"
      >
        <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
          <Receipt className="h-4 w-4" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium">Comprovante de Rendimentos</p>
          <p className="text-xs text-muted-foreground">Consulte os valores de auxílio-saúde recebidos por ano.</p>
        </div>
        <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" />
      </Link>

      {historicoComprovacoes.length > 0 && (
        <section className="bg-card rounded-xl shadow-card border border-border overflow-hidden" aria-label="Histórico de Comprovações">
          {/* Mesmo padrão do Dashboard e dos Prazos: ao expandir, o topo do cartão fica em azul claro. */}
          <div
            onClick={() => setHistoricoAberto((v) => !v)}
            className={`p-4 space-y-3 cursor-pointer ${historicoAberto ? "bg-info/10 border-t-2 border-t-info/60 border-b border-b-info/30" : ""}`}>
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-lg font-semibold leading-snug">Histórico de Comprovações</h3>
            <BotaoExpansao aberto={historicoAberto} controla={historicoId} />
          </div>
          <p className="text-sm text-muted-foreground">
            Comprovações apresentadas por competência — o reembolso só ocorre após a análise e
            aprovação do comprovante.
          </p>
          </div>
          {historicoAberto && (
          <div id={historicoId} className="space-y-2 p-4">
            {historicoComprovacoes.map((linha) => (
              <button
                key={linha.competencia}
                onClick={() => linha.comprovanteMaisRecente && setDetalhe({ comprovante: linha.comprovanteMaisRecente })}
                disabled={!linha.comprovanteMaisRecente}
                className="w-full text-left bg-card rounded-xl p-3 border border-border flex flex-col gap-1.5 disabled:cursor-default hover:border-primary/40 disabled:hover:border-border transition"
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-sm font-medium">{formatCompetencia(linha.competencia)}</p>
                  <div className="flex items-center gap-2 ml-auto">
                    {linha.houvePagamento && (
                      <span className="text-xs font-medium shrink-0">{formatCurrency(linha.valor)}</span>
                    )}
                    {linha.statusComprovante ? (
                      <ComprovanteStatusBadge status={linha.statusComprovante} />
                    ) : (
                      <ComprovanteStatusBadge status="ilegivel" label="Sem comprovação" />
                    )}
                    {linha.comprovanteMaisRecente && (
                      <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                    )}
                  </div>
                </div>
                <p className="text-xs text-muted-foreground truncate">
                  {linha.documentos.length > 0 ? linha.documentos.join(", ") : "Sem comprovação apresentada"}
                  {/* "Retroativo" já aparece no rótulo do badge de status (statusComprovanteLabels)
                      para todo status da família retroativo_* — não repetir aqui evita
                      redundância visual (ver ocorrenciaRetroativo só como dado, não como chip). */}
                </p>
              </button>
            ))}
          </div>
          )}
        </section>
      )}


      {detalhe && (
        <ServidorComprovanteDetail
          comprovante={comprovantes.find((c) => c.id === detalhe.comprovante.id) ?? detalhe.comprovante}
          focusBeneficiarioId={detalhe.beneficiarioId}
          onClose={() => setDetalhe(null)}
          onChanged={refresh}
        />
      )}
    </div>
  );
}
