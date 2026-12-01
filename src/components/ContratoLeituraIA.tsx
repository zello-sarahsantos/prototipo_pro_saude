import { useEffect, useId, useMemo, useState } from "react";
import { AlertTriangle, FileCheck, Upload, X } from "lucide-react";
import { formatCurrency } from "@/lib/mock-data";
import { propostaAtiva } from "@/lib/propostas-gerdab";
import { simularLeituraContrato, TEXTO_ESTIMATIVA_CONTRATO, type LeituraContrato } from "@/lib/leitura-contrato-ia";
import { SeloPropostaGerdab } from "@/components/SeloPropostaGerdab";
import { UploadBox } from "@/routes/servidor.requerimento.novo-plano";

/** Valor digitado nos formulários de cadastro — aceita máscara (R$ 1.234,56) e texto livre (1234.56, 450). */
export function parseValorDigitado(valor: string | undefined): number {
  if (!valor) return 0;
  const limpo = valor.replace(/[^\d,.-]/g, "");
  if (!limpo) return 0;
  const normalizado = limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo;
  const n = Number(normalizado);
  return Number.isNaN(n) ? 0 : n;
}

/**
 * Fase 2 — PROPOSTA EM AVALIAÇÃO (GERDAB): campo de anexo do contrato do plano com leitura simulada
 * por IA. Mostra valor informado × valor identificado como coberto, itens desconsiderados e alerta
 * quando forem diferentes. Não preenche nada e não bloqueia nada. Com a proposta desligada
 * (`propostas-gerdab.ts`), volta a ser o `UploadBox` de antes.
 */
export function ContratoLeituraIA({
  valorInformado,
  rotuloValor = "Valor informado",
  onLeitura,
}: {
  /** Valor digitado pelo servidor no próprio formulário (texto, com ou sem máscara). */
  valorInformado: string | undefined;
  rotuloValor?: string;
  /** Repassa a leitura (ou `null` ao remover o arquivo) — usado para levar a comparação ao requerimento. */
  onLeitura?: (leitura: LeituraContrato | null) => void;
}) {
  const inputId = useId();
  const [arquivo, setArquivo] = useState<string | null>(null);
  const valor = parseValorDigitado(valorInformado);
  const leitura = useMemo(() => (arquivo && valor > 0 ? simularLeituraContrato(arquivo, valor) : null), [arquivo, valor]);

  useEffect(() => {
    onLeitura?.(leitura);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leitura?.nomeArquivo, leitura?.valorIdentificado, leitura?.valorTotalContrato]);

  if (!propostaAtiva("leituraContratoIA")) return <UploadBox />;

  return (
    <div className="space-y-2">
      {!arquivo ? (
        <label
          htmlFor={inputId}
          className="block w-full border-2 border-dashed border-border rounded-lg p-5 text-center hover:bg-muted/50 transition cursor-pointer"
        >
          <Upload className="h-6 w-6 text-muted-foreground mx-auto mb-1" />
          <p className="text-sm font-medium">Tocar para enviar</p>
          <p className="text-xs text-muted-foreground">PDF, JPG ou PNG (até 10 MB)</p>
          <input
            id={inputId}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) setArquivo(f.name);
            }}
          />
        </label>
      ) : (
        <div className="flex items-center gap-2 rounded-lg border border-border p-3 text-sm">
          <FileCheck className="h-4 w-4 text-status-aprovado-fg shrink-0" />
          <span className="flex-1 truncate">{arquivo}</span>
          <button type="button" onClick={() => setArquivo(null)} aria-label="Remover contrato" className="text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {arquivo && (
        <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs space-y-2" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">Leitura do contrato (IA)</p>
            <SeloPropostaGerdab simulacao />
          </div>
          {!leitura ? (
            <p className="text-muted-foreground">Informe o valor para comparar com a leitura do contrato.</p>
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
                <dt className="text-muted-foreground">{rotuloValor}</dt>
                <dd className="text-right font-medium">{formatCurrency(leitura.valorTotalContrato)}</dd>
                <dt className="text-muted-foreground">Valor identificado como coberto</dt>
                <dd className="text-right font-medium">{formatCurrency(leitura.valorIdentificado)}</dd>
              </dl>
              {leitura.itensDesconsiderados.length > 0 && (
                <div>
                  <p className="text-muted-foreground">Itens desconsiderados (não cobertos pelo auxílio):</p>
                  <ul className="list-disc pl-5">
                    {leitura.itensDesconsiderados.map((i) => (
                      <li key={i.situacao}>
                        {i.descricao} — {formatCurrency(i.valor)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {leitura.divergeDoInformado ? (
                <p className="flex items-start gap-1.5 text-warning font-medium" role="status">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" /> Valor identificado difere do informado. Confira o
                  valor digitado; isso não impede o envio.
                </p>
              ) : (
                <p className="text-muted-foreground">Valor identificado igual ao informado.</p>
              )}
              <p className="text-muted-foreground">{TEXTO_ESTIMATIVA_CONTRATO}</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
