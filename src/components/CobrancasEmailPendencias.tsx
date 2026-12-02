import { Fragment, useEffect, useMemo, useState } from "react";
import { CalendarClock, ChevronDown, ChevronUp, Eye, FastForward, History, MailWarning, Play, Send, Undo2 } from "lucide-react";
import { analistaReferencia, gerenteReferencia } from "@/lib/mock-data";
import { useAdminRole } from "@/lib/use-admin-role";
import {
  ROTULO_SITUACAO_PRAZO,
  ROTULO_TIPO_AVISO,
  ROTULO_TIPO_PENDENCIA,
  TIPOS_PENDENCIA_NOTIFICAVEL,
  desfazerSimulacoes,
  diaLocal,
  formatarDia,
  getAvisos,
  getEmailsCobranca,
  getPendenciasNotificaveis,
  haSimulacoes,
  notificarEmLote,
  previaDoDestinatario,
  processarDia,
  resumoDaPendencia,
  situacaoDoPrazo,
  somarDias,
  type EmailCobranca,
  type PendenciaNotificavel,
  type ResultadoProcessamento,
  type SituacaoPrazo,
  type TipoPendenciaNotificavel,
} from "@/lib/notificacoes-pendencias";
import { PreviewEmailCobranca } from "@/components/PreviewEmailCobranca";

const tomPrazo: Record<SituacaoPrazo, string> = {
  a_vencer: "bg-status-analise-bg text-status-analise-fg",
  vence_hoje: "bg-status-pendente-bg text-status-pendente-fg",
  vencida: "bg-status-rejeitado-bg text-status-rejeitado-fg",
  sem_prazo: "bg-muted text-muted-foreground",
};

const SeloSimulacao = () => (
  <span className="inline-block rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 px-2 py-0.5 text-[11px] font-semibold">Simulação</span>
);

type Previa = { tipo: "email"; email: EmailCobranca } | { tipo: "destinatario"; destinatarioId: string };

/**
 * Fase 4 — HU02: "Cobranças por e-mail" na visão de Documentação e Pendências (Analista e Gerência).
 * Lista as pendências comprobatórias abertas (fonte única — `notificacoes-pendencias.ts`) com última
 * notificação e quantidade de avisos (4.5), filtros (inclusive "Sem e-mail para notificação" e "Falha de
 * notificação" — RF009), histórico por pendência, pré-visualização e "Notificar selecionados" (4.6).
 * "Simular processamento do dia" é só da Gerência, com o selo "Simulação" (demonstração da régua).
 */
