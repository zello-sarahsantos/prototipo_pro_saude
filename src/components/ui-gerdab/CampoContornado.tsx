import type { ReactNode } from "react";

/**
 * Campo com rótulo na borda (outlined), como nas telas de referência. Recebe o controle como filho
 * (input, textarea, chips ou texto somente leitura) — o estilo do controle fica com quem usa.
 */
export function CampoContornado({ rotulo, children, className = "", htmlFor }: { rotulo: string; children: ReactNode; className?: string; htmlFor?: string }) {
  return (
    <fieldset className={`rounded-lg border border-input bg-card px-3 pb-2 pt-0.5 focus-within:border-primary ${className}`}>
      <legend className="px-1 text-xs text-muted-foreground">{htmlFor ? <label htmlFor={htmlFor}>{rotulo}</label> : rotulo}</legend>
      {children}
    </fieldset>
  );
}

/** Classe do controle dentro de `CampoContornado` (sem borda própria). */
export const controleContornado = "w-full bg-transparent py-1 text-sm outline-none placeholder:text-muted-foreground";
