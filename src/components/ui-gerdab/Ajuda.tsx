import { HelpCircle } from "lucide-react";

/** Ícone de ajuda com tooltip — para explicações indispensáveis, sem texto corrido na tela. */
export function Ajuda({ texto }: { texto: string }) {
  return (
    <span className="relative inline-flex group align-middle">
      <button type="button" aria-label={texto} className="text-muted-foreground hover:text-primary">
        <HelpCircle className="h-4 w-4" />
      </button>
      <span role="tooltip" className="pointer-events-none absolute left-1/2 top-full z-20 mt-1 w-64 -translate-x-1/2 rounded-md bg-foreground px-3 py-2 text-xs text-background opacity-0 shadow-elevated transition group-hover:opacity-100 group-focus-within:opacity-100">
        {texto}
      </span>
    </span>
  );
}
