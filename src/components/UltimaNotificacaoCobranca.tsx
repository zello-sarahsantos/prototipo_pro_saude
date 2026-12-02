import { useEffect, useState } from "react";
import { Mail } from "lucide-react";
import { resumoNotificacoesPorTrecho, type ResumoNotificacao } from "@/lib/notificacoes-pendencias";

/**
 * Fase 4 (HU02, 4.5 e RF006) — indicador discreto nas filas da GERDAB (Comprovantes, Ressarcimentos):
 * data da última cobrança por e-mail e quantidade de avisos enviados das pendências do item.
 * Não aparece quando o item nunca foi cobrado.
 */
export function UltimaNotificacaoCobranca({ trecho }: { trecho: string }) {
  const [r, setR] = useState<ResumoNotificacao | null>(null);
  useEffect(() => setR(resumoNotificacoesPorTrecho(trecho)), [trecho]);
  if (!r?.ultima) return null;
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground" title="Cobrança por e-mail (HU02)">
      <Mail className="h-3 w-3" /> Última notificação: {new Date(r.ultima.dataHora).toLocaleDateString("pt-BR")} · {r.enviados} aviso(s)
      {r.ultima.simulacao && " · simulação"}
    </span>
  );
}
