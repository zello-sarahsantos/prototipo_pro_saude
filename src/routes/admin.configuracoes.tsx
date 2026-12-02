import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { ArrowLeftSquare, ChevronDown, PlusCircle, ShieldAlert, Trash2 } from "lucide-react";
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
  getConfiguracaoEmail,
  acoesDoEvento,
  getModelosEmail,
  modeloJaUsado,
  versaoDepoisDoEvento,
  type ConteudoModeloEmail,
  type ModeloEmail,
  type TipoRelatorioEmail,
} from "@/lib/email-relatorios";
import { CartaoSanfona } from "@/components/ui-gerdab/CartaoSanfona";
import { AbasLargas } from "@/components/ui-gerdab/AbasLargas";
import { CampoContornado, controleContornado } from "@/components/ui-gerdab/CampoContornado";
import { HistoricoLinhaTempo } from "@/components/ui-gerdab/HistoricoLinhaTempo";
import { Popover } from "@/components/ui-gerdab/Popover";
import { ComparacaoVersoes } from "@/components/ui-gerdab/ComparacaoVersoes";
import { EmailsEnviados } from "@/components/configuracoes/EmailsEnviados";
import { HistoricoAlteracoesModelos } from "@/components/configuracoes/HistoricoAlteracoesModelos";

export const Route = createFileRoute("/admin/configuracoes")({
  component: Configuracoes,
});

const TIPOS = Object.keys(TIPOS_RELATORIO_EMAIL) as TipoRelatorioEmail[];
const ID_RASCUNHO = "__novo__";
const RASCUNHO: ConteudoModeloEmail = { nome: "Nome do novo modelo", tipos: [], destinatariosSugeridos: [], assunto: "", corpo: "", padraoPara: [], ativo: true };

/**
 * Configurações › E-mails (Fase 3 / ajustes da Fase 4) no layout da referência "Configurações › Emails":
 * abas no topo ("E-mails" | "E-mails enviados" | "Histórico de alterações"), "Criar novo" + "Buscar"/"Procurar", modelos em
 * sanfona com chip "Editar" e, no modelo aberto, abas "Corpo de texto" e "Histórico" ("Histórico do
 * email"). Analista e Gerência mantêm os modelos; toda alteração fica no histórico com a versão anterior.
 */
function Configuracoes() {
  const role = useAdminRole(null);
  const [versao, setVersao] = useState(0);
  const [busca, setBusca] = useState("");
  const [termo, setTermo] = useState("");
  const [abertoId, setAbertoId] = useState<string | null>(null);
  const [rascunho, setRascunho] = useState<ConteudoModeloEmail | null>(null);
  const [aba, setAba] = useState<"emails" | "enviados" | "historico">("emails");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const modelos = useMemo(() => (role ? getModelosEmail() : []), [versao, role]);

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
  const filtrados = modelos.filter((m) => !termo.trim() || m.nome.toLowerCase().includes(termo.trim().toLowerCase()));
  const recarregar = () => setVersao((v) => v + 1);

  return (
    <div className="p-4 sm:p-8 max-w-6xl mx-auto space-y-5">
      <header className="flex items-center gap-3">
        <Link to="/admin/dashboard" aria-label="Voltar" className="text-primary">
          <ArrowLeftSquare className="h-7 w-7" />
        </Link>
        <h1 className="text-2xl font-semibold text-muted-foreground">Configurações</h1>
      </header>

      <AbasLargas
        rotulo="Seções de configurações"
        abas={[
          { id: "emails", rotulo: "E-mails" },
          { id: "enviados", rotulo: "E-mails enviados" },
          { id: "historico", rotulo: "Histórico de alterações" },
        ]}
        ativa={aba}
        onTrocar={setAba}
        className="rounded-xl border border-border shadow-card overflow-hidden"
      />

      {aba === "enviados" && <EmailsEnviados />}
      {aba === "historico" && <HistoricoAlteracoesModelos />}
      {aba === "emails" && (
      <>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => {
            setRascunho({ ...RASCUNHO });
            setAbertoId(ID_RASCUNHO);
          }}
          className="inline-flex items-center gap-2 rounded-lg border border-primary bg-card px-4 py-2.5 text-sm font-medium text-primary hover:bg-primary/5"
        >
          <PlusCircle className="h-4 w-4" /> Criar novo
        </button>
        <form
          className="ml-auto flex w-full sm:w-auto gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setTermo(busca);
          }}
        >
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar" aria-label="Buscar" className="flex-1 sm:w-80 rounded-lg border border-input bg-card px-3 py-2.5 text-sm" />
          <button type="submit" className="rounded-lg bg-primary text-primary-foreground px-6 py-2.5 text-sm font-medium">
            Procurar
          </button>
        </form>
      </div>

      <div className="space-y-3">
        {rascunho && (
          <CartaoSanfona
            titulo={rascunho.nome}
            aberto={abertoId === ID_RASCUNHO}
            onAlternar={() => setAbertoId((a) => (a === ID_RASCUNHO ? null : ID_RASCUNHO))}
            onRenomear={(nome) => setRascunho((r) => (r ? { ...r, nome } : r))}
            renomeando
          >
            <ConteudoModelo
              key="rascunho"
              dados={rascunho}
              usado={false}
              onSalvar={(d) => {
                const m = criarModeloEmail({ ...d, nome: rascunho.nome }, usuario, perfil);
                setRascunho(null);
                setAbertoId(m.id);
                recarregar();
              }}
              onExcluir={() => {
                setRascunho(null);
                setAbertoId(null);
              }}
            />
          </CartaoSanfona>
        )}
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
        {filtrados.length === 0 && !rascunho && <p className="text-sm text-muted-foreground text-center py-6">Nenhum modelo encontrado.</p>}
      </div>
      </>
      )}
    </div>
  );
}

