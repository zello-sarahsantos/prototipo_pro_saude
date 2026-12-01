import { V } from "@/components/dashboard-gerdab/gd-ui";

const estilo = { fontSize: 11, fontWeight: 600, padding: "2px 8px", borderRadius: 999, whiteSpace: "nowrap" as const };

/**
 * Selo das propostas da Fase 2 ainda em avaliação pela GERDAB — mesmo visual do selo "Dados
 * demonstrativos" do Dashboard. `simulacao`/`demonstrativo` acrescentam o segundo selo quando o
 * conteúdo é simulado (ex.: leitura por IA) ou um número ilustrativo (ex.: percentual de confiança).
 */
export function SeloPropostaGerdab({ simulacao, demonstrativo }: { simulacao?: boolean; demonstrativo?: boolean }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span
        title="Proposta ainda em avaliação pela GERDAB — pode ser retirada se não for aprovada."
        style={{ ...estilo, color: V.amber, background: V.amberSoft }}
      >
        Proposta em avaliação – GERDAB
      </span>
      {simulacao && (
        <span title="Resultado simulado no protótipo (sem leitura real)." style={{ ...estilo, color: V.amber, background: V.amberSoft }}>
          Simulação
        </span>
      )}
      {demonstrativo && (
        <span title="Número ilustrativo, calculado no protótipo." style={{ ...estilo, color: V.amber, background: V.amberSoft }}>
          Dados demonstrativos
        </span>
      )}
    </span>
  );
}
