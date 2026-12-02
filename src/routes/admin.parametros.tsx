import { createFileRoute } from "@tanstack/react-router";
import { PendencyBanner } from "@/components/PendencyBanner";
import { History, ShieldAlert, X } from "lucide-react";
import { useAdminRole } from "@/lib/use-admin-role";
import { useState } from "react";
import { getConfiguracaoEmail, salvarConfiguracaoEmail } from "@/lib/email-relatorios";
import { gerenteReferencia } from "@/lib/mock-data";
import {
  LIMITE_TENTATIVAS_ENTREGA,
  ROTULO_PARAMETRO_REGUA,
  ROTULO_TIPO_PENDENCIA,
  TIPOS_PENDENCIA_NOTIFICAVEL,
  alterarRegua,
  getHistoricoRegua,
  getRegua,
  type ParametrosRegua,
  type TipoPendenciaNotificavel,
} from "@/lib/notificacoes-pendencias";

export const Route = createFileRoute("/admin/parametros")({
  component: Parametros,
});

type Param = {
  id: string;
  nome: string;
  valor: string;
  definido: boolean;
  descricao: string;
};

const initialParams: Param[] = [
  { id: "teto", nome: "Teto máximo de reembolso por família", valor: "R$ 4.000,00", definido: true, descricao: "Valor máximo do ressarcimento por grupo familiar. O teto limita o valor ressarcido, e não o valor do plano." },
  { id: "perc", nome: "Percentual de reembolso", valor: "90%", definido: true, descricao: "Percentual aplicado sobre o valor elegível: mín(percentual × valor elegível; teto)." },
  { id: "idadeFilho", nome: "Limite de idade — filhos", valor: "21 / 24 anos", definido: true, descricao: "Idade máxima para filho(a) permanecer como dependente (24 anos se cursando graduação)." },
  { id: "idadeEnteado", nome: "Limite de idade — enteados", valor: "21 / 24 anos", definido: true, descricao: "Idade máxima para enteado(a) permanecer como dependente (24 anos se cursando graduação; exige IRPF)." },
];

const initialHistorico = [
  { quem: "Erandir L.", quando: "15/03/2026 14:22", o: "Teto familiar", de: "R$ 3.500,00", para: "R$ 4.000,00", justificativa: "Reajuste aprovado em reunião de 14/03/2026." },
  { quem: "Rebeca M.", quando: "02/01/2026 09:10", o: "Percentual", de: "85%", para: "90%", justificativa: "Adequação ao normativo interno DG-002/2026." },
];

