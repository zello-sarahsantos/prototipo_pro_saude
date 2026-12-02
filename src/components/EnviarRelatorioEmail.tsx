import { useMemo, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowLeftRight, CheckCircle2, Loader2, Settings, X, XCircle } from "lucide-react";
import { analistaReferencia, gerenteReferencia } from "@/lib/mock-data";
import { useAdminRole } from "@/lib/use-admin-role";
import { formatarDataHoraGeracao, type RelatorioExportSpec } from "@/lib/relatorio-export";
import {
  TIPOS_RELATORIO_EMAIL,
  contatosUsados,
  emailValido,
  enviarRelatorioPorEmail,
  getConfiguracaoEmail,
  modeloPadraoDoTipo,
  modelosDoTipo,
  preencherCampos,
  quantidadeDeRegistros,
  type FormatoEnvio,
  type ModeloEmail,
  type ResultadoEnvio,
  type TipoRelatorioEmail,
  type VersaoOficialEnvio,
} from "@/lib/email-relatorios";

/** Campo de e-mails em "chips" removíveis (Enter, vírgula ou ponto e vírgula adicionam). */
function CampoEmails({
  rotulo,
  valores,
  onChange,
  sugestoes,
}: {
  rotulo: string;
  valores: string[];
  onChange: (v: string[]) => void;
  sugestoes: string[];
}) {
  const [texto, setTexto] = useState("");
  const adicionar = (bruto: string) => {
    const novos = bruto
      .split(/[;,\s]+/)
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
      .filter((e) => !valores.includes(e));
    if (novos.length) onChange([...valores, ...novos]);
    setTexto("");
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (["Enter", ",", ";"].includes(e.key)) {
      e.preventDefault();
      if (texto.trim()) adicionar(texto);
    } else if (e.key === "Backspace" && !texto && valores.length) onChange(valores.slice(0, -1));
  };
  const restantes = sugestoes.filter((s) => !valores.includes(s));
  return (
    <fieldset className="rounded-lg border border-input px-3 pt-1 pb-2">
      <legend className="px-1 text-xs text-muted-foreground">{rotulo}</legend>
      <div className="flex flex-wrap items-center gap-1.5">
        {valores.map((v) => (
          <span key={v} className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-sm ${emailValido(v) ? "border-primary/50 bg-primary/5" : "border-destructive/60 bg-destructive/5"}`}>
            {v}
            <button type="button" aria-label={`Remover ${v}`} onClick={() => onChange(valores.filter((x) => x !== v))} className="text-primary hover:text-foreground">
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        ))}
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={onKey}
          onBlur={() => texto.trim() && adicionar(texto)}
          placeholder={valores.length ? "" : "Digite o e-mail e tecle Enter"}
          aria-label={rotulo}
          className="flex-1 min-w-[12rem] bg-transparent py-1 text-sm outline-none"
        />
      </div>
      {restantes.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted-foreground">Sugestões:</span>
          {restantes.map((s) => (
            <button key={s} type="button" onClick={() => onChange([...valores, s])} className="rounded-full border border-dashed border-border px-2 py-0.5 hover:bg-muted">
              + {s}
            </button>
          ))}
        </div>
      )}
    </fieldset>
  );
}

/**
 * Fase 3 — HU01: painel "Enviar por e-mail" (layout da tela de referência "Email — Edite e envie o
 * e-mail"). Remetente fixo, modelo padrão do tipo com troca, destinatários e cópia, formato,
 * assunto/mensagem editáveis e resumo do relatório (e da versão oficial, quando houver). O anexo é o
 * mesmo arquivo da exportação (`spec`). Envio SIMULADO.
 */
export function EnviarRelatorioEmail<T>({
  tipo,
  spec,
  anexosExtras,
  versao,
  onFechar,
  inicial,
  reenvioDe,
}: {
  tipo: TipoRelatorioEmail;
  spec: RelatorioExportSpec<T>;
  /** Anexos adicionais no mesmo e-mail (ex.: Fechamento — Adimplentes + Inadimplentes). */
  anexosExtras?: RelatorioExportSpec<unknown>[];
  versao?: VersaoOficialEnvio;
  onFechar: () => void;
  /** Reenvio a partir do histórico: destinatários/assunto/mensagem do envio original. */
  inicial?: { destinatarios: string[]; copia: string[]; assunto: string; mensagem: string; formato: FormatoEnvio; modeloId?: string };
  reenvioDe?: string;
}) {
  const perfil = useAdminRole("gerencia");
  const usuario = perfil === "gerencia" ? gerenteReferencia : analistaReferencia;
  const config = useMemo(() => getConfiguracaoEmail(), []);
  const info = TIPOS_RELATORIO_EMAIL[tipo];
  const modelos = useMemo(() => modelosDoTipo(tipo), [tipo]);
  const geradoEm = useMemo(() => new Date(), []);
  const todosAnexos: RelatorioExportSpec<unknown>[] = [spec as RelatorioExportSpec<unknown>, ...(anexosExtras ?? [])];
  const quantidade = todosAnexos.reduce((t, s) => t + quantidadeDeRegistros(s), 0);
  // Título usado nos campos do modelo: com vários anexos, o título comum (antes do " — " da aba).
  const tituloModelo = anexosExtras?.length ? spec.titulo.split(" — ")[0] : spec.titulo;

  const valoresCampos = useMemo(
    () => ({
      "{titulo}": tituloModelo,
      "{competencia}": spec.competencia ?? "—",
      "{periodo}": spec.competencia ?? "—",
      "{setor}": "GERDAB — Pró-Saúde",
      "{quantidade}": String(quantidade),
      "{versao}": versao ? versao.rotulo : "conforme filtros da tela",
      "{data_geracao}": formatarDataHoraGeracao(versao ? new Date(versao.geradoEm) : geradoEm),
      "{usuario}": usuario,
    }),
    [spec, quantidade, versao, geradoEm, usuario, tituloModelo],
  );

  const aplicarModelo = (m?: ModeloEmail) => ({
    destinatarios: m?.destinatariosSugeridos ?? [],
    assunto: m ? preencherCampos(m.assunto, valoresCampos) : spec.titulo,
    mensagem: m ? preencherCampos(m.corpo, valoresCampos) : "",
  });

  const padrao = inicial?.modeloId ? modelos.find((m) => m.id === inicial.modeloId) ?? modeloPadraoDoTipo(tipo) : modeloPadraoDoTipo(tipo);
  const [modeloId, setModeloId] = useState<string | undefined>(padrao?.id);
  const [trocandoModelo, setTrocandoModelo] = useState(false);
  const base = inicial ?? { ...aplicarModelo(padrao), copia: [] as string[], formato: info.formatoPrincipal as FormatoEnvio };
  const [destinatarios, setDestinatarios] = useState<string[]>(base.destinatarios);
  const [copia, setCopia] = useState<string[]>(base.copia);
  const [formato, setFormato] = useState<FormatoEnvio>(base.formato);
  const [assunto, setAssunto] = useState(base.assunto);
  const [mensagem, setMensagem] = useState(base.mensagem);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoEnvio | null>(null);

  const modeloAtual = modelos.find((m) => m.id === modeloId);
  const sugestoes = [...new Set([...(modeloAtual?.destinatariosSugeridos ?? []), ...contatosUsados(tipo)])];

  function trocarModelo(m: ModeloEmail) {
    const a = aplicarModelo(m);
    setModeloId(m.id);
    setAssunto(a.assunto);
    setMensagem(a.mensagem);
    setDestinatarios((atual) => [...new Set([...atual, ...a.destinatarios])]);
    setTrocandoModelo(false);
  }

  async function enviar() {
    // "Tentar novamente" após falha de entrega = reenvio do envio que falhou (situação "reenviado").
    const reenvio = reenvioDe ?? (resultado && "falha" in resultado ? resultado.envio.id : undefined);
    setEnviando(true);
    setResultado(null);
    try {
      const r = await enviarRelatorioPorEmail({ tipo, spec, anexosExtras, versao, destinatarios, copia, formato, assunto, mensagem, modeloId, usuario, perfil: perfil === "gerencia" ? "Gerência" : "Analista", reenvioDe: reenvio });
      setResultado(r);
    } finally {
      setEnviando(false);
    }
  }

  const sucesso = resultado && "ok" in resultado && resultado.ok;

  const painel = (
    <div className="fixed inset-0 bg-foreground/30 flex items-end sm:items-center justify-center p-0 sm:p-4 z-[90]" role="dialog" aria-modal="true" aria-labelledby="titulo-envio-email">
      <div className="bg-card text-foreground rounded-t-2xl sm:rounded-2xl shadow-elevated max-w-2xl w-full max-h-[94vh] overflow-y-auto">
        <header className="px-6 pt-5 pb-4 border-b border-border space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="titulo-envio-email" className="text-xl font-semibold text-primary">Enviar por e-mail</h2>
              <p className="text-sm text-muted-foreground">Edite e envie o e-mail</p>
            </div>
            <span title="Nenhum e-mail sai do protótipo." className="rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 px-2.5 py-0.5 text-[11px] font-semibold">
              Simulação
            </span>
          </div>
          <button type="button" onClick={onFechar} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-primary hover:bg-muted">
            <ArrowLeft className="h-4 w-4" /> Voltar
          </button>
        </header>

        {sucesso ? (
          <div className="p-6 space-y-3 text-center">
            <CheckCircle2 className="h-12 w-12 text-status-aprovado-fg mx-auto" />
            <p className="text-lg font-semibold">
              E-mail enviado para {resultado.envio.destinatarios.length + resultado.envio.copia.length} destinatário(s).
            </p>
            <p className="text-sm text-muted-foreground">O envio ficou registrado no histórico de envios deste relatório.</p>
            <button type="button" onClick={onFechar} className="bg-primary text-primary-foreground rounded-md px-5 py-2.5 text-sm font-medium">
              Concluir
            </button>
          </div>
        ) : (
          <div className="p-6 space-y-4">
            <div className="flex items-end justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">Modelo salvo</p>
                <button
                  type="button"
                  onClick={() => setTrocandoModelo((v) => !v)}
                  disabled={modelos.length === 0}
                  className="inline-flex items-center gap-2 rounded-full bg-primary text-primary-foreground px-4 py-1.5 text-sm font-medium disabled:opacity-60"
                  aria-expanded={trocandoModelo}
                >
                  {modeloAtual?.nome ?? "Sem modelo para este tipo"} <ArrowLeftRight className="h-4 w-4" />
                </button>
              </div>
              <Link to="/admin/configuracoes" title="Modelos de e-mail" aria-label="Abrir modelos de e-mail" className="rounded-lg border border-border p-2.5 text-primary hover:bg-muted">
                <Settings className="h-5 w-5" />
              </Link>
            </div>
            {trocandoModelo && (
              <ul className="rounded-lg border border-border divide-y divide-border text-sm" role="listbox" aria-label="Modelos do tipo">
                {modelos.map((m) => (
                  <li key={m.id}>
                    <button type="button" onClick={() => trocarModelo(m)} className={`w-full text-left px-3 py-2 hover:bg-muted ${m.id === modeloId ? "font-semibold text-primary" : ""}`}>
                      {m.nome} {m.padraoPara.includes(tipo) && <span className="text-xs text-muted-foreground">(padrão do tipo)</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <fieldset className="rounded-lg border border-input px-3 pt-1 pb-2">
              <legend className="px-1 text-xs text-muted-foreground">Remetente</legend>
              <p className="py-1 text-sm text-muted-foreground">{config.remetente} <span className="text-xs">(conta institucional — não editável)</span></p>
            </fieldset>

            <CampoEmails rotulo="Destinatário" valores={destinatarios} onChange={setDestinatarios} sugestoes={sugestoes} />
            <CampoEmails rotulo="Cópia (opcional)" valores={copia} onChange={setCopia} sugestoes={[]} />

            <fieldset className="rounded-lg border border-input px-3 pt-1 pb-2">
              <legend className="px-1 text-xs text-muted-foreground">Formato do anexo</legend>
              <div className="flex flex-wrap gap-4 py-1 text-sm">
                {(["pdf", "xlsx", "ambos"] as FormatoEnvio[]).map((f) => (
                  <label key={f} className="inline-flex items-center gap-1.5">
                    <input type="radio" name="formato-envio" checked={formato === f} onChange={() => setFormato(f)} />
                    {f === "pdf" ? "PDF" : f === "xlsx" ? "Excel" : "PDF e Excel"}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="rounded-lg border border-input px-3 pt-1 pb-2">
              <legend className="px-1 text-xs text-muted-foreground">Assunto</legend>
              <input value={assunto} onChange={(e) => setAssunto(e.target.value)} aria-label="Assunto" className="w-full bg-transparent py-1 text-sm outline-none" />
            </fieldset>
            <textarea value={mensagem} onChange={(e) => setMensagem(e.target.value)} rows={7} aria-label="Mensagem" className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm" />

            <section className="rounded-lg bg-muted/40 p-3 text-xs space-y-1" aria-label="Resumo do relatório">
              {todosAnexos.length === 1 ? (
                <p className="font-semibold text-sm">Anexo: {spec.titulo}</p>
              ) : (
                <div>
                  <p className="font-semibold text-sm">Anexos ({todosAnexos.length}):</p>
                  <ul className="list-disc pl-5">
                    {todosAnexos.map((a) => (
                      <li key={a.titulo}>
                        {a.titulo} — {quantidadeDeRegistros(a)} registro(s)
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {spec.competencia && <p>{spec.rotuloCompetencia ?? "Competência"}: {spec.competencia}</p>}
              <p>Filtros: {spec.filtrosAplicados.length ? spec.filtrosAplicados.join(" · ") : "Todos"}</p>
              <p>Registros: {quantidade}{quantidade === 0 && " — o arquivo indicará \"Nenhum registro encontrado para os filtros aplicados\"."}</p>
              {versao ? (
                <p>
                  Versão oficial: <strong>{versao.rotulo}</strong> — emitida em {new Date(versao.geradoEm).toLocaleString("pt-BR")} por {versao.responsavel}. Enviada sem recálculo.
                </p>
              ) : (
                <p>Gerado em {formatarDataHoraGeracao(geradoEm)}, com os dados e filtros da tela.</p>
              )}
            </section>

            {resultado && !("ok" in resultado && resultado.ok) && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm space-y-1" role="alert">
                <p className="font-medium text-destructive flex items-center gap-1.5">
                  <XCircle className="h-4 w-4" />
                  {"bloqueio" in resultado && resultado.bloqueio === "dominio" && "Envio bloqueado: destinatário fora dos domínios autorizados."}
                  {"bloqueio" in resultado && resultado.bloqueio === "tamanho" && "Envio bloqueado: arquivo acima do limite de anexo."}
                  {"bloqueio" in resultado && resultado.bloqueio === "validacao" && resultado.mensagem}
                  {"falha" in resultado && "O serviço de e-mail não confirmou o envio."}
                </p>
                {"bloqueio" in resultado && resultado.bloqueio === "dominio" && (
                  <p>Endereço(s) não permitido(s): {resultado.enderecos.join(", ")}. Domínios autorizados: {config.dominiosAutorizados.join(", ")}.</p>
                )}
                {"bloqueio" in resultado && resultado.bloqueio === "tamanho" && (
                  <p>
                    {resultado.tamanhoMb.toFixed(1)} MB (limite {resultado.limiteMb} MB). Envie só um dos formatos ou refine os filtros.
                  </p>
                )}
                {"falha" in resultado && <p>{resultado.envio.motivoFalha} A falha foi registrada no histórico; você pode tentar novamente.</p>}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button type="button" onClick={onFechar} className="rounded-lg border border-border py-2.5 text-sm font-medium text-primary hover:bg-muted">
                Cancelar
              </button>
              <button type="button" onClick={enviar} disabled={enviando} className="rounded-lg bg-primary text-primary-foreground py-2.5 text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-60">
                {enviando && <Loader2 className="h-4 w-4 animate-spin" />}
                {resultado && "falha" in resultado ? "Tentar novamente" : "Enviar"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
  return typeof document === "undefined" ? null : createPortal(painel, document.body);
}
