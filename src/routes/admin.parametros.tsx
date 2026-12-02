import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowLeftSquare, FastForward, Play, ShieldAlert, Undo2, X } from "lucide-react";
import { useAdminRole } from "@/lib/use-admin-role";
import { gerenteReferencia, servidoresList } from "@/lib/mock-data";
import { getConfiguracaoEmail, salvarConfiguracaoEmail } from "@/lib/email-relatorios";
import { ROTULO_CALCULO, getHistoricoParametros, getValoresCalculo, registrarAlteracoes, salvarCalculo, type ValoresCalculo } from "@/lib/parametros-sistema";
import {
  LIMITE_TENTATIVAS_ENTREGA,
  ROTULO_TIPO_AVISO,
  ROTULO_TIPO_PENDENCIA,
  TIPOS_PENDENCIA_NOTIFICAVEL,
  alterarRegua,
  desfazerSimulacoes,
  diaLocal,
  formatarDia,
  getHistoricoRegua,
  getRegua,
  haSimulacoes,
  processarDia,
  somarDias,
  type EmailCobranca,
  type ParametrosRegua,
  type ResultadoProcessamento,
  type TipoPendenciaNotificavel,
} from "@/lib/notificacoes-pendencias";
import { CartaoSanfona } from "@/components/ui-gerdab/CartaoSanfona";
import { AbasLargas } from "@/components/ui-gerdab/AbasLargas";
import { CampoContornado, controleContornado } from "@/components/ui-gerdab/CampoContornado";
import { HistoricoLinhaTempo, type ItemHistorico } from "@/components/ui-gerdab/HistoricoLinhaTempo";
import { Ajuda } from "@/components/ui-gerdab/Ajuda";
import { PreviewEmailCobranca } from "@/components/PreviewEmailCobranca";

export const Route = createFileRoute("/admin/parametros")({
  component: Parametros,
});

type Grupo = "calculo" | "email" | "regua" | "simulacao";

/**
 * Parâmetros do sistema — só Gerência. No padrão da referência de Configurações: cada grupo é um cartão em
 * sanfona (nome, chip "Editar", seta) com abas "Parâmetros" e "Histórico". A justificativa é pedida uma
 * vez, no diálogo de confirmação do "Salvar". Grupos: Cálculo do reembolso, E-mail institucional, Régua de
 * lembretes (HU02) e Simulação da régua (selo "Simulação").
 */
function Parametros() {
  const role = useAdminRole(null);
  const [aberto, setAberto] = useState<Grupo | null>(null);

  if (role === null) return null;
  if (role !== "gerencia") {
    return (
      <div className="p-4 sm:p-8 max-w-3xl mx-auto">
        <div className="bg-card border border-border rounded-2xl p-6 shadow-card">
          <ShieldAlert className="h-10 w-10 text-destructive mb-3" />
          <h1 className="text-xl font-bold">Acesso restrito à Gerência GERDAB</h1>
        </div>
      </div>
    );
  }
  const alternar = (g: Grupo) => setAberto((a) => (a === g ? null : g));
  const abrir = (g: Grupo) => setAberto(g);

  return (
    <div className="p-4 sm:p-8 max-w-6xl mx-auto space-y-5">
      <header className="flex items-center gap-3">
        <Link to="/admin/dashboard" aria-label="Voltar" className="text-primary">
          <ArrowLeftSquare className="h-7 w-7" />
        </Link>
        <h1 className="text-2xl font-semibold text-muted-foreground">Parâmetros</h1>
      </header>
      <div className="space-y-3">
        <CartaoSanfona titulo="Cálculo do reembolso" aberto={aberto === "calculo"} onAlternar={() => alternar("calculo")} onEditar={() => abrir("calculo")}>
          <GrupoCalculo />
        </CartaoSanfona>
        <CartaoSanfona titulo="E-mail institucional" aberto={aberto === "email"} onAlternar={() => alternar("email")} onEditar={() => abrir("email")}>
          <GrupoEmail />
        </CartaoSanfona>
        <CartaoSanfona titulo="Régua de lembretes" aberto={aberto === "regua"} onAlternar={() => alternar("regua")} onEditar={() => abrir("regua")}>
          <GrupoRegua />
        </CartaoSanfona>
        <CartaoSanfona
          titulo="Simulação da régua"
          aberto={aberto === "simulacao"}
          onAlternar={() => alternar("simulacao")}
          onEditar={() => abrir("simulacao")}
          extraTitulo={<SeloSimulacao />}
        >
          <GrupoSimulacao />
        </CartaoSanfona>
      </div>
    </div>
  );
}

