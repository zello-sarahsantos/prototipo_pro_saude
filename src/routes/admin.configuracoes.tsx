import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Clock, PenSquare, PlusCircle, ShieldAlert } from "lucide-react";
import { analistaReferencia, gerenteReferencia } from "@/lib/mock-data";
import { ehPerfilGerdab, useAdminRole } from "@/lib/use-admin-role";
import {
  CAMPOS_VARIAVEIS_COBRANCA,
  CAMPOS_VARIAVEIS_EMAIL,
  MARCADOR_LISTA_PENDENCIAS,
  TIPOS_RELATORIO_EMAIL,
  alterarModeloEmail,
  criarModeloEmail,
  excluirModeloEmail,
  getModelosEmail,
  modeloJaUsado,
  type ConteudoModeloEmail,
  type ModeloEmail,
  type TipoRelatorioEmail,
} from "@/lib/email-relatorios";

export const Route = createFileRoute("/admin/configuracoes")({
  component: Configuracoes,
});

const TIPOS = Object.keys(TIPOS_RELATORIO_EMAIL) as TipoRelatorioEmail[];
const VAZIO: ConteudoModeloEmail = { nome: "", tipos: [], destinatariosSugeridos: [], assunto: "", corpo: "", padraoPara: [], ativo: true };

/**
 * Fase 3 — HU01 (RF006): Configurações › E-mails — modelos de e-mail (Analista e Gerência), no layout
 * da tela de referência: "Criar novo", busca, lista em sanfona com "Editar" e, dentro de cada modelo,
 * as abas "Corpo de texto" e "Histórico". Toda criação/alteração fica no histórico (usuário, perfil,
 * data/hora e versão anterior). Modelo já usado em envio pode ser desativado, nunca excluído. Os
 * domínios autorizados ficam em Parâmetros (só Gerência).
 */
function Configuracoes() {
  const role = useAdminRole(null);
  const [versao, setVersao] = useState(0);
  const [busca, setBusca] = useState("");
  const [abertoId, setAbertoId] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);
  const modelos = useMemo(() => getModelosEmail(), [versao]);

  if (role === null) return null;
  if (!ehPerfilGerdab(role)) {
    return (
      <div className="p-4 sm:p-8 max-w-3xl mx-auto">
        <div className="bg-card border border-border rounded-2xl p-6">
          <ShieldAlert className="h-10 w-10 text-destructive mb-3" />
          <h1 className="text-xl font-bold">Acesso restrito à GERDAB</h1>
        </div>
      </div>
    );
  }
  const usuario = role === "gerencia" ? gerenteReferencia : analistaReferencia;
  const perfil = role === "gerencia" ? "Gerência" : "Analista";
  const filtrados = modelos.filter((m) => !busca.trim() || m.nome.toLowerCase().includes(busca.trim().toLowerCase()));
  const recarregar = () => setVersao((v) => v + 1);

  return (
    <div className="p-4 sm:p-8 max-w-5xl mx-auto space-y-5">
      <header>
        <h1 className="text-2xl font-bold">Configurações</h1>
        <p className="text-sm text-muted-foreground">Modelos usados no envio de relatórios por e-mail e na cobrança de pendências (HU02) — Analista e Gerência.</p>
      </header>

      <nav className="bg-card rounded-xl border border-border flex" aria-label="Seções de configurações">
        <span className="flex-1 sm:flex-none px-6 py-3 text-sm font-semibold text-primary border-b-2 border-primary">E-mails</span>
      </nav>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => { setCriando(true); setAbertoId(null); }} className="inline-flex items-center gap-2 rounded-lg border border-primary px-4 py-2.5 text-sm font-medium text-primary hover:bg-primary/5">
          <PlusCircle className="h-4 w-4" /> Criar novo
        </button>
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar modelo" aria-label="Buscar modelo" className="ml-auto w-full sm:w-80 rounded-lg border border-input bg-card px-3 py-2.5 text-sm" />
      </div>

      {criando && (
        <section className="bg-card rounded-xl border border-border">
          <div className="px-5 py-4 font-medium">Novo modelo</div>
          <FormModelo
            inicial={VAZIO}
            onCancelar={() => setCriando(false)}
            onSalvar={(dados) => {
              const m = criarModeloEmail(dados, usuario, perfil);
              setCriando(false);
              setAbertoId(m.id);
              recarregar();
            }}
          />
        </section>
      )}

      <div className="space-y-3">
        {filtrados.map((m) => (
          <ItemModelo
            key={`${m.id}-${m.versao}`}
            modelo={m}
            aberto={abertoId === m.id}
            onAlternar={() => setAbertoId((a) => (a === m.id ? null : m.id))}
            usuario={usuario}
            perfil={perfil}
            onMudou={recarregar}
          />
        ))}
        {filtrados.length === 0 && <p className="text-sm text-muted-foreground text-center py-6">Nenhum modelo encontrado.</p>}
      </div>
      <p className="text-xs text-muted-foreground">
        Campos variáveis disponíveis: {CAMPOS_VARIAVEIS_EMAIL.join(", ")}. Domínios autorizados para destinatários: em Parâmetros (Gerência).
        <br />
        Modelo "Cobrança de pendências": {CAMPOS_VARIAVEIS_COBRANCA.join(", ")}. O texto antes de {MARCADOR_LISTA_PENDENCIAS} é o cabeçalho e o texto depois é o rodapé; a
        régua de lembretes fica em Parâmetros (Gerência).
      </p>
    </div>
  );
}

