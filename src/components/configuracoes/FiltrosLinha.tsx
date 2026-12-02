import type { ReactNode } from "react";

/** Campo compacto de filtro (rótulo pequeno acima), para as abas de histórico de Configurações. */
export function CampoFiltro({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-muted-foreground">
      {rotulo}
      {children}
    </label>
  );
}

export const controleFiltro = "rounded-md border border-input bg-card px-2.5 py-1.5 text-sm text-foreground";

/** Data ISO dentro do período [de, ate] (datas "AAAA-MM-DD", inclusivas; vazias = sem limite). */
export function noPeriodo(iso: string, de: string, ate: string): boolean {
  const d = iso.slice(0, 10);
  const local = new Date(iso);
  const dia = Number.isNaN(local.getTime()) ? d : `${local.getFullYear()}-${String(local.getMonth() + 1).padStart(2, "0")}-${String(local.getDate()).padStart(2, "0")}`;
  return (!de || dia >= de) && (!ate || dia <= ate);
}
