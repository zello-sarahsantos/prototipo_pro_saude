/** Abas de largura total com sublinhado na ativa (referência: "Corpo de texto" / "Histórico"). */
export function AbasLargas<T extends string>({
  abas,
  ativa,
  onTrocar,
  desabilitadas = [],
  rotulo,
  className = "",
}: {
  abas: readonly { id: T; rotulo: string }[];
  ativa: T;
  onTrocar: (id: T) => void;
  desabilitadas?: readonly T[];
  rotulo?: string;
  className?: string;
}) {
  return (
    <div role="tablist" aria-label={rotulo} className={`flex border-b border-border bg-card ${className}`}>
      {abas.map((a) => {
        const desabilitada = desabilitadas.includes(a.id);
        return (
          <button
            key={a.id}
            type="button"
            role="tab"
            aria-selected={ativa === a.id}
            disabled={desabilitada}
            onClick={() => onTrocar(a.id)}
            className={`flex-1 py-3 text-sm font-medium border-b-2 transition ${
              ativa === a.id ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
            } disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:text-muted-foreground`}
          >
            {a.rotulo}
          </button>
        );
      })}
    </div>
  );
}
