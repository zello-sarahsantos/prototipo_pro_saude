import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Clock } from "lucide-react";
import { beneficiariosPagamento, formatCurrency, servidoresList } from "@/lib/mock-data";
import { StatusBadge } from "@/components/StatusBadge";
import { CobrancaFicha } from "@/components/CobrancaFicha";
import { HistoricoAvisosPendencia } from "@/components/HistoricoAvisosPendencia";
import {
  ROTULO_SITUACAO_PRAZO,
  ROTULO_TIPO_PENDENCIA,
  destinatarioServidor,
  diaLocal,
  formatarDia,
  pendenciasDoDestinatario,
  situacaoDoPrazo,
  type PendenciaNotificavel,
} from "@/lib/notificacoes-pendencias";

/** Matrícula fictícia do titular do cenário de pagamento (Portal da demonstração). */
export const MATRICULA_FICHA_PAGAMENTO = "50001";

const abas = ["Dados", "Documentação"] as const;

const tomPrazo = {
  a_vencer: "text-status-analise-fg",
  vence_hoje: "text-status-pendente-fg",
  vencida: "text-status-rejeitado-fg",
  sem_prazo: "text-muted-foreground",
} as const;

/**
 * Fase 4 (HU02) — ficha do servidor do cenário do Módulo de Pagamento (Carlos Eduardo Ramos), aberta por
 * `/admin/servidores/50001`. Cenário isolado do cadastro de referência: só "Dados" e "Documentação"
 * (pendências cobráveis com última notificação e "Enviar cobrança por e-mail").
 */
export function FichaServidorPagamento() {
  const [aba, setAba] = useState<(typeof abas)[number]>("Documentação");
  const [pendencias, setPendencias] = useState<PendenciaNotificavel[]>([]);
  const [versao, setVersao] = useState(0);
  const titular = beneficiariosPagamento.find((b) => b.parentesco === "Titular")!;
  const cadastro = servidoresList.find((s) => s.matricula === MATRICULA_FICHA_PAGAMENTO);
  const hoje = diaLocal(new Date());

  useEffect(() => {
    setPendencias(pendenciasDoDestinatario(destinatarioServidor(titular.nome).id, hoje));
  }, [versao, titular.nome, hoje]);

  return (
    <div className="p-4 sm:p-8 max-w-6xl mx-auto space-y-6">
      <Link to="/admin/servidores" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Voltar
      </Link>

      <header className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{titular.nome}</h1>
          <p className="text-sm text-muted-foreground">
            Matrícula {MATRICULA_FICHA_PAGAMENTO} • {titular.operadora}
          </p>
        </div>
        <StatusBadge status="ativo" label="Ativo" />
      </header>

      <div className="border-b border-border flex gap-1 overflow-x-auto">
        {abas.map((t) => (
          <button
            key={t}
            onClick={() => setAba(t)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition ${aba === t ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
          >
            {t}
          </button>
        ))}
      </div>

      {aba === "Dados" && (
        <div className="space-y-4">
          <dl className="bg-card rounded-xl border border-border p-5 grid sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
            {[
              ["Matrícula", MATRICULA_FICHA_PAGAMENTO],
              ["CPF", titular.cpf ?? "—"],
              ["E-mail", titular.email ?? "—"],
              ["Telefone", cadastro?.telefone ?? "—"],
              ["Cargo", cadastro?.cargo ?? "—"],
              ["Operadora", titular.operadora],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="bg-card rounded-xl border border-border overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="text-left px-4 py-2">Beneficiário</th>
                  <th className="text-left px-4 py-2">Parentesco</th>
                  <th className="text-left px-4 py-2">Operadora</th>
                  <th className="text-right px-4 py-2">Valor cadastrado</th>
                  <th className="text-left px-4 py-2">Comprovação</th>
                </tr>
              </thead>
              <tbody>
                {beneficiariosPagamento.map((b) => (
                  <tr key={b.id} className="border-t border-border">
                    <td className="px-4 py-2 font-medium">{b.nome}</td>
                    <td className="px-4 py-2">{b.parentesco}</td>
                    <td className="px-4 py-2">{b.operadora}</td>
                    <td className="px-4 py-2 text-right">{formatCurrency(b.valorCadastrado)}</td>
                    <td className="px-4 py-2 text-muted-foreground">{b.associacao ? `Pela ${b.associacao.toUpperCase()}` : "Individual"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {aba === "Documentação" && (
        <div className="space-y-4">
          <CobrancaFicha pendencias={pendencias} onEnviado={() => setVersao((v) => v + 1)} />
          {pendencias.length === 0 ? (
            <p className="bg-card rounded-xl border border-border px-4 py-6 text-sm text-muted-foreground text-center">Nenhuma pendência em aberto.</p>
          ) : (
            <ul className="bg-card rounded-xl border border-border divide-y divide-border">
              {pendencias.map((p) => {
                const situacao = situacaoDoPrazo(p.prazo, hoje);
                return (
                  <li key={p.id} className="px-4 py-3 space-y-1">
                    <p className="text-sm font-medium">{ROTULO_TIPO_PENDENCIA[p.tipo]}</p>
                    <p className="text-xs text-muted-foreground">
                      {p.beneficiario} · {p.acao}
                    </p>
                    <p className={`text-xs inline-flex items-center gap-1 ${tomPrazo[situacao]}`}>
                      <Clock className="h-3 w-3" /> {p.prazo ? `${formatarDia(p.prazo)} · ${ROTULO_SITUACAO_PRAZO[situacao]}` : ROTULO_SITUACAO_PRAZO[situacao]}
                    </p>
                    <HistoricoAvisosPendencia pendenciaId={p.id} versao={versao} />
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