export function CobrancasEmailPendencias() {
  const perfil = useAdminRole("gerencia");
  const ehGerencia = perfil === "gerencia";
  const usuario = ehGerencia ? gerenteReferencia : analistaReferencia;
  const rotuloPerfil = ehGerencia ? "Gerência" : "Analista";
  const hoje = diaLocal(new Date());

  const [versao, setVersao] = useState(0);
  const [filtroTipo, setFiltroTipo] = useState<"todos" | TipoPendenciaNotificavel>("todos");
  const [filtroDest, setFiltroDest] = useState<"todos" | "servidor" | "associacao">("todos");
  const [filtroMarca, setFiltroMarca] = useState<"todos" | "sem_email" | "falha">("todos");
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [historicoAberto, setHistoricoAberto] = useState<string | null>(null);
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [confirmandoLote, setConfirmandoLote] = useState(false);
  const [resultadoLote, setResultadoLote] = useState<ResultadoProcessamento | null>(null);
  const [diaSimulado, setDiaSimulado] = useState(hoje);
  const [resultadoSim, setResultadoSim] = useState<ResultadoProcessamento | null>(null);
  const [avisoSim, setAvisoSim] = useState("");

  const recarregar = () => setVersao((v) => v + 1);
  // Lê o localStorage só depois de montar (evita divergência na hidratação).
  const [montado, setMontado] = useState(false);
  useEffect(() => setMontado(true), []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pendencias = useMemo(() => (montado ? getPendenciasNotificaveis(hoje) : []), [versao, hoje, montado]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const avisos = useMemo(() => (montado ? getAvisos() : []), [versao, montado]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const emails = useMemo(() => (montado ? getEmailsCobranca() : []), [versao, montado]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const simulacoesGravadas = useMemo(() => montado && haSimulacoes(), [versao, montado]);

  const linhas = useMemo(
    () => pendencias.map((p) => ({ p, resumo: resumoDaPendencia(p.id, avisos), situacao: situacaoDoPrazo(p.prazo, hoje) })),
    [pendencias, avisos, hoje],
  );
  const filtradas = linhas.filter(
    (l) =>
      (filtroTipo === "todos" || l.p.tipo === filtroTipo) &&
      (filtroDest === "todos" || l.p.destinatario.tipo === filtroDest) &&
      (filtroMarca === "todos" || (filtroMarca === "sem_email" ? !l.p.destinatario.email : l.resumo.falhaNotificacao)),
  );
  const totalSemEmail = linhas.filter((l) => !l.p.destinatario.email).length;
  const totalFalha = linhas.filter((l) => l.resumo.falhaNotificacao).length;

  const selecionadas = pendencias.filter((p) => selecionados.has(p.id));
  const destinatariosLote = [...new Map(selecionadas.map((p) => [p.destinatario.id, p.destinatario])).values()];
  const todasVisiveisMarcadas = filtradas.length > 0 && filtradas.every((l) => selecionados.has(l.p.id));

  function alternar(id: string) {
    setSelecionados((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
    setResultadoLote(null);
  }
  function alternarTodas() {
    setSelecionados((s) => {
      const n = new Set(s);
      for (const l of filtradas) {
        if (todasVisiveisMarcadas) n.delete(l.p.id);
        else n.add(l.p.id);
      }
      return n;
    });
    setResultadoLote(null);
  }

  function confirmarLote() {
    const r = notificarEmLote(selecionadas, { usuario, perfil: rotuloPerfil });
    setResultadoLote(r);
    setConfirmandoLote(false);
    setSelecionados(new Set());
    recarregar();
  }

  function simular(dia: string) {
    setDiaSimulado(dia);
    setAvisoSim("");
    setResultadoSim(processarDia(dia, { simulacao: true, usuario, perfil: rotuloPerfil }));
    recarregar();
  }

  const previaAtual = (() => {
    if (!previa) return null;
    if (previa.tipo === "email") {
      const e = previa.email;
      return <PreviewEmailCobranca destinatario={e.destinatario} remetente={e.remetente} assunto={e.assunto} corpo={e.corpo} itens={e.itens} dia={e.dia} simulacao={e.simulacao} situacao={e.situacao} motivoFalha={e.motivoFalha} onFechar={() => setPrevia(null)} />;
    }
    // No lote, a prévia mostra só as pendências selecionadas do destinatário.
    const base = confirmandoLote ? selecionadas : pendencias;
    const p = previaDoDestinatario(previa.destinatarioId, hoje, base);
    if (!p) return null;
    return <PreviewEmailCobranca destinatario={p.destinatario} remetente={p.remetente} assunto={p.assunto} corpo={p.corpo} itens={p.itens} dia={hoje} onFechar={() => setPrevia(null)} />;
  })();

  const chip = (ativo: boolean) => `px-3 py-1.5 rounded-full text-xs font-medium ${ativo ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`;
  const btn = "inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50";

  return (
    <section className="space-y-4" aria-labelledby="titulo-cobrancas-email">
      <header>
        <h2 id="titulo-cobrancas-email" className="text-lg font-semibold">Cobranças por e-mail</h2>
        <p className="text-sm text-muted-foreground">
          Pendências comprobatórias abertas que geram cobrança ao servidor ou à associação (HU02). O e-mail só comunica: não cria nem altera pendências, prazos ou
          consequências. Envio simulado — nenhum e-mail sai do protótipo.
        </p>
      </header>

      {ehGerencia && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/30 p-4 space-y-3" aria-label="Simular processamento do dia">
          <div className="flex flex-wrap items-center gap-2">
            <CalendarClock className="h-4 w-4" />
            <h3 className="font-semibold text-sm">Simular processamento do dia</h3>
            <SeloSimulacao />
            <span className="text-xs text-muted-foreground">Somente Gerência · demonstração da régua de lembretes e do e-mail consolidado sem esperar dias reais.</span>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs text-muted-foreground space-y-1">
              Data do processamento
              <input type="date" value={diaSimulado} onChange={(e) => setDiaSimulado(e.target.value)} className="block rounded-md border border-input bg-background text-foreground px-3 py-2 text-sm" />
            </label>
            <button type="button" onClick={() => diaSimulado && simular(diaSimulado)} disabled={!diaSimulado} className="inline-flex items-center gap-1.5 rounded-md bg-primary text-primary-foreground px-3 py-2 text-sm font-medium disabled:opacity-50">
              <Play className="h-3.5 w-3.5" /> Processar
            </button>
            <button type="button" onClick={() => diaSimulado && simular(somarDias(diaSimulado, 1))} disabled={!diaSimulado} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted disabled:opacity-50">
              <FastForward className="h-3.5 w-3.5" /> Avançar um dia
            </button>
            <button
              type="button"
              disabled={!simulacoesGravadas}
              onClick={() => {
                const n = desfazerSimulacoes();
                setResultadoSim(null);
                setAvisoSim(`${n} e-mail(s) simulado(s) e os avisos correspondentes foram removidos do histórico.`);
                recarregar();
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted disabled:opacity-50 ml-auto"
            >
              <Undo2 className="h-3.5 w-3.5" /> Desfazer simulações
            </button>
          </div>
          <p className="text-xs text-muted-foreground">
            A simulação usa as pendências abertas hoje com a data escolhida, grava os e-mails e os avisos marcados como "Simulação" e não altera a data de referência do
            Fechamento. Processar o mesmo dia de novo não gera um segundo e-mail para o mesmo destinatário.
          </p>
          {avisoSim && <p className="text-xs text-status-aprovado-fg" role="status">{avisoSim}</p>}
          {resultadoSim && (
            <div className="rounded-lg border border-border bg-card p-3 text-sm space-y-2" role="status">
              <p className="font-medium">
                Processamento simulado de {formatarDia(resultadoSim.dia)}: {resultadoSim.emails.length} e-mail(s) consolidado(s) · {resultadoSim.pendenciasAvaliadas} pendência(s) avaliada(s)
              </p>
              {resultadoSim.emails.length === 0 && resultadoSim.semEmail.length === 0 && resultadoSim.jaProcessados.length === 0 && (
                <p className="text-muted-foreground">Nenhuma pendência com aviso previsto na régua para este dia.</p>
              )}
              <ul className="space-y-1.5">
                {resultadoSim.emails.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{e.destinatario.nome}</span>
                    <span className="text-muted-foreground">
                      {e.itens.length} pendência(s): {e.itens.map((i) => `${ROTULO_TIPO_PENDENCIA[i.tipoPendencia]} (${ROTULO_TIPO_AVISO[i.tipoAviso].toLowerCase()})`).join("; ")}
                    </span>
                    {e.situacao === "falhou" && <span className="text-destructive text-xs">Falha na entrega — nova tentativa no próximo ciclo</span>}
                    <button type="button" onClick={() => setPrevia({ tipo: "email", email: e })} className={btn}>
                      <Eye className="h-3.5 w-3.5" /> Ver e-mail
                    </button>
                  </li>
                ))}
                {resultadoSim.semEmail.map((d) => (
                  <li key={d.id} className="text-destructive">{d.nome}: sem e-mail para notificação — nenhum e-mail gerado.</li>
                ))}
                {resultadoSim.jaProcessados.map((d) => (
                  <li key={d.id} className="text-muted-foreground">{d.nome}: e-mail deste dia já gerado (um por dia).</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <select value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value as typeof filtroTipo)} aria-label="Filtrar por tipo de pendência" className="rounded-md border border-input bg-background px-3 py-1.5 text-xs">
          <option value="todos">Todos os tipos</option>
          {TIPOS_PENDENCIA_NOTIFICAVEL.map((t) => (
            <option key={t} value={t}>{ROTULO_TIPO_PENDENCIA[t]}</option>
          ))}
        </select>
        <select value={filtroDest} onChange={(e) => setFiltroDest(e.target.value as typeof filtroDest)} aria-label="Filtrar por destinatário" className="rounded-md border border-input bg-background px-3 py-1.5 text-xs">
          <option value="todos">Servidor e associação</option>
          <option value="servidor">Servidor</option>
          <option value="associacao">Associação</option>
        </select>
        <button type="button" onClick={() => setFiltroMarca("todos")} className={chip(filtroMarca === "todos")}>Todas ({linhas.length})</button>
        <button type="button" onClick={() => setFiltroMarca("sem_email")} className={chip(filtroMarca === "sem_email")}>Sem e-mail para notificação ({totalSemEmail})</button>
        <button type="button" onClick={() => setFiltroMarca("falha")} className={chip(filtroMarca === "falha")}>Falha de notificação ({totalFalha})</button>
        <button type="button" onClick={() => { setConfirmandoLote(true); setResultadoLote(null); }} disabled={selecionadas.length === 0} className="ml-auto inline-flex items-center gap-2 bg-primary text-primary-foreground rounded-md px-4 py-2 text-sm font-medium disabled:opacity-50">
          <Send className="h-4 w-4" /> Notificar selecionados ({selecionadas.length})
        </button>
      </div>

      {confirmandoLote && (
        <div className="rounded-xl border border-primary/40 bg-primary/5 p-4 text-sm space-y-2" role="region" aria-label="Confirmar cobrança em lote">
          <p className="font-medium">
            Cobrança em lote: {destinatariosLote.length} destinatário(s) · {selecionadas.length} pendência(s). Cada destinatário recebe um único e-mail consolidado, registrado
            como "lote" no histórico de cada pendência.
          </p>
          <ul className="space-y-1">
            {destinatariosLote.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-2">
                <span>
                  {d.nome} — {selecionadas.filter((p) => p.destinatario.id === d.id).length} pendência(s)
                </span>
                {d.email ? (
                  <button type="button" onClick={() => setPrevia({ tipo: "destinatario", destinatarioId: d.id })} className={btn}>
                    <Eye className="h-3.5 w-3.5" /> Pré-visualizar e-mail
                  </button>
                ) : (
                  <span className="text-destructive text-xs">Sem e-mail para notificação — não será enviado</span>
                )}
              </li>
            ))}
          </ul>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={confirmarLote} className="bg-primary text-primary-foreground rounded-md px-3 py-1.5 text-xs font-medium">Confirmar e notificar</button>
            <button type="button" onClick={() => setConfirmandoLote(false)} className="border border-border rounded-md px-3 py-1.5 text-xs font-medium">Cancelar</button>
          </div>
        </div>
      )}
      {resultadoLote && (
        <p className="text-sm text-status-aprovado-fg" role="status">
          Lote registrado: {resultadoLote.emails.length} e-mail(s) consolidado(s)
          {resultadoLote.emails.some((e) => e.situacao === "falhou") && ` (${resultadoLote.emails.filter((e) => e.situacao === "falhou").length} com falha de entrega)`}
          {resultadoLote.semEmail.length > 0 && ` · ${resultadoLote.semEmail.map((d) => d.nome).join(", ")} sem e-mail para notificação`}.
        </p>
      )}

      <div className="bg-card rounded-xl border border-border shadow-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 w-8">
                <input type="checkbox" checked={todasVisiveisMarcadas} onChange={alternarTodas} aria-label="Selecionar todas as pendências filtradas" />
              </th>
              <th className="text-left px-3 py-2">Pendência</th>
              <th className="text-left px-3 py-2">Beneficiário</th>
              <th className="text-left px-3 py-2">Destinatário</th>
              <th className="text-left px-3 py-2">Prazo</th>
              <th className="text-left px-3 py-2">Última notificação</th>
              <th className="text-center px-3 py-2">Avisos</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {filtradas.map(({ p, resumo, situacao }) => (
              <Fragment key={p.id}>
                <tr className="border-t border-border align-top">
                  <td className="px-3 py-2">
                    <input type="checkbox" checked={selecionados.has(p.id)} onChange={() => alternar(p.id)} aria-label={`Selecionar ${ROTULO_TIPO_PENDENCIA[p.tipo]} — ${p.beneficiario}`} />
                  </td>
                  <td className="px-3 py-2">
                    <p className="font-medium">{ROTULO_TIPO_PENDENCIA[p.tipo]}</p>
                    <p className="text-xs text-muted-foreground">{p.acao}</p>
                  </td>
                  <td className="px-3 py-2">{p.beneficiario}</td>
                  <td className="px-3 py-2">
                    <p>{p.destinatario.nome}</p>
                    {p.destinatario.email ? (
                      <p className="text-xs text-muted-foreground font-mono">{p.destinatario.email}</p>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-destructive">
                        <MailWarning className="h-3 w-3" /> Sem e-mail para notificação
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <p>{p.prazo ? formatarDia(p.prazo) : "—"}</p>
                    <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${tomPrazo[situacao]}`}>{ROTULO_SITUACAO_PRAZO[situacao]}</span>
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {resumo.ultima ? (
                      <>
                        <p>{new Date(resumo.ultima.dataHora).toLocaleString("pt-BR")}</p>
                        <p className="text-muted-foreground">
                          {ROTULO_TIPO_AVISO[resumo.ultima.tipo]}
                          {resumo.ultima.situacao === "falhou" && " · falhou"} {resumo.ultima.simulacao && <SeloSimulacao />}
                        </p>
                      </>
                    ) : (
                      <span className="text-muted-foreground">Nenhuma</span>
                    )}
                    {resumo.falhaNotificacao && <p className="text-destructive font-medium">Falha de notificação</p>}
                  </td>
                  <td className="px-3 py-2 text-center">{resumo.enviados}</td>
                  <td className="px-3 py-2">
                    <div className="flex flex-col items-end gap-1">
                      <button type="button" onClick={() => setHistoricoAberto((h) => (h === p.id ? null : p.id))} aria-expanded={historicoAberto === p.id} className={btn}>
                        <History className="h-3.5 w-3.5" /> Histórico {historicoAberto === p.id ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                      </button>
                      <button type="button" onClick={() => setPrevia({ tipo: "destinatario", destinatarioId: p.destinatario.id })} className={btn}>
                        <Eye className="h-3.5 w-3.5" /> Pré-visualizar e-mail
                      </button>
                    </div>
                  </td>
                </tr>
                {historicoAberto === p.id && (
                  <tr className="bg-muted/20">
                    <td />
                    <td colSpan={7} className="px-3 py-3 text-xs space-y-1">
                      <p className="text-muted-foreground">
                        Aberta em {formatarDia(p.abertura)} · origem: {p.origem} · {p.consequencia ? `consequência: ${p.consequencia}` : "sem consequência registrada"}
                      </p>
                      {avisos.filter((a) => a.pendenciaId === p.id).length === 0 ? (
                        <p>Nenhum e-mail registrado para esta pendência.</p>
                      ) : (
                        <ul className="space-y-1">
                          {avisos
                            .filter((a) => a.pendenciaId === p.id)
                            .sort((a, b) => a.dataHora.localeCompare(b.dataHora))
                            .map((a) => {
                              const email = emails.find((e) => e.id === a.emailId);
                              return (
                                <li key={a.id} className="flex flex-wrap items-center gap-2">
                                  <span>{new Date(a.dataHora).toLocaleString("pt-BR")}</span>
                                  <span className="font-medium">{ROTULO_TIPO_AVISO[a.tipo]}{a.retentativa && " (nova tentativa)"}</span>
                                  <span className={a.situacao === "falhou" ? "text-destructive" : "text-status-aprovado-fg"}>{a.situacao === "falhou" ? "Falhou" : "Enviado"}</span>
                                  {a.simulacao && <SeloSimulacao />}
                                  {email && (
                                    <button type="button" onClick={() => setPrevia({ tipo: "email", email })} className="text-primary hover:underline">
                                      Ver e-mail
                                    </button>
                                  )}
                                </li>
                              );
                            })}
                        </ul>
                      )}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
            {filtradas.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-center text-muted-foreground">Nenhuma pendência para este filtro.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {previaAtual}
    </section>
  );
}
