import type { ReactNode } from "react";
import { History } from "lucide-react";

export interface ItemHistorico {
  dataHora: string;
  usuario: string;
  descricao: string;
  /** Detalhe discreto ("Ver versão anterior"): perfil, valores anteriores, justificativa. */
  detalhe?: ReactNode;
  rotuloDetalhe?: string;
}

/**
 * Quadro "Histórico do email" da referência: fundo azul-claro, ícone de relógio, linha do tempo vertical
 * tracejada (mais recente primeiro), data em negrito, "Realizado por Nome" e a descrição abaixo.
 */
export function HistoricoLinhaTempo({ titulo = "Histórico do email", itens }: { titulo?: string; itens: ItemHistorico[] }) {
  const ordenados = [...itens].sort((a, b) => b.dataHora.localeCompare(a.dataHora));
  return (
    <div className="rounded-xl border border-primary/40 bg-primary/5 p-4">
      <p className="flex items-center gap-2 font-semibold text-primary mb-3">
        <History className="h-4 w-4" /> {titulo}
      </p>
      {ordenados.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum registro.</p>
      ) : (
        <ol className="space-y-4 border-l border-dashed border-muted-foreground/50 ml-1.5 pl-5">
          {ordenados.map((h, i) => (
            <li key={i} className="relative text-sm">
              <span className="absolute -left-[26px] top-1 h-3 w-3 rounded-full border border-muted-foreground bg-card" aria-hidden />
              <p className="flex flex-wrap items-baseline gap-x-3">
                <strong>{new Date(h.dataHora).toLocaleDateString("pt-BR")}</strong>
                <span className="text-xs text-muted-foreground">
                  Realizado por <strong className="text-foreground/80">{h.usuario}</strong>
                </span>
              </p>
              <p className="mt-0.5">{h.descricao}</p>
              {h.detalhe && (
                <details className="mt-1 text-xs text-muted-foreground">
                  <summary className="cursor-pointer w-fit hover:text-foreground">{h.rotuloDetalhe ?? "Ver versão anterior"}</summary>
                  <div className="mt-1 space-y-0.5">{h.detalhe}</div>
                </details>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
