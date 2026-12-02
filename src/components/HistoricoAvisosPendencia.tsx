import { useEffect, useState } from "react";
import { ChevronDown, Mail } from "lucide-react";
import { ROTULO_TIPO_AVISO, getAvisos, getEmailsCobranca, resumoDaPendencia, type AvisoPendencia, type EmailCobranca } from "@/lib/notificacoes-pendencias";
import { PreviewEmailCobranca } from "@/components/PreviewEmailCobranca";

/**
 * Fase 4 (HU02, 4.5) — linha discreta "Última notificação: dd/mm · N avisos" de uma pendência cobrável,
 * com "Histórico" que expande os avisos (data/hora, tipo, situação, simulação) e "Ver e-mail".
 * `versao` força a releitura depois de um envio.
 */
export function HistoricoAvisosPendencia({ pendenciaId, versao = 0 }: { pendenciaId: string; versao?: number }) {
  const [avisos, setAvisos] = useState<AvisoPendencia[]>([]);
  const [emails, setEmails] = useState<EmailCobranca[]>([]);
  const [aberto, setAberto] = useState(false);
  const [email, setEmail] = useState<EmailCobranca | null>(null);

  useEffect(() => {
    setAvisos(getAvisos().filter((a) => a.pendenciaId === pendenciaId).sort((a, b) => a.dataHora.localeCompare(b.dataHora)));
    setEmails(getEmailsCobranca());
  }, [pendenciaId, versao]);

  const resumo = resumoDaPendencia(pendenciaId, avisos);
  return (
    <div className="text-xs text-muted-foreground">
      <p className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <Mail className="h-3 w-3" />
        {resumo.ultima ? (
          <>
            Última notificação: {new Date(resumo.ultima.dataHora).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} · {resumo.enviados} aviso(s)
            {resumo.falhaNotificacao && <span className="text-destructive font-medium">· falha de notificação</span>}
            <button type="button" onClick={() => setAberto((v) => !v)} aria-expanded={aberto} className="inline-flex items-center gap-0.5 text-primary hover:underline">
              Histórico <ChevronDown className={`h-3 w-3 transition-transform ${aberto ? "rotate-180" : ""}`} />
            </button>
          </>
        ) : (
          "Nenhuma notificação"
        )}
      </p>
      {aberto && avisos.length > 0 && (
        <ul className="mt-1 ml-5 space-y-0.5">
          {[...avisos].reverse().map((a) => {
            const e = emails.find((x) => x.id === a.emailId);
            return (
              <li key={a.id} className="flex flex-wrap items-center gap-x-2">
                <span>{new Date(a.dataHora).toLocaleString("pt-BR")}</span>
                <span className="font-medium text-foreground/80">{ROTULO_TIPO_AVISO[a.tipo]}{a.retentativa && " (nova tentativa)"}</span>
                <span className={a.situacao === "falhou" ? "text-destructive" : "text-status-aprovado-fg"}>{a.situacao === "falhou" ? "Falhou" : "Enviado"}</span>
                {a.simulacao && <span className="rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 px-1.5 text-[10px] font-semibold">Simulação</span>}
                {e && (
                  <button type="button" onClick={() => setEmail(e)} className="text-primary hover:underline">
                    Ver e-mail
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {email && (
        <PreviewEmailCobranca
          destinatario={email.destinatario}
          remetente={email.remetente}
          assunto={email.assunto}
          corpo={email.corpo}
          itens={email.itens}
          dia={email.dia}
          simulacao={email.simulacao}
          situacao={email.situacao}
          motivoFalha={email.motivoFalha}
          onFechar={() => setEmail(null)}
        />
      )}
    </div>
  );
}
