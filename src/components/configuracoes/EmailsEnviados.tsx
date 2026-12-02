import { useEffect, useMemo, useState } from "react";
import { RotateCcw, X } from "lucide-react";
import { anexosExtrasDoEnvio, specDoEnvio } from "@/lib/email-relatorios";
import { ROTULO_SITUACAO_EMAIL, getEmailsEnviados, type EmailEnviado, type OrigemEmailEnviado, type SituacaoEmailEnviado } from "@/lib/historico-emails";
import { CamadaModal } from "@/components/ui-gerdab/CamadaModal";
import { EnviarRelatorioEmail } from "@/components/EnviarRelatorioEmail";
import { EnviarCobrancaEmail } from "@/components/EnviarCobrancaEmail";
import { CampoFiltro, controleFiltro, noPeriodo } from "./FiltrosLinha";

const corSituacao: Record<SituacaoEmailEnviado, string> = {
  enviado: "bg-status-aprovado-bg text-status-aprovado-fg",
  reenviado: "bg-status-aprovado-bg text-status-aprovado-fg",
  falhou: "bg-status-rejeitado-bg text-status-rejeitado-fg",
};

const SeloSimulacao = () => (
  <span className="rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 px-2 py-0.5 text-[11px] font-semibold">Simulação</span>
);

/**
 * Configurações › "E-mails enviados" (HU01): histórico geral de todos os e-mails registrados — relatórios
 * (inclusive o Comprovante de Rendimentos do servidor) e cobranças (manual, lote, simulação). Leitura
 * unificada dos registros existentes, sem cópia. Detalhe com o e-mail como foi enviado e "Reenviar".
 */
