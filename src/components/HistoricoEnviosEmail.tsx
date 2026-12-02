import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { History, RotateCcw, X } from "lucide-react";
import { EnviarRelatorioEmail } from "@/components/EnviarRelatorioEmail";
import { TIPOS_RELATORIO_EMAIL, anexosExtrasDoEnvio, getEnviosEmail, specDoEnvio, type EnvioEmail, type TipoRelatorioEmail } from "@/lib/email-relatorios";

const rotuloSituacao: Record<EnvioEmail["situacao"], string> = { enviado: "Enviado", falhou: "Falhou", reenviado: "Reenviado" };
const corSituacao: Record<EnvioEmail["situacao"], string> = {
  enviado: "bg-status-aprovado-bg text-status-aprovado-fg",
  reenviado: "bg-status-aprovado-bg text-status-aprovado-fg",
  falhou: "bg-status-rejeitado-bg text-status-rejeitado-fg",
};

/**
 * Fase 3 — HU01 §4.5: "Histórico de envios" do relatório (não editável): data/hora, usuário, perfil,
 * destinatários, formato, versão ou filtros e situação. "Reenviar" reabre o painel com o MESMO conteúdo
 * enviado (spec congelada no envio), para os mesmos ou novos destinatários.
 */
export function HistoricoEnviosEmail({ tipo, titulo, onFechar }: { tipo: TipoRelatorioEmail; titulo?: string; onFechar: () => void }) {
  const [versao, setVersao] = useState(0);
  const [reenviando, setReenviando] = useState<EnvioEmail | null>(null);
  const envios = useMemo(
    () => getEnviosEmail().filter((e) => e.tipo === tipo && (!titulo || e.titulo === titulo || e.titulosAnexos?.includes(titulo))).reverse(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tipo, titulo, versao],
  );
  const specReenvio = reenviando ? specDoEnvio(reenviando) : undefined;

  const conteudo = (
    <div className="fixed inset-0 bg-foreground/30 flex items-end sm:items-center justify-center p-0 sm:p-4 z-[85]" role="dialog" aria-modal="true" aria-labelledby="titulo-historico-envios">
      <div className="bg-card text-foreground rounded-t-2xl sm:rounded-2xl shadow-elevated max-w-3xl w-full max-h-[90vh] overflow-y-auto">
        <header className="px-6 py-4 border-b border-border flex items-start justify-between gap-3 sticky top-0 bg-card">
          <div>
            <h2 id="titulo-historico-envios" className="font-semibold flex items-center gap-2">
              <History className="h-4 w-4" /> Histórico de envios
            </h2>
            <p className="text-xs text-muted-foreground">{titulo ?? TIPOS_RELATORIO_EMAIL[tipo].rotulo} · registro não editável · envio simulado</p>
          </div>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="p-1 hover:bg-muted rounded-md">
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="p-6">
          {envios.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6">Nenhum envio registrado para este relatório.</p>
          ) : (
            <ul className="space-y-3">
              {envios.map((e) => (
                <li key={e.id} className="rounded-lg border border-border p-3 text-sm space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{new Date(e.dataHora).toLocaleString("pt-BR")} — {e.usuario} ({e.perfil})</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${corSituacao[e.situacao]}`}>{rotuloSituacao[e.situacao]}</span>
                  </div>
                  {e.titulosAnexos && e.titulosAnexos.length > 1 && <p className="text-muted-foreground">Anexos: {e.titulosAnexos.join(" · ")}</p>}
                  <p className="text-muted-foreground">Para: {e.destinatarios.join(", ")}{e.copia.length ? ` · Cópia: ${e.copia.join(", ")}` : ""}</p>
                  <p className="text-muted-foreground">
                    Formato: {e.formato === "ambos" ? "PDF e Excel" : e.formato === "pdf" ? "PDF" : "Excel"} · {e.versao ? `Versão: ${e.versao.rotulo}` : `Filtros: ${e.filtros.length ? e.filtros.join(" · ") : "Todos"}`} · {e.quantidadeRegistros} registro(s)
                  </p>
                  {e.motivoFalha && <p className="text-destructive">{e.motivoFalha}</p>}
                  <div className="pt-1">
                    <button type="button" onClick={() => setReenviando(e)} disabled={!specDoEnvio(e)} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50">
                      <RotateCcw className="h-3.5 w-3.5" /> Reenviar
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      {reenviando && specReenvio && (
        <EnviarRelatorioEmail
          tipo={reenviando.tipo}
          spec={specReenvio}
          anexosExtras={anexosExtrasDoEnvio(reenviando) as never}
          versao={reenviando.versao}
          reenvioDe={reenviando.id}
          inicial={{ destinatarios: reenviando.destinatarios, copia: reenviando.copia, assunto: reenviando.assunto, mensagem: reenviando.mensagem, formato: reenviando.formato, modeloId: reenviando.modeloId }}
          onFechar={() => {
            setReenviando(null);
            setVersao((v) => v + 1);
          }}
        />
      )}
    </div>
  );
  return typeof document === "undefined" ? null : createPortal(conteudo, document.body);
}