const SeloSimulacao = () => (
  <span className="rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 px-2 py-0.5 text-[11px] font-semibold">Simulação</span>
);

/** Abas "Parâmetros" / "Histórico" de um grupo. */
function AbasGrupo({ parametros, historico }: { parametros: ReactNode; historico: ItemHistorico[] }) {
  const [aba, setAba] = useState<"parametros" | "historico">("parametros");
  return (
    <>
      <AbasLargas
        abas={[
          { id: "parametros", rotulo: "Parâmetros" },
          { id: "historico", rotulo: "Histórico" },
        ]}
        ativa={aba}
        onTrocar={setAba}
      />
      <div className="p-5">{aba === "parametros" ? parametros : <HistoricoLinhaTempo titulo="Histórico" itens={historico} />}</div>
    </>
  );
}

/** Diálogo de confirmação do "Salvar": lista o que muda e pede a justificativa (uma vez). */
function ConfirmarAlteracao({ mudancas, onConfirmar, onCancelar }: { mudancas: [string, string, string][]; onConfirmar: (justificativa: string) => void; onCancelar: () => void }) {
  const [justificativa, setJustificativa] = useState("");
  const [erro, setErro] = useState("");
  const conteudo = (
    <div className="fixed inset-0 bg-foreground/30 flex items-center justify-center p-4 z-[80]" role="dialog" aria-modal="true" aria-labelledby="titulo-confirmar-parametro">
      <div className="bg-card rounded-2xl shadow-elevated max-w-md w-full">
        <header className="px-6 py-4 border-b border-border flex justify-between items-center">
          <h2 id="titulo-confirmar-parametro" className="font-semibold">Confirmar alteração</h2>
          <button type="button" onClick={onCancelar} aria-label="Fechar" className="p-1 hover:bg-muted rounded-md">
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="p-6 space-y-4 text-sm">
          <ul className="space-y-1">
            {mudancas.map(([p, de, para]) => (
              <li key={p}>
                <span className="text-muted-foreground">{p}:</span> <span className="line-through text-muted-foreground">{de}</span> → <strong>{para}</strong>
              </li>
            ))}
          </ul>
          <CampoContornado rotulo="Justificativa *">
            <textarea value={justificativa} onChange={(e) => setJustificativa(e.target.value)} rows={3} aria-label="Justificativa" className={controleContornado} />
          </CampoContornado>
          {erro && <p className="text-xs text-destructive" role="alert">{erro}</p>}
          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={onCancelar} className="rounded-lg border border-border py-2.5 font-medium text-primary hover:bg-muted">
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => (justificativa.trim() ? onConfirmar(justificativa.trim()) : setErro("Informe a justificativa."))}
              className="rounded-lg bg-primary text-primary-foreground py-2.5 font-medium"
            >
              Confirmar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
  return typeof document === "undefined" ? null : createPortal(conteudo, document.body);
}

function BotaoSalvar({ onClick, desabilitado }: { onClick: () => void; desabilitado?: boolean }) {
  return (
    <div className="flex justify-end pt-2">
      <button type="button" onClick={onClick} disabled={desabilitado} className="rounded-lg bg-primary text-primary-foreground px-12 py-2.5 text-sm font-medium disabled:opacity-50">
        Salvar
      </button>
    </div>
  );
}

const historicoDe = (itens: { dataHora: string; usuario: string; parametro: string; de: string; para: string; justificativa: string }[]): ItemHistorico[] =>
  itens.map((h) => ({
    dataHora: h.dataHora,
    usuario: h.usuario,
    descricao: `${h.parametro}: ${h.de} → ${h.para}`,
    detalhe: <p className="italic">“{h.justificativa}”</p>,
    rotuloDetalhe: "Ver justificativa",
  }));

/* ── Cálculo do reembolso ───────────────────────────────────────────────────────────────────── */