export function EmailsEnviados() {
  const [versao, setVersao] = useState(0);
  const [emails, setEmails] = useState<EmailEnviado[]>([]);
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [origem, setOrigem] = useState<"" | OrigemEmailEnviado>("");
  const [tipo, setTipo] = useState("");
  const [usuario, setUsuario] = useState("");
  const [situacao, setSituacao] = useState<"" | SituacaoEmailEnviado>("");
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState<EmailEnviado | null>(null);
  const [reenviando, setReenviando] = useState<EmailEnviado | null>(null);
  useEffect(() => setEmails(getEmailsEnviados()), [versao]);

  const tipos = useMemo(() => [...new Set(emails.map((e) => e.tipo))].sort(), [emails]);
  const usuarios = useMemo(() => [...new Set(emails.map((e) => (e.simulacao ? "Simulação" : e.usuario)))].sort(), [emails]);
  const termo = busca.trim().toLowerCase();
  const filtrados = emails.filter(
    (e) =>
      noPeriodo(e.dataHora, de, ate) &&
      (!origem || e.origem === origem) &&
      (!tipo || e.tipo === tipo) &&
      (!usuario || (e.simulacao ? "Simulação" : e.usuario) === usuario) &&
      (!situacao || e.situacao === situacao) &&
      (!termo || `${e.destinatarios.join(" ")} ${e.copia.join(" ")} ${e.assunto}`.toLowerCase().includes(termo)),
  );

  const specReenvio = reenviando?.registro.origem === "relatorio" ? specDoEnvio(reenviando.registro.envio) : undefined;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <CampoFiltro rotulo="De">
          <input type="date" value={de} onChange={(e) => setDe(e.target.value)} className={controleFiltro} />
        </CampoFiltro>
        <CampoFiltro rotulo="Até">
          <input type="date" value={ate} onChange={(e) => setAte(e.target.value)} className={controleFiltro} />
        </CampoFiltro>
        <CampoFiltro rotulo="Origem">
          <select value={origem} onChange={(e) => setOrigem(e.target.value as typeof origem)} className={controleFiltro}>
            <option value="">Todas</option>
            <option value="relatorio">Relatório</option>
            <option value="cobranca">Cobrança</option>
          </select>
        </CampoFiltro>
        <CampoFiltro rotulo="Tipo">
          <select value={tipo} onChange={(e) => setTipo(e.target.value)} className={`${controleFiltro} max-w-[14rem]`}>
            <option value="">Todos</option>
            {tipos.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </CampoFiltro>
        <CampoFiltro rotulo="Usuário">
          <select value={usuario} onChange={(e) => setUsuario(e.target.value)} className={controleFiltro}>
            <option value="">Todos</option>
            {usuarios.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </CampoFiltro>
        <CampoFiltro rotulo="Situação">
          <select value={situacao} onChange={(e) => setSituacao(e.target.value as typeof situacao)} className={controleFiltro}>
            <option value="">Todas</option>
            {(Object.keys(ROTULO_SITUACAO_EMAIL) as SituacaoEmailEnviado[]).map((s) => (
              <option key={s} value={s}>
                {ROTULO_SITUACAO_EMAIL[s]}
              </option>
            ))}
          </select>
        </CampoFiltro>
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar destinatário ou assunto" aria-label="Buscar" className="ml-auto w-full sm:w-72 rounded-lg border border-input bg-card px-3 py-2 text-sm" />
      </div>

      <div className="bg-card rounded-xl border border-border shadow-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs text-muted-foreground">
            <tr>
              <th className="text-left px-4 py-2">Data/hora</th>
              <th className="text-left px-4 py-2">Origem</th>
              <th className="text-left px-4 py-2">Tipo</th>
              <th className="text-left px-4 py-2">Destinatários</th>
              <th className="text-left px-4 py-2">Assunto</th>
              <th className="text-left px-4 py-2">Usuário</th>
              <th className="text-left px-4 py-2">Situação</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map((e) => (
              <tr key={`${e.origem}-${e.id}`} onClick={() => setAberto(e)} className="border-t border-border cursor-pointer hover:bg-muted/30 align-top">
                <td className="px-4 py-2 whitespace-nowrap">{new Date(e.dataHora).toLocaleString("pt-BR")}</td>
                <td className="px-4 py-2">{e.origem === "relatorio" ? "Relatório" : "Cobrança"}</td>
                <td className="px-4 py-2">{e.tipo}</td>
                <td className="px-4 py-2 text-xs break-all">{e.destinatarios.join(", ") || "—"}</td>
                <td className="px-4 py-2 max-w-[18rem] truncate">{e.assunto}</td>
                <td className="px-4 py-2 whitespace-nowrap">{e.simulacao ? <SeloSimulacao /> : `${e.usuario} (${e.perfil})`}</td>
                <td className="px-4 py-2">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${corSituacao[e.situacao]}`}>{ROTULO_SITUACAO_EMAIL[e.situacao]}</span>
                </td>
              </tr>
            ))}
            {filtrados.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-muted-foreground">
                  Nenhum e-mail.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {aberto && (
        <CamadaModal titulo="E-mail enviado" onFechar={() => setAberto(null)} alinharBaseNoCelular>
          <div className="bg-card text-foreground rounded-t-2xl sm:rounded-2xl shadow-elevated max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <header className="px-6 py-4 border-b border-border flex items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold flex items-center gap-2">
                  {aberto.tipo} {aberto.simulacao && <SeloSimulacao />}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {new Date(aberto.dataHora).toLocaleString("pt-BR")} · {aberto.simulacao ? "Simulação" : `${aberto.usuario} (${aberto.perfil})`}
                </p>
              </div>
              <button type="button" onClick={() => setAberto(null)} aria-label="Fechar" className="p-1 hover:bg-muted rounded-md">
                <X className="h-4 w-4" />
              </button>
            </header>
            <div className="p-6 space-y-3 text-sm">
              <dl className="grid grid-cols-[auto,1fr] gap-x-3 gap-y-1">
                <dt className="text-muted-foreground">De</dt>
                <dd className="font-mono text-xs self-center">{aberto.remetente}</dd>
                <dt className="text-muted-foreground">Para</dt>
                <dd className="break-all">{aberto.destinatarios.join(", ") || "—"}</dd>
                {aberto.copia.length > 0 && (
                  <>
                    <dt className="text-muted-foreground">Cc</dt>
                    <dd className="break-all">{aberto.copia.join(", ")}</dd>
                  </>
                )}
                <dt className="text-muted-foreground">Assunto</dt>
                <dd className="font-medium">{aberto.assunto}</dd>
                {aberto.anexos.length > 0 && (
                  <>
                    <dt className="text-muted-foreground">Anexos</dt>
                    <dd>
                      {aberto.anexos.join(" · ")}
                      {aberto.formato && <span className="text-muted-foreground"> ({aberto.formato})</span>}
                    </dd>
                  </>
                )}
                {aberto.versao && (
                  <>
                    <dt className="text-muted-foreground">Versão</dt>
                    <dd>{aberto.versao}</dd>
                  </>
                )}
                <dt className="text-muted-foreground">Situação</dt>
                <dd className={aberto.situacao === "falhou" ? "text-destructive" : ""}>
                  {ROTULO_SITUACAO_EMAIL[aberto.situacao]}
                  {aberto.motivoFalha && ` — ${aberto.motivoFalha}`}
                </dd>
              </dl>
              <div className="rounded-lg border border-border bg-muted/20 p-4 whitespace-pre-line leading-relaxed">{aberto.corpo || "—"}</div>
              {!aberto.simulacao && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={aberto.registro.origem === "relatorio" && !specDoEnvio(aberto.registro.envio)}
                    onClick={() => setReenviando(aberto)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-primary px-4 py-2 text-sm font-medium text-primary hover:bg-primary/5 disabled:opacity-50"
                  >
                    <RotateCcw className="h-4 w-4" /> Reenviar
                  </button>
                </div>
              )}
            </div>
          </div>
          {reenviando?.registro.origem === "relatorio" && specReenvio && (
            <EnviarRelatorioEmail
              tipo={reenviando.registro.envio.tipo}
              spec={specReenvio}
              anexosExtras={anexosExtrasDoEnvio(reenviando.registro.envio) as never}
              versao={reenviando.registro.envio.versao}
              reenvioDe={reenviando.registro.envio.id}
              inicial={{
                destinatarios: reenviando.registro.envio.destinatarios,
                copia: reenviando.registro.envio.copia,
                assunto: reenviando.registro.envio.assunto,
                mensagem: reenviando.registro.envio.mensagem,
                formato: reenviando.registro.envio.formato,
                modeloId: reenviando.registro.envio.modeloId,
              }}
              onFechar={() => {
                setReenviando(null);
                setVersao((v) => v + 1);
              }}
            />
          )}
          {reenviando?.registro.origem === "cobranca" && (
            <EnviarCobrancaEmail
              pendencias={[]}
              reenvio={reenviando.registro.email}
              onEnviado={() => setVersao((v) => v + 1)}
              onFechar={() => {
                setReenviando(null);
                setVersao((v) => v + 1);
              }}
            />
          )}
        </CamadaModal>
      )}
    </div>
  );
}