function ItemModelo({ modelo, aberto, onAlternar, usuario, perfil, onMudou }: { modelo: ModeloEmail; aberto: boolean; onAlternar: () => void; usuario: string; perfil: string; onMudou: () => void }) {
  const [aba, setAba] = useState<"corpo" | "historico">("corpo");
  const [visao, setVisao] = useState<"conteudo" | "alteracao">("conteudo");
  const usado = modeloJaUsado(modelo.id);
  const conteudo = (m: ModeloEmail): ConteudoModeloEmail => ({ nome: m.nome, tipos: m.tipos, destinatariosSugeridos: m.destinatariosSugeridos, assunto: m.assunto, corpo: m.corpo, padraoPara: m.padraoPara, ativo: m.ativo });
  return (
    <CartaoSanfona
      titulo={modelo.nome}
      aberto={aberto}
      onAlternar={onAlternar}
      onEditar={() => {
        setAba("corpo");
        if (!aberto) onAlternar();
      }}
      onRenomear={(nome) => {
        alterarModeloEmail(modelo.id, { ...conteudo(modelo), nome }, usuario, perfil);
        onMudou();
      }}
      extraTitulo={!modelo.ativo ? <span className="text-xs text-muted-foreground">Inativo</span> : undefined}
    >
      <AbasLargas
        abas={[
          { id: "corpo", rotulo: "Corpo de texto" },
          { id: "historico", rotulo: "Histórico" },
        ]}
        ativa={aba}
        onTrocar={setAba}
      />
      {aba === "corpo" ? (
        <ConteudoModelo
          dados={conteudo(modelo)}
          usado={usado}
          onSalvar={(d) => {
            alterarModeloEmail(modelo.id, { ...d, nome: modelo.nome }, usuario, perfil);
            onMudou();
          }}
          onExcluir={() => {
            excluirModeloEmail(modelo.id, usuario, perfil);
            onMudou();
          }}
        />
      ) : (
        <div className="p-5">
          <HistoricoLinhaTempo
            titulo="Histórico do email"
            vazio={visao === "conteudo" ? "Nenhuma alteração de assunto ou corpo de texto." : "Nenhuma alteração."}
            cabecalhoExtra={
              <div className="inline-flex rounded-md border border-primary/30 bg-card p-0.5 text-xs" role="group" aria-label="Visão do histórico">
                {(
                  [
                    ["conteudo", "Corpo de texto"],
                    ["alteracao", "Alterações"],
                  ] as const
                ).map(([v, r]) => (
                  <button key={v} type="button" aria-pressed={visao === v} onClick={() => setVisao(v)} className={`rounded px-2.5 py-1 font-medium ${visao === v ? "bg-primary text-primary-foreground" : "text-primary hover:bg-primary/10"}`}>
                    {r}
                  </button>
                ))}
              </div>
            }
            itens={modelo.historico.flatMap((h, i) => {
              const acoes = acoesDoEvento(h).filter((a) => a.categoria === visao);
              if (acoes.length === 0) return [];
              const conteudoAnterior = h.versaoAnterior ? { assunto: h.versaoAnterior.assunto, corpo: h.versaoAnterior.corpo, versao: h.versaoAnterior.versao } : undefined;
              return [
                {
                  dataHora: h.dataHora,
                  usuario: h.usuario,
                  descricao: acoes.map((a) => a.acao).join(" · "),
                  rotuloDetalhe: visao === "conteudo" ? "Ver versão anterior" : "Ver detalhes",
                  detalhe:
                    visao === "conteudo" ? (
                      <>
                        <p>
                          {new Date(h.dataHora).toLocaleString("pt-BR")} · perfil {h.perfil}
                        </p>
                        <ComparacaoVersoes antes={conteudoAnterior} depois={versaoDepoisDoEvento(modelo, i)} />
                      </>
                    ) : (
                      <p>
                        {new Date(h.dataHora).toLocaleString("pt-BR")} · perfil {h.perfil}
                      </p>
                    ),
                },
              ];
            })}
          />
        </div>
      )}
    </CartaoSanfona>
  );
}

