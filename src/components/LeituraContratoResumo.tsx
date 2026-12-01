import { AlertTriangle } from "lucide-react";
import { formatCurrency } from "@/lib/mock-data";
import { propostaAtiva } from "@/lib/propostas-gerdab";
import { TEXTO_ESTIMATIVA_CONTRATO, type LeituraContratoRequerimento } from "@/lib/leitura-contrato-ia";
import { SeloPropostaGerdab } from "@/components/SeloPropostaGerdab";

/**
 * Fase 2 — PROPOSTA EM AVALIAÇÃO (GERDAB): comparação valor informado × valor identificado pela IA no
 * contrato, na análise de requerimentos. Apoio à conferência: não interfere no checklist nem na aprovação.
 */
export function LeituraContratoResumo({ leituras }: { leituras?: LeituraContratoRequerimento[] }) {
  if (!propostaAtiva("leituraContratoIA") || !leituras || leituras.length === 0) return null;
  return (
    <section className="rounded-lg border border-border bg-muted/30 p-3 text-xs space-y-3" aria-label="Leitura do contrato (IA)">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">Leitura do contrato (IA)</p>
        <SeloPropostaGerdab simulacao />
      </div>
      {leituras.map((l, i) => {
        const diverge = l.valorIdentificado !== l.valorInformado;
        return (
          <div key={`${l.referencia}-${i}`} className="space-y-1 border-t border-border pt-2 first:border-t-0 first:pt-0">
            <p className="font-medium">
              {l.referencia} <span className="font-normal text-muted-foreground">— {l.nomeArquivo}</span>
            </p>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-0.5">
              <dt className="text-muted-foreground">Valor informado</dt>
              <dd className="text-right">{formatCurrency(l.valorInformado)}</dd>
              <dt className="text-muted-foreground">Valor identificado como coberto</dt>
              <dd className="text-right">{formatCurrency(l.valorIdentificado)}</dd>
            </dl>
            {l.itensDesconsiderados.length > 0 && (
              <p className="text-muted-foreground">
                Itens desconsiderados: {l.itensDesconsiderados.map((it) => `${it.descricao} (${formatCurrency(it.valor)})`).join(", ")}
              </p>
            )}
            {diverge && (
              <p className="flex items-start gap-1.5 text-warning font-medium">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" /> Valor identificado difere do informado.
              </p>
            )}
          </div>
        );
      })}
      <p className="text-muted-foreground">{TEXTO_ESTIMATIVA_CONTRATO} Não impede a aprovação.</p>
    </section>
  );
}