function Parametros() {
  const role = useAdminRole(null);
  const isGerencia = role === "gerencia";
  const [params, setParams] = useState(initialParams);
  const [historico, setHistorico] = useState(initialHistorico);
  const [editando, setEditando] = useState<Param | null>(null);
  const [novoValor, setNovoValor] = useState("");
  const [justificativa, setJustificativa] = useState("");
  const [erro, setErro] = useState("");

  if (role === null) return null; // perfil ainda desconhecido (SSR/hidratação): não exibe conteúdo restrito nem a tela de acesso negado
  if (!isGerencia) {
    return (
      <div className="p-4 sm:p-8 max-w-3xl mx-auto">
        <div className="bg-card border border-border rounded-2xl p-6 shadow-card">
          <ShieldAlert className="h-10 w-10 text-destructive mb-3" />
          <h1 className="text-xl font-bold">Acesso restrito à Gerência GERDAB</h1>
          <p className="text-sm text-muted-foreground mt-2">
            Parâmetros como teto máximo, percentual de reembolso e regras de inativação podem afetar toda a base de beneficiários.
          </p>
        </div>
      </div>
    );
  }

  function abrirEdicao(p: Param) {
    setEditando(p);
    setNovoValor(p.definido ? p.valor : "");
    setJustificativa("");
    setErro("");
  }

  function confirmarEdicao() {
    if (!novoValor.trim()) { setErro("Informe o novo valor."); return; }
    if (!justificativa.trim()) { setErro("Justificativa é obrigatória."); return; }

    const agora = new Date().toLocaleDateString("pt-BR", {
      day: "2-digit", month: "2-digit", year: "numeric",
      hour: "2-digit", minute: "2-digit",
    }).replace(",", "");

    setHistorico([
      { quem: "Erandir L.", quando: agora, o: editando!.nome, de: editando!.valor, para: novoValor, justificativa },
      ...historico,
    ]);
    setParams(params.map((p) =>
      p.id === editando!.id ? { ...p, valor: novoValor, definido: true } : p
    ));
    setEditando(null);
  }

  return (
    <div className="p-4 sm:p-8 max-w-5xl mx-auto space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Parâmetros do Sistema</h1>
        <p className="text-sm text-muted-foreground">Configurações gerais — visíveis apenas para a Gerência GERDAB.</p>
      </header>

      <div className="bg-card rounded-xl border border-border shadow-card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="text-left px-5 py-3">Parâmetro</th>
              <th className="text-left px-5 py-3">Valor atual</th>
              <th className="text-right px-5 py-3">Ação</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {params.map((p) => (
              <tr key={p.id}>
                <td className="px-5 py-4">
                  <p className="font-medium">{p.nome}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{p.descricao}</p>
                </td>
                <td className={`px-5 py-4 font-mono ${p.definido ? "" : "text-warning italic"}`}>{p.valor}</td>
                <td className="px-5 py-4 text-right">
                  <button
                    onClick={() => abrirEdicao(p)}
                    className="text-sm text-primary font-medium hover:underline"
                  >
                    Editar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <EmailInstitucional
        onRegistrar={(o, de, para, justificativaAlteracao) => {
          const agora = new Date().toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).replace(",", "");
          setHistorico((h) => [{ quem: "Erandir L.", quando: agora, o, de, para, justificativa: justificativaAlteracao }, ...h]);
        }}
      />

      <ReguaLembretes
        onRegistrar={(o, de, para, justificativaAlteracao) => {
          const agora = new Date().toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).replace(",", "");
          setHistorico((h) => [{ quem: gerenteReferencia, quando: agora, o, de, para, justificativa: justificativaAlteracao }, ...h]);
        }}
      />

      <section className="bg-card rounded-xl border border-border shadow-card">
        <header className="px-5 py-4 border-b border-border flex items-center gap-2">
          <History className="h-4 w-4" />
          <h2 className="font-semibold text-sm">Histórico de alterações</h2>
        </header>
        <ul className="divide-y divide-border text-sm">
          {historico.map((h, i) => (
            <li key={i} className="px-5 py-3">
              <p>
                <strong>{h.quem}</strong> alterou <strong>{h.o}</strong>:{" "}
                <span className="text-muted-foreground line-through">{h.de}</span>{" "}
                → <span className="text-success font-medium">{h.para}</span>
              </p>
              {h.justificativa && (
                <p className="text-xs text-muted-foreground italic mt-0.5">"{h.justificativa}"</p>
              )}
              <p className="text-xs text-muted-foreground">{h.quando}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* Fix #8 — Modal de edição com novo valor + justificativa obrigatória */}
      {editando && (
        <div className="fixed inset-0 bg-foreground/30 flex items-center justify-center p-4 z-50">
          <div className="bg-card rounded-2xl shadow-elevated max-w-sm w-full">
            <header className="px-6 py-4 border-b border-border flex justify-between items-center">
              <div>
                <h2 className="font-semibold">Editar parâmetro</h2>
                <p className="text-xs text-muted-foreground">{editando.nome}</p>
              </div>
              <button onClick={() => setEditando(null)} className="p-1 hover:bg-muted rounded-md">
                <X className="h-4 w-4" />
              </button>
            </header>
            <div className="p-6 space-y-4 text-sm">
              <div className="bg-muted/50 rounded-lg px-4 py-2 flex justify-between text-xs">
                <span className="text-muted-foreground">Valor atual</span>
                <span className="font-mono font-medium">{editando.valor}</span>
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Novo valor *</label>
                <input
                  value={novoValor}
                  onChange={(e) => setNovoValor(e.target.value)}
                  placeholder={editando.id === "perc" ? "Ex: 92%" : "Ex: R$ 4.500,00"}
                  className="w-full border border-input rounded-md px-3 py-2 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Justificativa *</label>
                <textarea
                  value={justificativa}
                  onChange={(e) => setJustificativa(e.target.value)}
                  rows={3}
                  placeholder="Ex: Reajuste aprovado em reunião do dia..."
                  className="w-full border border-input rounded-md px-3 py-2 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              {erro && <p className="text-xs text-destructive">{erro}</p>}
            </div>
            <footer className="px-6 py-4 border-t border-border flex justify-end gap-2">
              <button onClick={() => setEditando(null)} className="text-sm border border-border rounded-md px-4 py-2 hover:bg-muted">
                Cancelar
              </button>
              <button
                onClick={confirmarEdicao}
                className="text-sm bg-primary text-primary-foreground rounded-md px-4 py-2"
              >
                Confirmar alteração
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}


/**
 * Fase 3 (HU01, RF006) — e-mail institucional do envio de relatórios, mantido SÓ pela Gerência:
 * remetente fixo (só exibido), domínios autorizados para destinatários e limite do anexo. Toda alteração
 * exige justificativa e entra no "Histórico de alterações" da tela. Os modelos de e-mail ficam em
 * Configurações (Analista e Gerência).
 */
function EmailInstitucional({ onRegistrar }: { onRegistrar: (parametro: string, de: string, para: string, justificativa: string) => void }) {
  const [config, setConfig] = useState(() => getConfiguracaoEmail());
  const [novoDominio, setNovoDominio] = useState("");
  const [limite, setLimite] = useState(String(config.limiteAnexoMb));
  const [justificativa, setJustificativa] = useState("");
  const [erro, setErro] = useState("");

  function aplicar(patch: { dominiosAutorizados?: string[]; limiteAnexoMb?: number }, parametro: string, de: string, para: string) {
    if (!justificativa.trim()) return setErro("Informe a justificativa da alteração.");
    salvarConfiguracaoEmail("gerencia", patch);
    onRegistrar(parametro, de, para, justificativa.trim());
    setConfig(getConfiguracaoEmail());
    setJustificativa("");
    setErro("");
  }

  function adicionar() {
    const d = novoDominio.trim().toLowerCase().replace(/^@/, "");
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)) return setErro("Domínio inválido (ex.: detran.df.gov.br).");
    if (config.dominiosAutorizados.includes(d)) return setErro("Domínio já autorizado.");
    aplicar({ dominiosAutorizados: [...config.dominiosAutorizados, d] }, "Domínios autorizados (e-mail)", config.dominiosAutorizados.join(", "), [...config.dominiosAutorizados, d].join(", "));
    setNovoDominio("");
  }

  return (
    <section className="bg-card rounded-xl border border-border shadow-card">
      <header className="px-5 py-4 border-b border-border">
        <h2 className="font-semibold text-sm">E-mail institucional — envio de relatórios</h2>
        <p className="text-xs text-muted-foreground">Somente a Gerência. Os modelos de e-mail ficam em Configurações (Analista e Gerência). Dados demonstrativos.</p>
      </header>
      <div className="p-5 space-y-4 text-sm">
        <p>
          <span className="text-muted-foreground">Remetente (fixo, não editável):</span> <span className="font-mono">{config.remetente}</span>
        </p>
        <div className="space-y-2">
          <p className="text-muted-foreground">Domínios autorizados para destinatários</p>
          <ul className="flex flex-wrap gap-2">
            {config.dominiosAutorizados.map((d) => (
              <li key={d} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 font-mono text-xs">
                {d}
                <button
                  type="button"
                  aria-label={`Remover ${d}`}
                  disabled={config.dominiosAutorizados.length === 1}
                  onClick={() => {
                    const restantes = config.dominiosAutorizados.filter((x) => x !== d);
                    aplicar({ dominiosAutorizados: restantes }, "Domínios autorizados (e-mail)", config.dominiosAutorizados.join(", "), restantes.join(", "));
                  }}
                  className="text-muted-foreground hover:text-destructive disabled:opacity-40"
                >
                  <X className="h-3 w-3" />
                </button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <input value={novoDominio} onChange={(e) => setNovoDominio(e.target.value)} placeholder="novo.dominio.gov.br" aria-label="Novo domínio autorizado" className="border border-input rounded-md px-3 py-2 text-sm bg-background" />
            <button type="button" onClick={adicionar} className="border border-border rounded-md px-3 py-2 text-sm font-medium hover:bg-muted">Adicionar domínio</button>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-muted-foreground space-y-1">
            Limite do anexo (MB)
            <input type="number" min={1} value={limite} onChange={(e) => setLimite(e.target.value)} className="block w-28 border border-input rounded-md px-3 py-2 text-sm bg-background text-foreground" />
          </label>
          <button
            type="button"
            onClick={() => {
              const n = Number(limite);
              if (!Number.isFinite(n) || n <= 0) return setErro("Informe um limite válido.");
              aplicar({ limiteAnexoMb: n }, "Limite do anexo (e-mail)", `${config.limiteAnexoMb} MB`, `${n} MB`);
            }}
            className="border border-border rounded-md px-3 py-2 text-sm font-medium hover:bg-muted"
          >
            Salvar limite
          </button>
        </div>
        <label className="block text-muted-foreground space-y-1">
          Justificativa da alteração *
          <input value={justificativa} onChange={(e) => setJustificativa(e.target.value)} className="w-full border border-input rounded-md px-3 py-2 text-sm bg-background text-foreground" />
        </label>
        {erro && <p className="text-destructive text-xs" role="alert">{erro}</p>}
      </div>
    </section>
  );
}


/**
 * Fase 4 (HU02, RN005 e RF008) — régua de lembretes da cobrança por e-mail, por tipo de pendência, mantida
 * SÓ pela Gerência. Valores iniciais demonstrativos (a GERDAB informa os definitivos). Toda alteração exige
 * justificativa, fica gravada no histórico da régua e aparece no "Histórico de alterações" da tela. O texto
 * do e-mail é o modelo "Cobrança de pendências" em Configurações › E-mails (Analista e Gerência).
 */
function ReguaLembretes({ onRegistrar }: { onRegistrar: (parametro: string, de: string, para: string, justificativa: string) => void }) {
  const [tipo, setTipo] = useState<TipoPendenciaNotificavel>("conferencia_pendente");
  const [valores, setValores] = useState<ParametrosRegua>(() => getRegua("conferencia_pendente"));
  const [justificativa, setJustificativa] = useState("");
  const [erro, setErro] = useState("");
  const [historico, setHistorico] = useState(() => getHistoricoRegua());

  function trocarTipo(t: TipoPendenciaNotificavel) {
    setTipo(t);
    setValores(getRegua(t));
    setErro("");
  }

  function salvar() {
    try {
      const mudancas = alterarRegua("gerencia", gerenteReferencia, tipo, valores, justificativa);
      if (mudancas.length === 0) return setErro("Nenhum valor foi alterado.");
      for (const m of mudancas) onRegistrar(`Régua — ${ROTULO_TIPO_PENDENCIA[tipo]}: ${ROTULO_PARAMETRO_REGUA[m.parametro]}`, String(m.de), String(m.para), m.justificativa);
      setHistorico(getHistoricoRegua());
      setJustificativa("");
      setErro("");
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível salvar.");
    }
  }

  const campo = "block w-24 border border-input rounded-md px-3 py-2 text-sm bg-background text-foreground";
  return (
    <section className="bg-card rounded-xl border border-border shadow-card" aria-labelledby="titulo-regua">
      <header className="px-5 py-4 border-b border-border">
        <h2 id="titulo-regua" className="font-semibold text-sm">Régua de lembretes — cobrança de pendências por e-mail</h2>
        <p className="text-xs text-muted-foreground">
          Somente a Gerência, por tipo de pendência. Aviso na abertura e no vencimento sempre; lembrete antes do prazo, pós-prazo e frequência sem prazo conforme os
          valores abaixo. Valores iniciais demonstrativos. O texto do e-mail fica em Configurações › E-mails (modelo "Cobrança de pendências").
        </p>
      </header>
      <div className="p-5 space-y-4 text-sm">
        <label className="block text-muted-foreground space-y-1">
          Tipo de pendência
          <select value={tipo} onChange={(e) => trocarTipo(e.target.value as TipoPendenciaNotificavel)} className="block w-full sm:w-auto border border-input rounded-md px-3 py-2 text-sm bg-background text-foreground">
            {TIPOS_PENDENCIA_NOTIFICAVEL.map((t) => (
              <option key={t} value={t}>{ROTULO_TIPO_PENDENCIA[t]}</option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-4">
          {(Object.keys(ROTULO_PARAMETRO_REGUA) as (keyof ParametrosRegua)[]).map((k) => (
            <label key={k} className="text-muted-foreground space-y-1 max-w-[11rem]">
              <span className="block text-xs">{ROTULO_PARAMETRO_REGUA[k]}</span>
              <input type="number" min={k === "diasAntes" ? 0 : 1} value={valores[k]} onChange={(e) => setValores({ ...valores, [k]: Number(e.target.value) })} className={campo} aria-label={ROTULO_PARAMETRO_REGUA[k]} />
            </label>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">Falha de entrega: nova tentativa no ciclo seguinte, até {LIMITE_TENTATIVAS_ENTREGA} tentativas; depois, a pendência fica como "Falha de notificação".</p>
        <label className="block text-muted-foreground space-y-1">
          Justificativa da alteração *
          <input value={justificativa} onChange={(e) => setJustificativa(e.target.value)} className="w-full border border-input rounded-md px-3 py-2 text-sm bg-background text-foreground" />
        </label>
        {erro && <p className="text-destructive text-xs" role="alert">{erro}</p>}
        <div className="flex justify-end">
          <button type="button" onClick={salvar} className="bg-primary text-primary-foreground rounded-md px-4 py-2 text-sm font-medium">Salvar régua</button>
        </div>
        {historico.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Alterações da régua</p>
            <ul className="divide-y divide-border text-xs">
              {[...historico].reverse().map((h, i) => (
                <li key={i} className="py-1.5">
                  {new Date(h.dataHora).toLocaleString("pt-BR")} · <strong>{h.usuario}</strong> · {ROTULO_TIPO_PENDENCIA[h.tipo]} · {ROTULO_PARAMETRO_REGUA[h.parametro]}: {h.de} → {h.para}
                  <span className="text-muted-foreground italic"> “{h.justificativa}”</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
