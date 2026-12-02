import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, PenSquare } from "lucide-react";

/**
 * Cartão em sanfona da referência "Configurações › Emails": nome, chip "Editar" (lápis) ao lado e seta à
 * direita. Aberto/fechado controlado pelo pai (um aberto por vez). Com `onRenomear`, o "Editar" também
 * permite renomear na própria linha.
 */
export function CartaoSanfona({
  titulo,
  aberto,
  onAlternar,
  onEditar,
  onRenomear,
  renomeando: renomeandoInicial = false,
  extraTitulo,
  children,
}: {
  titulo: string;
  aberto: boolean;
  onAlternar: () => void;
  /** Ação do chip "Editar" (padrão: abre o cartão). */
  onEditar?: () => void;
  onRenomear?: (nome: string) => void;
  renomeando?: boolean;
  extraTitulo?: ReactNode;
  children: ReactNode;
}) {
  const [renomeando, setRenomeando] = useState(renomeandoInicial);
  const [nome, setNome] = useState(titulo);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => setNome(titulo), [titulo]);
  useEffect(() => {
    if (renomeando) ref.current?.select();
  }, [renomeando]);

  function confirmar() {
    setRenomeando(false);
    const n = nome.trim();
    if (n && n !== titulo) onRenomear?.(n);
    else setNome(titulo);
  }

  return (
    <section className="bg-card rounded-xl border border-border shadow-card overflow-hidden">
      <div className="flex items-center gap-3 px-5 py-4">
        {renomeando ? (
          <input
            ref={ref}
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            onBlur={confirmar}
            onKeyDown={(e) => {
              if (e.key === "Enter") confirmar();
              if (e.key === "Escape") {
                setNome(titulo);
                setRenomeando(false);
              }
            }}
            aria-label="Nome"
            className="rounded-md border border-primary bg-background px-2 py-1 text-sm font-medium outline-none"
          />
        ) : (
          <span className="text-sm font-medium">{titulo}</span>
        )}
        <button
          type="button"
          onClick={() => {
            if (onEditar) onEditar();
            else if (!aberto) onAlternar();
            if (onRenomear) setRenomeando(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-md bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/15"
        >
          <PenSquare className="h-3.5 w-3.5" /> Editar
        </button>
        {extraTitulo}
        <button type="button" onClick={onAlternar} aria-expanded={aberto} aria-label={aberto ? "Recolher" : "Expandir"} className="ml-auto text-primary p-1">
          <ChevronDown className={`h-5 w-5 transition-transform ${aberto ? "rotate-180" : ""}`} />
        </button>
      </div>
      {aberto && <div className="border-t border-border">{children}</div>}
    </section>
  );
}
