import type { CampoExtraido } from "@/lib/mock-data";
import { calcularResumoConfianca, propostaAtiva } from "@/lib/propostas-gerdab";
import { SeloPropostaGerdab } from "@/components/SeloPropostaGerdab";

const rotuloCampo: Record<CampoExtraido["chave"], string> = {
  nome: "Nome",
  cpf: "CPF",
  operadora: "Operadora",
  competencia: "Competência",
  vencimento: "Vencimento",
  valor: "Valor",
  dataPagamento: "Data do Pagamento",
  pagador: "Pagador",
};

const rotuloMotivo = { media: "confiança média", nao_identificado: "não identificado", manual: "preenchido à mão" } as const;

/**
 * Fase 2 — PROPOSTA EM AVALIAÇÃO (GERDAB): grau de confiança da leitura do comprovante, no topo de cada
 * beneficiário na análise da GERDAB. Percentual DEMONSTRATIVO (pesos em `propostas-gerdab.ts`), contagem
 * por nível e campos a conferir primeiro. Apoio à conferência — não decide nada.
 */
export function ResumoConfiancaLeitura({ campos }: { campos: CampoExtraido[] }) {
  if (!propostaAtiva("confiancaLeituraGerdab") || campos.length === 0) return null;
  const r = calcularResumoConfianca(campos);
  const contagem = [
    r.alta > 0 && `${r.alta} alta`,
    r.media > 0 && `${r.media} média`,
    r.naoIdentificado > 0 && `${r.naoIdentificado} não identificado${r.naoIdentificado > 1 ? "s" : ""}`,
    r.manual > 0 && `${r.manual} preenchido${r.manual > 1 ? "s" : ""} à mão`,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <section className="rounded-lg border border-border bg-muted/30 p-3 text-xs space-y-1.5" aria-label="Confiança da leitura">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">Confiança da leitura: {r.percentual}%</p>
        <SeloPropostaGerdab demonstrativo />
      </div>
      <p className="text-muted-foreground">{contagem}</p>
      {r.conferirPrimeiro.length > 0 ? (
        <p>
          <span className="font-medium">Conferir primeiro:</span>{" "}
          {r.conferirPrimeiro.map((c) => `${rotuloCampo[c.chave]} (${rotuloMotivo[c.motivo]})`).join(", ")}.
        </p>
      ) : (
        <p className="text-muted-foreground">Todos os campos lidos com confiança alta.</p>
      )}
      <p className="text-muted-foreground">
        O percentual é apoio à conferência e não decide nada. A decisão é sempre do Analista ou da Gerência.
      </p>
    </section>
  );
}