function GrupoCalculo() {
  const [versao, setVersao] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const atual = useMemo(() => getValoresCalculo(), [versao]);
  const [valores, setValores] = useState<ValoresCalculo>(atual);
  const [confirmando, setConfirmando] = useState<[string, string, string][] | null>(null);
  const [aviso, setAviso] = useState("");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const historico = useMemo(() => historicoDe(getHistoricoParametros("calculo")), [versao]);
  const mudancas = (Object.keys(valores) as (keyof ValoresCalculo)[]).filter((k) => valores[k].trim() !== atual[k]).map((k): [string, string, string] => [ROTULO_CALCULO[k], atual[k], valores[k].trim()]);

  return (
    <AbasGrupo
      historico={historico}
      parametros={
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            {(Object.keys(ROTULO_CALCULO) as (keyof ValoresCalculo)[]).map((k) => (
              <CampoContornado key={k} rotulo={ROTULO_CALCULO[k]}>
                <input value={valores[k]} onChange={(e) => setValores({ ...valores, [k]: e.target.value })} aria-label={ROTULO_CALCULO[k]} className={controleContornado} />
              </CampoContornado>
            ))}
          </div>
          {aviso && <p className="text-xs text-status-aprovado-fg text-right">{aviso}</p>}
          <BotaoSalvar desabilitado={mudancas.length === 0} onClick={() => setConfirmando(mudancas)} />
          {confirmando && (
            <ConfirmarAlteracao
              mudancas={confirmando}
              onCancelar={() => setConfirmando(null)}
              onConfirmar={(j) => {
                salvarCalculo(valores, j, gerenteReferencia);
                setConfirmando(null);
                setAviso("Alteração salva.");
                setVersao((v) => v + 1);
              }}
            />
          )}
        </div>
      }
    />
  );
}

/* ── E-mail institucional ───────────────────────────────────────────────────────────────────── */