function ItemModelo({ modelo, aberto, onAlternar, usuario, perfil, onMudou }: { modelo: ModeloEmail; aberto: boolean; onAlternar: () => void; usuario: string; perfil: string; onMudou: () => void }) {
  const [aba, setAba] = useState<"corpo" | "historico">("corpo");
  const [erro, setErro] = useState("");
  const usado = modeloJaUsado(modelo.id);
  return (
    <section className="bg-card rounded-xl border border-border overflow-hidden">
      <div className="flex items-center gap-3 px-5 py-4">
        <span className={`font-medium ${modelo.ativo ? "" : "text-muted-foreground line-through"}`}>{modelo.nome}</span>
        <button type="button" onClick={() => { setAba("corpo"); if (!aberto) onAlternar(); }} className="inline-flex items-center gap-1.5 rounded-md bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
          <PenSquare className="h-3.5 w-3.5" /> Editar
        </button>
        {!modelo.ativo && <span className="text-xs text-muted-foreground">Desativado</span>}
        {modelo.exemplo && <span className="rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 px-2 py-0.5 text-[11px] font-semibold">Dados demonstrativos</span>}
        <span className="text-xs text-muted-foreground hidden sm:inline">v{modelo.versao}</span>
        <button type="button" onClick={onAlternar} aria-expanded={aberto} aria-label={aberto ? "Recolher" : "Expandir"} className="ml-auto text-primary">
          {aberto ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
        </button>
      </div>
      {aberto && (
        <div className="border-t border-border">
          <div className="grid grid-cols-2 border-b border-border text-sm">
            {(["corpo", "historico"] as const).map((a) => (
              <button key={a} type="button" onClick={() => setAba(a)} className={`py-3 font-medium ${aba === a ? "text-primary border-b-2 border-primary" : "text-muted-foreground"}`}>
                {a === "corpo" ? "Corpo de texto" : "Histórico"}
              </button>
            ))}
          </div>
          {aba === "corpo" ? (
            <>
              <FormModelo
                inicial={modelo}
                onSalvar={(dados) => {
                  alterarModeloEmail(modelo.id, dados, usuario, perfil);
                  onMudou();
                }}
              />
              <div className="px-5 pb-4 text-xs text-muted-foreground flex flex-wrap items-center gap-3">
                {usado ? (
                  <span>Modelo já usado em envio: pode ser desativado, mas não excluído.</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        excluirModeloEmail(modelo.id);
                        onMudou();
                      } catch (e) {
                        setErro(e instanceof Error ? e.message : "Não foi possível excluir.");
                      }
                    }}
                    className="text-destructive hover:underline"
                  >
                    Excluir modelo (nunca usado)
                  </button>
                )}
                {erro && <span className="text-destructive">{erro}</span>}
              </div>
            </>
          ) : (
            <div className="p-5">
              <div className="rounded-xl border border-primary/40 bg-primary/5 p-4">
                <p className="flex items-center gap-2 font-semibold text-primary mb-3">
                  <Clock className="h-4 w-4" /> Histórico do modelo
                </p>
                <ol className="space-y-3 border-l border-dashed border-border pl-4">
                  {[...modelo.historico].reverse().map((h, i) => (
                    <li key={i} className="text-sm">
                      <p>
                        <strong>{new Date(h.dataHora).toLocaleString("pt-BR")}</strong>{" "}
                        <span className="text-xs text-muted-foreground">Realizado por <strong>{h.usuario}</strong> ({h.perfil})</span>
                      </p>
                      <p>{h.descricao}</p>
                      {h.versaoAnterior && (
                        <details className="text-xs text-muted-foreground mt-1">
                          <summary className="cursor-pointer">Versão anterior (v{h.versaoAnterior.versao})</summary>
                          <p className="mt-1">Assunto: {h.versaoAnterior.assunto}</p>
                          <p className="whitespace-pre-line">Corpo: {h.versaoAnterior.corpo}</p>
                          <p>Destinatários sugeridos: {h.versaoAnterior.destinatariosSugeridos.join(", ") || "—"}</p>
                        </details>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function FormModelo({ inicial, onSalvar, onCancelar }: { inicial: ConteudoModeloEmail; onSalvar: (d: ConteudoModeloEmail) => void; onCancelar?: () => void }) {
  const [d, setD] = useState<ConteudoModeloEmail>(inicial);
  const [destinatariosTexto, setDestinatariosTexto] = useState(inicial.destinatariosSugeridos.join(", "));
  const [erro, setErro] = useState("");
  const alternarTipo = (t: TipoRelatorioEmail) =>
    setD((x) => ({ ...x, tipos: x.tipos.includes(t) ? x.tipos.filter((y) => y !== t) : [...x.tipos, t], padraoPara: x.padraoPara.filter((y) => y !== t || !x.tipos.includes(t)) }));
  const alternarPadrao = (t: TipoRelatorioEmail) => setD((x) => ({ ...x, padraoPara: x.padraoPara.includes(t) ? x.padraoPara.filter((y) => y !== t) : [...x.padraoPara, t] }));

  function salvar() {
    if (!d.nome.trim() || !d.assunto.trim() || !d.corpo.trim()) return setErro("Preencha nome, assunto e corpo de texto.");
    if (d.tipos.length === 0) return setErro("Selecione pelo menos um tipo de relatório.");
    if (d.tipos.includes("cobranca_pendencias") && !d.corpo.includes(MARCADOR_LISTA_PENDENCIAS))
      return setErro(`O modelo de cobrança de pendências precisa do campo ${MARCADOR_LISTA_PENDENCIAS} no corpo (cabeçalho antes, rodapé depois).`);
    setErro("");
    onSalvar({ ...d, destinatariosSugeridos: destinatariosTexto.split(/[;,\s]+/).map((e) => e.trim().toLowerCase()).filter(Boolean) });
  }

  const campo = "w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm";
  return (
    <div className="p-5 space-y-4">
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="text-xs text-muted-foreground space-y-1">
          Nome do modelo
          <input value={d.nome} onChange={(e) => setD({ ...d, nome: e.target.value })} className={campo} />
        </label>
        <label className="text-xs text-muted-foreground space-y-1">
          Destinatários sugeridos (separe por vírgula)
          <input value={destinatariosTexto} onChange={(e) => setDestinatariosTexto(e.target.value)} placeholder="Digite" className={campo} />
        </label>
      </div>
      <label className="block text-xs text-muted-foreground space-y-1">
        Assunto
        <input value={d.assunto} onChange={(e) => setD({ ...d, assunto: e.target.value })} placeholder="Digite" className={campo} />
      </label>
      <label className="block text-xs text-muted-foreground space-y-1">
        Corpo de texto
        <textarea value={d.corpo} onChange={(e) => setD({ ...d, corpo: e.target.value })} rows={8} placeholder="Digite" className={campo} />
      </label>
      {d.tipos.includes("cobranca_pendencias") && (
        <p className="text-xs text-muted-foreground">
          Cobrança de pendências: escreva o cabeçalho antes de {MARCADOR_LISTA_PENDENCIAS} e o rodapé depois. O sistema insere ali a lista de pendências do destinatário
          (beneficiário, ação, prazo, situação, consequência e link). Campos: {CAMPOS_VARIAVEIS_COBRANCA.join(", ")}.
        </p>
      )}
      <fieldset className="space-y-2">
        <legend className="text-xs text-muted-foreground">Tipos de relatório (e modelo padrão do tipo)</legend>
        <div className="grid sm:grid-cols-2 gap-1.5 text-sm">
          {TIPOS.map((t) => (
            <div key={t} className="flex items-center gap-2">
              <label className="inline-flex items-center gap-2 flex-1">
                <input type="checkbox" checked={d.tipos.includes(t)} onChange={() => alternarTipo(t)} />
                {TIPOS_RELATORIO_EMAIL[t].rotulo}
              </label>
              {d.tipos.includes(t) && (
                <label className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <input type="checkbox" checked={d.padraoPara.includes(t)} onChange={() => alternarPadrao(t)} /> padrão
                </label>
              )}
            </div>
          ))}
        </div>
      </fieldset>
      <label className="inline-flex items-center gap-2 text-sm">
        <input type="checkbox" checked={d.ativo} onChange={(e) => setD({ ...d, ativo: e.target.checked })} /> Modelo ativo
      </label>
      {erro && <p className="text-sm text-destructive" role="alert">{erro}</p>}
      <div className="flex justify-end gap-3">
        {onCancelar && (
          <button type="button" onClick={onCancelar} className="rounded-lg border border-border px-5 py-2.5 text-sm font-medium">
            Cancelar
          </button>
        )}
        <button type="button" onClick={salvar} className="rounded-lg bg-primary text-primary-foreground px-8 py-2.5 text-sm font-medium">
          Salvar
        </button>
      </div>
    </div>
  );
}
