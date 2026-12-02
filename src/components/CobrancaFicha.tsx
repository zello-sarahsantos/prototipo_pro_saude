import { createContext, useState } from "react";
import { AlertTriangle, Send } from "lucide-react";
import { alertaDoDestinatario, getAvisos, type PendenciaNotificavel } from "@/lib/notificacoes-pendencias";
import { EnviarCobrancaEmail } from "@/components/EnviarCobrancaEmail";

/** Liga cada linha de pendência da ficha ao id da pendência de cobrança (e à versão, para reler o histórico). */
export const CobrancaFichaContext = createContext<{ idDe: (beneficiarioId: string, documento: string) => string | undefined; versao: number }>({
  idDe: () => undefined,
  versao: 0,
});

/**
 * Fase 4 (HU02) — ação da ficha: "Enviar cobrança por e-mail" (um botão por destinatário: o servidor e,
 * quando houver, a associação responsável), com aviso discreto de "sem e-mail" ou "falha de notificação".
 * Abre o painel "Email" com o modelo "Cobrança de pendências".
 */
export function CobrancaFicha({ pendencias, onEnviado }: { pendencias: PendenciaNotificavel[]; onEnviado: () => void }) {
  const [enviando, setEnviando] = useState<PendenciaNotificavel[] | null>(null);
  if (pendencias.length === 0) return null;
  const grupos = [...pendencias.reduce((m, p) => m.set(p.destinatario.id, [...(m.get(p.destinatario.id) ?? []), p]), new Map<string, PendenciaNotificavel[]>()).values()];
  const avisos = getAvisos();
  return (
    <div className="flex flex-wrap items-center justify-end gap-3">
      {grupos.map((g) => {
        const d = g[0].destinatario;
        const alerta = alertaDoDestinatario(g, avisos);
        return (
          <div key={d.id} className="flex items-center gap-2">
            {alerta && (
              <span title={alerta === "sem_email" ? `${d.nome}: sem e-mail para notificação` : `${d.nome}: falha de notificação`} className="inline-flex items-center gap-1 text-xs text-destructive">
                <AlertTriangle className="h-3.5 w-3.5" /> {alerta === "sem_email" ? "Sem e-mail" : "Falha de notificação"}
              </span>
            )}
            <button
              type="button"
              disabled={!d.email}
              onClick={() => setEnviando(g)}
              className="inline-flex items-center gap-1.5 rounded-md border border-primary px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary/5 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" /> Enviar cobrança por e-mail{d.tipo === "associacao" ? ` à ${d.nome}` : ""}
            </button>
          </div>
        );
      })}
      {enviando && (
        <EnviarCobrancaEmail
          pendencias={enviando}
          onEnviado={onEnviado}
          onFechar={() => {
            setEnviando(null);
            onEnviado();
          }}
        />
      )}
    </div>
  );
}
