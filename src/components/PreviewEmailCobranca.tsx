import { createPortal } from "react-dom";
import { Mail, X } from "lucide-react";
import { ROTULO_TIPO_AVISO, formatarDia, type DestinatarioCobranca, type ItemEmailCobranca } from "@/lib/notificacoes-pendencias";

/**
 * Fase 4 (HU02) — pré-visualização do e-mail consolidado de um destinatário: remetente fixo, assunto e
 * corpo do modelo "Cobrança de pendências" com a lista de pendências e o link de cada item (RF004).
 * Também abre um e-mail já registrado (histórico, simulação). Envio sempre simulado.
 */
export function PreviewEmailCobranca({
  destinatario,
  remetente,
  assunto,
  corpo,
  itens,
  dia,
  simulacao,
  situacao,
  motivoFalha,
  onFechar,
}: {
  destinatario: DestinatarioCobranca;
  remetente: string;
  assunto: string;
  corpo: string;
  itens: ItemEmailCobranca[];
  dia: string;
  simulacao?: boolean;
  situacao?: "enviado" | "falhou";
  motivoFalha?: string;
  onFechar: () => void;
}) {
  const origem = typeof window !== "undefined" ? window.location.origin : "";
  // Os caminhos do corpo viram links clicáveis na prévia (no e-mail real, a URL do sistema).
  const partes = corpo.split(new RegExp(`(${origem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/[^\\s]+)`));
  const conteudo = (
    <div className="fixed inset-0 bg-foreground/30 flex items-end sm:items-center justify-center p-0 sm:p-4 z-[90]" role="dialog" aria-modal="true" aria-labelledby="titulo-previa-cobranca">
      <div className="bg-card text-foreground rounded-t-2xl sm:rounded-2xl shadow-elevated max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <header className="px-6 py-4 border-b border-border flex items-start justify-between gap-3 sticky top-0 bg-card">
          <div>
            <h2 id="titulo-previa-cobranca" className="font-semibold flex items-center gap-2">
              <Mail className="h-4 w-4" /> {situacao ? "E-mail de cobrança" : "Pré-visualizar e-mail"}
              {simulacao && <span className="rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 px-2 py-0.5 text-[11px] font-semibold">Simulação</span>}
            </h2>
            <p className="text-xs text-muted-foreground">
              {formatarDia(dia)} · {itens.length} pendência(s) · envio simulado — nenhum e-mail sai do protótipo
            </p>
          </div>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="p-1 hover:bg-muted rounded-md">
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="p-6 space-y-3 text-sm">
          <dl className="grid grid-cols-[auto,1fr] gap-x-3 gap-y-1">
            <dt className="text-muted-foreground">De</dt>
            <dd className="font-mono text-xs self-center">{remetente}</dd>
            <dt className="text-muted-foreground">Para</dt>
            <dd>
              {destinatario.nome} {destinatario.email ? <span className="font-mono text-xs">&lt;{destinatario.email}&gt;</span> : <span className="text-destructive">— sem e-mail para notificação</span>}
            </dd>
            <dt className="text-muted-foreground">Assunto</dt>
            <dd className="font-medium">{assunto}</dd>
          </dl>
          {situacao && (
            <p className={situacao === "falhou" ? "text-destructive" : "text-status-aprovado-fg"}>
              Situação da entrega: {situacao === "falhou" ? `Falhou — ${motivoFalha ?? ""}` : "Enviado"}
            </p>
          )}
          <div className="rounded-lg border border-border bg-muted/20 p-4 whitespace-pre-line leading-relaxed">
            {partes.map((t, i) =>
              t.startsWith(origem) && origem ? (
                <a key={i} href={t} target="_blank" rel="noreferrer" className="text-primary underline break-all">
                  {t}
                </a>
              ) : (
                <span key={i}>{t}</span>
              ),
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Aviso por item: {itens.map((i) => ROTULO_TIPO_AVISO[i.tipoAviso]).join(" · ")}. Texto do modelo "Cobrança de pendências" (Configurações › E-mails).
          </p>
        </div>
      </div>
    </div>
  );
  return typeof document === "undefined" ? null : createPortal(conteudo, document.body);
}