/** Seleção múltipla de tipos em lista suspensa (popover em portal — não é cortada pelo cartão em sanfona). */
function SeletorTipos({ valor, onChange }: { valor: TipoRelatorioEmail[]; onChange: (v: TipoRelatorioEmail[]) => void }) {
  const [aberto, setAberto] = useState(false);
  const ancora = useRef<HTMLButtonElement>(null);
  const nomes = valor.map((t) => TIPOS_RELATORIO_EMAIL[t].rotulo);
  const rotulo = nomes.length === 0 ? "Selecione" : nomes.length <= 2 ? nomes.join(", ") : `${nomes.length} selecionados`;
  const alternar = (t: TipoRelatorioEmail) => onChange(valor.includes(t) ? valor.filter((x) => x !== t) : [...valor, t]);
  return (
    <>
      <button ref={ancora} type="button" onClick={() => setAberto((v) => !v)} aria-expanded={aberto} aria-haspopup="listbox" className="inline-flex max-w-full items-center gap-2 rounded-md border border-input bg-card px-3 py-1.5 text-xs">
        <span className="text-muted-foreground shrink-0">Tipos de relatório:</span> <span className="font-medium truncate">{rotulo}</span> <ChevronDown className="h-3.5 w-3.5 shrink-0" />
      </button>
      <Popover ancora={ancora} aberto={aberto} onFechar={() => setAberto(false)}>
        <ul role="listbox" aria-multiselectable="true" aria-label="Tipos de relatório">
          {TIPOS.map((t) => (
            <li key={t}>
              <label className="flex items-center gap-2 rounded px-2 py-1.5 text-xs hover:bg-muted cursor-pointer">
                <input type="checkbox" checked={valor.includes(t)} onChange={() => alternar(t)} />
                {TIPOS_RELATORIO_EMAIL[t].rotulo}
              </label>
            </li>
          ))}
        </ul>
      </Popover>
    </>
  );
}

