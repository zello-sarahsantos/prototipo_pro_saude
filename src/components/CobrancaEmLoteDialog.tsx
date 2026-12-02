import { useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, Eye, X } from "lucide-react";
import { analistaReferencia, gerenteReferencia } from "@/lib/mock-data";
import { useAdminRole } from "@/lib/use-admin-role";
import { diaLocal, notificarEmLote, previaDoDestinatario, type PendenciaNotificavel, type ResultadoProcessamento } from "@/lib/notificacoes-pendencias";
import { PreviewEmailCobranca } from "@/components/PreviewEmailCobranca";

/**
 * Fase 4 (HU02, 4.6) — confirmação da cobrança em lote (Documentação e Pendências): quantidade de
 * destinatários e de pendências, pré-visualização por destinatário, "Cancelar" e "Enviar". Um e-mail
 * consolidado por destinatário, registrado como "Lote" em cada pendência.
 */
export function CobrancaEmLoteDialog({ pendencias, onFechar, onEnviado }: { pendencias: PendenciaNotificavel[]; onFechar: () => void; onEnviado: () => void }) {
  const perfil = useAdminRole("gerencia");
  const [previa, setPrevia] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ResultadoProcessamento | null>(null);
  const destinatarios = [...new Map(pendencias.map((p) => [p.destinatario.id, p.destinatario])).values()];
  const hoje = diaLocal(new Date());
  const p = previa ? previaDoDestinatario(previa, hoje, pendencias) : null;

  function enviar() {
    setResultado(notificarEmLote(pendencias, { usuario: perfil === "gerencia" ? gerenteReferencia : analistaReferencia, perfil: perfil === "gerencia" ? "Gerência" : "Analista" }));
    onEnviado();
  }

  const conteudo = (
    <div className="fixed inset-0 bg-foreground/30 flex items-center justify-center p-4 z-[85]" role="dialog" aria-modal="true" aria-labelledby="titulo-lote">
      <div className="bg-card text-foreground rounded-2xl shadow-elevated max-w-md w-full">
        <header className="px-6 py-4 border-b border-border flex items-center justify-between">
          <h2 id="titulo-lote" className="font-semibold">Cobrar selecionados por e-mail</h2>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="p-1 hover:bg-muted rounded-md">
            <X className="h-4 w-4" />
          </button>
        </header>
        {resultado ? (
          <div className="p-6 space-y-3 text-center text-sm">
            <CheckCircle2 className="h-10 w-10 text-status-aprovado-fg mx-auto" />
            <p className="font-medium">
              {resultado.emails.length} e-mail(s) enviado(s)
              {resultado.emails.some((e) => e.situacao === "falhou") && ` · ${resultado.emails.filter((e) => e.situacao === "falhou").length} com falha`}
              {resultado.semEmail.length > 0 && ` · sem e-mail: ${resultado.semEmail.map((d) => d.nome).join(", ")}`}
            </p>
            <button type="button" onClick={onFechar} className="bg-primary text-primary-foreground rounded-lg px-6 py-2 text-sm font-medium">
              Concluir
            </button>
          </div>
        ) : (
          <div className="p-6 space-y-4 text-sm">
            <p>
              {destinatarios.length} destinatário(s) · {pendencias.length} pendência(s)
            </p>
            <ul className="divide-y divide-border rounded-lg border border-border">
              {destinatarios.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-2 px-3 py-2">
                  <span>
                    {d.nome}
                    {!d.email && <span className="block text-xs text-destructive">Sem e-mail para notificação</span>}
                  </span>
                  {d.email && (
                    <button type="button" onClick={() => setPrevia(d.id)} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                      <Eye className="h-3.5 w-3.5" /> Pré-visualizar
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={onFechar} className="rounded-lg border border-border py-2.5 font-medium text-primary hover:bg-muted">
                Cancelar
              </button>
              <button type="button" onClick={enviar} disabled={!destinatarios.some((d) => d.email)} className="rounded-lg bg-primary text-primary-foreground py-2.5 font-medium disabled:opacity-60">
                Enviar
              </button>
            </div>
          </div>
        )}
      </div>
      {p && <PreviewEmailCobranca destinatario={p.destinatario} remetente={p.remetente} assunto={p.assunto} corpo={p.corpo} itens={p.itens} dia={hoje} onFechar={() => setPrevia(null)} />}
    </div>
  );
  return typeof document === "undefined" ? null : createPortal(conteudo, document.body);
}
