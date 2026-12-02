import type { ReactNode } from "react";

/** Comparação "Antes / Depois" do conteúdo de um modelo de e-mail (assunto e corpo completos). */
export function ComparacaoVersoes({ antes, depois }: { antes?: { assunto: string; corpo: string; versao: number }; depois?: { assunto: string; corpo: string; versao: number } }) {
  const Coluna = ({ rotulo, v }: { rotulo: string; v?: { assunto: string; corpo: string; versao: number } }): ReactNode => (
    <div className="rounded-lg border border-border bg-card p-3 space-y-1 min-w-0">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {rotulo}
        {v ? ` · v${v.versao}` : ""}
      </p>
      {v ? (
        <>
          <p className="text-xs">
            <span className="text-muted-foreground">Assunto:</span> {v.assunto}
          </p>
          <p className="text-xs whitespace-pre-line text-foreground/90">{v.corpo}</p>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">—</p>
      )}
    </div>
  );
  return (
    <div className="grid sm:grid-cols-2 gap-2 mt-1">
      <Coluna rotulo="Antes" v={antes} />
      <Coluna rotulo="Depois" v={depois} />
    </div>
  );
}
