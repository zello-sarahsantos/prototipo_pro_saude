import { useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowLeftRight, Loader2, Settings, XCircle } from "lucide-react";
import { emailValido, type ModeloEmail } from "@/lib/email-relatorios";
import { CampoContornado, controleContornado } from "@/components/ui-gerdab/CampoContornado";
import { CamadaModal } from "@/components/ui-gerdab/CamadaModal";

/** Chips de e-mail com ícone de remover (Enter, vírgula ou ponto e vírgula adicionam). */
function ChipsEmail({ valores, onChange, sugestoes, rotulo, depois }: { valores: string[]; onChange: (v: string[]) => void; sugestoes: string[]; rotulo: string; depois?: ReactNode }) {
  const [texto, setTexto] = useState("");
  const listaId = useId();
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
  return (
    <div className="flex flex-wrap items-center gap-2 py-1">
      {valores.map((v) => (
        <span key={v} className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm ${emailValido(v) ? "border-primary/60 bg-primary/5" : "border-destructive/60 bg-destructive/5"}`}>
          {v}
          <button type="button" aria-label={`Remover ${v}`} onClick={() => onChange(valores.filter((x) => x !== v))} className="text-primary hover:text-foreground">
            <XCircle className="h-4 w-4" />
          </button>
        </span>
      ))}
      <input
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={onKey}
        onBlur={() => texto.trim() && adicionar(texto)}
        list={listaId}
        aria-label={rotulo}
        className="flex-1 min-w-[10rem] bg-transparent py-1 text-sm outline-none"
      />
      <datalist id={listaId}>
        {sugestoes.filter((s) => !valores.includes(s)).map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      {depois}
    </div>
  );
}

/**
 * Painel "Email" da tela de referência — casca visual comum ao envio de relatórios (Fase 3) e à
 * cobrança manual de pendências (Fase 4): cabeçalho "Email" / "Edite e envie o email" / "Voltar",
 * "Modelo salvo" com troca e engrenagem, Remetente, Destinatário (com "Cc"), Anexos (quando houver), Assunto, corpo, extras
 * opcionais e rodapé "Cancelar" / "Enviar". Envio sempre simulado (selo "Simulação").
 */
export function PainelEmail({
  modelos,
  modeloId,
  onTrocarModelo,
  remetente,
  destinatarios,
  onDestinatarios,
  copia,
  onCopia,
  sugestoes = [],
  assunto,
  onAssunto,
  mensagem,
  onMensagem,
  anexos,
  extras,
  erro,
  sucesso,
  enviando,
  rotuloEnviar = "Enviar",
  podeEnviar = true,
  onEnviar,
  onFechar,
}: {
  modelos: ModeloEmail[];
  modeloId?: string;
  onTrocarModelo: (m: ModeloEmail) => void;
  remetente: string;
  destinatarios: string[];
  onDestinatarios: (v: string[]) => void;
  copia: string[];
  onCopia: (v: string[]) => void;
  sugestoes?: string[];
  assunto: string;
  onAssunto: (v: string) => void;
  mensagem: string;
  onMensagem: (v: string) => void;
  /** Seção "Anexos" (envio de relatórios). Sem ela, a seção não aparece (cobrança de pendências). */
  anexos?: ReactNode;
  extras?: ReactNode;
  erro?: ReactNode;
  sucesso?: ReactNode;
  enviando?: boolean;
  rotuloEnviar?: string;
  podeEnviar?: boolean;
  onEnviar: () => void;
  onFechar: () => void;
}) {
  const [trocando, setTrocando] = useState(false);
  const [mostrarCc, setMostrarCc] = useState(copia.length > 0);
  const modeloAtual = modelos.find((m) => m.id === modeloId);

  return (
    <CamadaModal titulo="Email" onFechar={onFechar} alinharBaseNoCelular>
      <div className="bg-card text-foreground rounded-t-2xl sm:rounded-2xl shadow-elevated max-w-3xl w-full max-h-[94vh] overflow-y-auto">
        <header className="px-6 pt-5 pb-4 border-b border-border space-y-3">
          <div>
            <h2 id="titulo-painel-email" className="text-2xl font-semibold text-primary flex items-center gap-2">
              Email
              <span title="Envio simulado — nenhum e-mail sai do protótipo." className="rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 px-2 py-0.5 text-[10px] font-semibold">
                Simulação
              </span>
            </h2>
            <p className="text-muted-foreground">Edite e envie o email</p>
          </div>
          <button type="button" onClick={onFechar} className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium text-primary shadow-sm hover:bg-muted">
            <ArrowLeft className="h-4 w-4" /> Voltar
          </button>
        </header>

        {sucesso ? (
          <div className="p-6">{sucesso}</div>
        ) : (
          <div className="p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">Modelo salvo</p>
                <button
                  type="button"
                  onClick={() => setTrocando((v) => !v)}
                  disabled={modelos.length === 0}
                  aria-expanded={trocando}
                  className="inline-flex items-center gap-3 rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm font-medium disabled:opacity-60"
                >
                  {modeloAtual?.nome ?? "Sem modelo"} <ArrowLeftRight className="h-4 w-4" />
                </button>
                {trocando && (
                  <ul className="mt-1 rounded-lg border border-border bg-card divide-y divide-border text-sm shadow-card" role="listbox" aria-label="Modelos">
                    {modelos.map((m) => (
                      <li key={m.id}>
                        <button
                          type="button"
                          onClick={() => {
                            onTrocarModelo(m);
                            setTrocando(false);
                          }}
                          className={`w-full text-left px-3 py-2 hover:bg-muted ${m.id === modeloId ? "font-semibold text-primary" : ""}`}
                        >
                          {m.nome}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <Link to="/admin/configuracoes" aria-label="Modelos de e-mail" className="rounded-lg border border-border p-2.5 text-primary hover:bg-muted">
                <Settings className="h-5 w-5" />
              </Link>
            </div>

            <CampoContornado rotulo="Remetente">
              <p className={`${controleContornado} text-muted-foreground`}>{remetente}</p>
            </CampoContornado>

            <CampoContornado rotulo="Destinatário">
              <ChipsEmail
                valores={destinatarios}
                onChange={onDestinatarios}
                sugestoes={sugestoes}
                rotulo="Destinatário"
                depois={
                  !mostrarCc && (
                    <button type="button" onClick={() => setMostrarCc(true)} className="ml-auto text-xs font-medium text-primary hover:underline">
                      Cc
                    </button>
                  )
                }
              />
            </CampoContornado>
            {mostrarCc && (
              <CampoContornado rotulo="Cc">
                <ChipsEmail valores={copia} onChange={onCopia} sugestoes={sugestoes} rotulo="Cc" />
              </CampoContornado>
            )}

            {anexos}

            <CampoContornado rotulo="Assunto">
              <input value={assunto} onChange={(e) => onAssunto(e.target.value)} aria-label="Assunto" className={controleContornado} />
            </CampoContornado>
            <textarea value={mensagem} onChange={(e) => onMensagem(e.target.value)} rows={10} aria-label="Corpo do email" className="w-full rounded-lg border border-input bg-card px-3 py-2.5 text-sm outline-none focus:border-primary" />

            {extras}
            {erro}

            <div className="flex justify-end pt-1">
              <div className="grid grid-cols-2 gap-4 w-full sm:w-2/3">
                <button type="button" onClick={onFechar} className="rounded-lg border border-border bg-card py-2.5 text-sm font-medium text-primary hover:bg-muted">
                  Cancelar
                </button>
                <button type="button" onClick={onEnviar} disabled={enviando || !podeEnviar} className="rounded-lg bg-primary text-primary-foreground py-2.5 text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-60">
                  {enviando && <Loader2 className="h-4 w-4 animate-spin" />}
                  {rotuloEnviar}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </CamadaModal>
  );
}