function Chave({ rotulo, ligado, onChange }: { rotulo: string; ligado: boolean; onChange: (v: boolean) => void }) {
  return (
    <span className="inline-flex items-center gap-2 text-xs">
      <button
        type="button"
        role="switch"
        aria-checked={ligado}
        aria-label={rotulo}
        onClick={() => onChange(!ligado)}
        className={`relative h-5 w-9 rounded-full transition ${ligado ? "bg-primary" : "bg-muted-foreground/30"}`}
      >
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-card shadow transition-all ${ligado ? "left-[18px]" : "left-0.5"}`} />
      </button>
      {rotulo}
    </span>
  );
}

/** Aba "Corpo de texto": Remetente | Destinatários, Assunto, Corpo (com "Inserir campo") e a linha discreta de tipos/chaves. */
function ConteudoModelo({ dados, usado, onSalvar, onExcluir }: { dados: ConteudoModeloEmail; usado: boolean; onSalvar: (d: ConteudoModeloEmail) => void; onExcluir: () => void }) {
  const [d, setD] = useState<ConteudoModeloEmail>(dados);
  const [destinatariosTexto, setDestinatariosTexto] = useState(dados.destinatariosSugeridos.join(", "));
  const [erro, setErro] = useState("");
  const [inserindo, setInserindo] = useState(false);
  const corpoRef = useRef<HTMLTextAreaElement>(null);
  const remetente = useMemo(() => getConfiguracaoEmail().remetente, []);
  const padrao = d.tipos.length > 0 && d.tipos.every((t) => d.padraoPara.includes(t));
  const campos: string[] = d.tipos.includes("cobranca_pendencias") ? [...CAMPOS_VARIAVEIS_COBRANCA] : [...CAMPOS_VARIAVEIS_EMAIL];

  function inserirCampo(c: string) {
    const el = corpoRef.current;
    const ini = el?.selectionStart ?? d.corpo.length;
    const fim = el?.selectionEnd ?? d.corpo.length;
    setD({ ...d, corpo: d.corpo.slice(0, ini) + c + d.corpo.slice(fim) });
    setInserindo(false);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(ini + c.length, ini + c.length);
    });
  }

  function salvar() {
    if (!d.assunto.trim() || !d.corpo.trim()) return setErro("Preencha assunto e corpo de texto.");
    if (d.tipos.length === 0) return setErro("Selecione pelo menos um tipo de relatório.");
    if (d.tipos.includes("cobranca_pendencias") && !d.corpo.includes(MARCADOR_LISTA_PENDENCIAS)) return setErro(`Inclua o campo ${MARCADOR_LISTA_PENDENCIAS} no corpo.`);
    setErro("");
    onSalvar({ ...d, destinatariosSugeridos: destinatariosTexto.split(/[;,\s]+/).map((e) => e.trim().toLowerCase()).filter(Boolean) });
  }

  return (
    <div className="p-5 space-y-5">
      <div className="grid sm:grid-cols-2 gap-4">
        <CampoContornado rotulo="Remetente">
          <p className={`${controleContornado} text-muted-foreground`}>{remetente}</p>
        </CampoContornado>
        <CampoContornado rotulo="Destinatários">
          <input value={destinatariosTexto} onChange={(e) => setDestinatariosTexto(e.target.value)} placeholder="Digite" aria-label="Destinatários" className={controleContornado} />
        </CampoContornado>
      </div>
      <CampoContornado rotulo="Assunto">
        <input value={d.assunto} onChange={(e) => setD({ ...d, assunto: e.target.value })} placeholder="Digite" aria-label="Assunto" className={controleContornado} />
      </CampoContornado>
      <div className="relative">
        <div className="absolute right-3 -top-3 z-10">
          <button type="button" onClick={() => setInserindo((v) => !v)} aria-expanded={inserindo} className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-0.5 text-xs text-primary hover:bg-muted">
            Inserir campo <ChevronDown className="h-3 w-3" />
          </button>
          {inserindo && (
            <ul className="absolute right-0 mt-1 w-48 rounded-lg border border-border bg-card p-1 shadow-elevated text-xs">
              {campos.map((c) => (
                <li key={c}>
                  <button type="button" onClick={() => inserirCampo(c)} className="w-full text-left rounded px-2 py-1.5 font-mono hover:bg-muted">
                    {c}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <CampoContornado rotulo="Corpo de texto">
          <textarea ref={corpoRef} value={d.corpo} onChange={(e) => setD({ ...d, corpo: e.target.value })} rows={10} placeholder="Digite" aria-label="Corpo de texto" className={`${controleContornado} resize-y`} />
        </CampoContornado>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <SeletorTipos valor={d.tipos} onChange={(tipos) => setD({ ...d, tipos, padraoPara: d.padraoPara.filter((t) => tipos.includes(t)) })} />
        <Chave rotulo="Modelo padrão do tipo" ligado={padrao} onChange={(v) => setD({ ...d, padraoPara: v ? [...d.tipos] : [] })} />
        <Chave rotulo="Ativo" ligado={d.ativo} onChange={(v) => setD({ ...d, ativo: v })} />
        {!usado && (
          <button type="button" onClick={onExcluir} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive">
            <Trash2 className="h-3.5 w-3.5" /> Excluir
          </button>
        )}
        <button type="button" onClick={salvar} className="ml-auto rounded-lg bg-primary text-primary-foreground px-12 py-2.5 text-sm font-medium">
          Salvar
        </button>
      </div>
      {erro && (
        <p className="text-sm text-destructive text-right" role="alert">
          {erro}
        </p>
      )}
    </div>
  );
}