function GrupoEmail() {
  const [versao, setVersao] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const config = useMemo(() => getConfiguracaoEmail(), [versao]);
  const [dominios, setDominios] = useState<string[]>(config.dominiosAutorizados);
  const [novoDominio, setNovoDominio] = useState("");
  const [limite, setLimite] = useState(String(config.limiteAnexoMb));
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [confirmando, setConfirmando] = useState<[string, string, string][] | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const historico = useMemo(() => historicoDe(getHistoricoParametros("email")), [versao]);

  const mudancas: [string, string, string][] = [];
  if (dominios.join(", ") !== config.dominiosAutorizados.join(", ")) mudancas.push(["Domínios autorizados", config.dominiosAutorizados.join(", "), dominios.join(", ")]);
  if (Number(limite) !== config.limiteAnexoMb) mudancas.push(["Limite do anexo", `${config.limiteAnexoMb} MB`, `${limite} MB`]);

  function adicionar() {
    const d = novoDominio.trim().toLowerCase().replace(/^@/, "");
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)) return setErro("Domínio inválido.");
    if (dominios.includes(d)) return setErro("Domínio já incluído.");
    setDominios([...dominios, d]);
    setNovoDominio("");
    setErro("");
  }

  return (
    <AbasGrupo
      historico={historico}
      parametros={
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <CampoContornado rotulo="Remetente">
              <p className={`${controleContornado} text-muted-foreground`}>{config.remetente}</p>
            </CampoContornado>
            <CampoContornado rotulo="Limite do anexo (MB)">
              <input type="number" min={1} value={limite} onChange={(e) => setLimite(e.target.value)} aria-label="Limite do anexo (MB)" className={controleContornado} />
            </CampoContornado>
          </div>
          <CampoContornado rotulo="Domínios autorizados">
            <div className="flex flex-wrap items-center gap-2 py-1">
              {dominios.map((d) => (
                <span key={d} className="inline-flex items-center gap-1.5 rounded-full border border-primary/60 bg-primary/5 px-3 py-1 text-sm">
                  {d}
                  <button type="button" aria-label={`Remover ${d}`} disabled={dominios.length === 1} onClick={() => setDominios(dominios.filter((x) => x !== d))} className="text-primary disabled:opacity-40">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
              <input
                value={novoDominio}
                onChange={(e) => setNovoDominio(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    adicionar();
                  }
                }}
                aria-label="Novo domínio"
                className="flex-1 min-w-[10rem] bg-transparent py-1 text-sm outline-none"
              />
              <button type="button" onClick={adicionar} className="text-xs font-medium text-primary hover:underline">
                Adicionar domínio
              </button>
            </div>
          </CampoContornado>
          {erro && <p className="text-xs text-destructive" role="alert">{erro}</p>}
          {aviso && <p className="text-xs text-status-aprovado-fg text-right">{aviso}</p>}
          <BotaoSalvar
            desabilitado={mudancas.length === 0}
            onClick={() => {
              if (!(Number(limite) > 0)) return setErro("Informe um limite válido.");
              setConfirmando(mudancas);
            }}
          />
          {confirmando && (
            <ConfirmarAlteracao
              mudancas={confirmando}
              onCancelar={() => setConfirmando(null)}
              onConfirmar={(j) => {
                salvarConfiguracaoEmail("gerencia", { dominiosAutorizados: dominios, limiteAnexoMb: Number(limite) });
                registrarAlteracoes("email", confirmando, j, gerenteReferencia);
                setConfirmando(null);
                setAviso("Alteração salva.");
                setVersao((v) => v + 1);
              }}
            />
          )}
        </div>
      }
    />
  );
}

/* ── Régua de lembretes (HU02) ──────────────────────────────────────────────────────────────── */

const ROTULO_CURTO_REGUA: Record<keyof ParametrosRegua, string> = {
  diasAntes: "Antes do prazo (dias)",
  intervaloPosPrazo: "Após o prazo: a cada (dias)",
  limitePosPrazo: "Após o prazo: limite",
  frequenciaSemPrazo: "Sem prazo: a cada (dias)",
  limiteSemPrazo: "Sem prazo: limite",
};

function GrupoRegua() {
  const [tipo, setTipo] = useState<TipoPendenciaNotificavel>("conferencia_pendente");
  const [versao, setVersao] = useState(0);
  const [valores, setValores] = useState<ParametrosRegua>(() => getRegua("conferencia_pendente"));
  const [confirmando, setConfirmando] = useState<[string, string, string][] | null>(null);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const atual = useMemo(() => getRegua(tipo), [tipo, versao]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const historico = useMemo(
    () =>
      getHistoricoRegua().map((h) => ({
        dataHora: h.dataHora,
        usuario: h.usuario,
        descricao: `${ROTULO_TIPO_PENDENCIA[h.tipo]} — ${ROTULO_CURTO_REGUA[h.parametro]}: ${h.de} → ${h.para}`,
        detalhe: <p className="italic">“{h.justificativa}”</p>,
        rotuloDetalhe: "Ver justificativa",
      })),
    [versao],
  );
  const chaves = Object.keys(ROTULO_CURTO_REGUA) as (keyof ParametrosRegua)[];
  const mudancas = chaves.filter((k) => valores[k] !== atual[k]).map((k): [string, string, string] => [ROTULO_CURTO_REGUA[k], String(atual[k]), String(valores[k])]);

  return (
    <AbasGrupo
      historico={historico}
      parametros={
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <CampoContornado rotulo="Tipo de pendência" className="flex-1">
              <select
                value={tipo}
                onChange={(e) => {
                  const t = e.target.value as TipoPendenciaNotificavel;
                  setTipo(t);
                  setValores(getRegua(t));
                  setErro("");
                  setAviso("");
                }}
                aria-label="Tipo de pendência"
                className={controleContornado}
              >
                {TIPOS_PENDENCIA_NOTIFICAVEL.map((t) => (
                  <option key={t} value={t}>
                    {ROTULO_TIPO_PENDENCIA[t]}
                  </option>
                ))}
              </select>
            </CampoContornado>
            <Ajuda texto={`Aviso na abertura e no vencimento sempre. Falha de entrega: nova tentativa no ciclo seguinte, até ${LIMITE_TENTATIVAS_ENTREGA} tentativas; depois, "Falha de notificação".`} />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {chaves.map((k) => (
              <CampoContornado key={k} rotulo={ROTULO_CURTO_REGUA[k]}>
                <input type="number" min={k === "diasAntes" ? 0 : 1} value={valores[k]} onChange={(e) => setValores({ ...valores, [k]: Number(e.target.value) })} aria-label={ROTULO_CURTO_REGUA[k]} className={controleContornado} />
              </CampoContornado>
            ))}
          </div>
          {erro && <p className="text-xs text-destructive" role="alert">{erro}</p>}
          {aviso && <p className="text-xs text-status-aprovado-fg text-right">{aviso}</p>}
          <BotaoSalvar desabilitado={mudancas.length === 0} onClick={() => setConfirmando(mudancas)} />
          {confirmando && (
            <ConfirmarAlteracao
              mudancas={confirmando.map(([p, de, para]) => [`${ROTULO_TIPO_PENDENCIA[tipo]} — ${p}`, de, para])}
              onCancelar={() => setConfirmando(null)}
              onConfirmar={(j) => {
                try {
                  alterarRegua("gerencia", gerenteReferencia, tipo, valores, j);
                  setAviso("Alteração salva.");
                  setErro("");
                  setVersao((v) => v + 1);
                } catch (e) {
                  setErro(e instanceof Error ? e.message : "Não foi possível salvar.");
                }
                setConfirmando(null);
              }}
            />
          )}
        </div>
      }
    />
  );
}

/* ── Simulação da régua (HU02 — demonstração) ───────────────────────────────────────────────── */

function GrupoSimulacao() {
  const [dia, setDia] = useState(diaLocal(new Date()));
  const [resultado, setResultado] = useState<ResultadoProcessamento | null>(null);
  const [aviso, setAviso] = useState("");
  const [versao, setVersao] = useState(0);
  const [email, setEmail] = useState<EmailCobranca | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const temSimulacao = useMemo(() => haSimulacoes(), [versao]);

  function processar(d: string) {
    setDia(d);
    setAviso("");
    setResultado(processarDia(d, { simulacao: true, usuario: gerenteReferencia, perfil: "Gerência" }));
    setVersao((v) => v + 1);
  }

  const linkDoDestinatario = (e: EmailCobranca) => {
    if (e.destinatario.tipo === "associacao")
      return (
        <Link to="/admin/comprovantes" search={{ aba: "planilhas" } as never} className="text-primary hover:underline">
          {e.destinatario.nome}
        </Link>
      );
    const matricula = servidoresList.find((s) => s.nome === e.destinatario.nome)?.matricula;
    return matricula ? (
      <Link to="/admin/servidores/$id" params={{ id: matricula }} className="text-primary hover:underline">
        {e.destinatario.nome}
      </Link>
    ) : (
      <span>{e.destinatario.nome}</span>
    );
  };

  return (
    <div className="p-5 space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <CampoContornado rotulo="Data do processamento">
          <input type="date" value={dia} onChange={(e) => setDia(e.target.value)} aria-label="Data do processamento" className={controleContornado} />
        </CampoContornado>
        <button type="button" onClick={() => dia && processar(dia)} disabled={!dia} className="inline-flex items-center gap-1.5 rounded-lg bg-primary text-primary-foreground px-4 py-2.5 text-sm font-medium disabled:opacity-50">
          <Play className="h-4 w-4" /> Processar
        </button>
        <button type="button" onClick={() => dia && processar(somarDias(dia, 1))} disabled={!dia} className="inline-flex items-center gap-1.5 rounded-lg border border-primary px-4 py-2.5 text-sm font-medium text-primary hover:bg-primary/5 disabled:opacity-50">
          <FastForward className="h-4 w-4" /> Avançar um dia
        </button>
        <button
          type="button"
          disabled={!temSimulacao}
          onClick={() => {
            const n = desfazerSimulacoes();
            setResultado(null);
            setAviso(`${n} e-mail(s) simulado(s) removido(s).`);
            setVersao((v) => v + 1);
          }}
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-border px-4 py-2.5 text-sm font-medium hover:bg-muted disabled:opacity-50"
        >
          <Undo2 className="h-4 w-4" /> Desfazer simulações
        </button>
      </div>
      {aviso && <p className="text-xs text-status-aprovado-fg" role="status">{aviso}</p>}
      {resultado && (
        <div className="rounded-lg border border-border" role="status">
          <p className="px-4 py-2.5 text-sm font-medium border-b border-border">
            {formatarDia(resultado.dia)} · {resultado.emails.length} e-mail(s)
          </p>
          {resultado.emails.length === 0 && resultado.semEmail.length === 0 && resultado.jaProcessados.length === 0 ? (
            <p className="px-4 py-3 text-sm text-muted-foreground">Nenhum aviso previsto para o dia.</p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {resultado.emails.map((e) => (
                <li key={e.id} className="px-4 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-medium">{linkDoDestinatario(e)}</span>
                  <span className="text-muted-foreground text-xs">
                    {e.itens.length} pendência(s) · {[...new Set(e.itens.map((i) => ROTULO_TIPO_AVISO[i.tipoAviso]))].join(", ")}
                  </span>
                  {e.situacao === "falhou" && <span className="text-xs text-destructive">Falha na entrega</span>}
                  <button type="button" onClick={() => setEmail(e)} className="ml-auto text-xs font-medium text-primary hover:underline">
                    Ver e-mail
                  </button>
                </li>
              ))}
              {resultado.semEmail.map((d) => (
                <li key={d.id} className="px-4 py-2.5 text-xs text-destructive">
                  {d.nome} · sem e-mail para notificação
                </li>
              ))}
              {resultado.jaProcessados.map((d) => (
                <li key={d.id} className="px-4 py-2.5 text-xs text-muted-foreground">
                  {d.nome} · e-mail do dia já gerado
                </li>
              ))}
            </ul>
          )}
        </div>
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
