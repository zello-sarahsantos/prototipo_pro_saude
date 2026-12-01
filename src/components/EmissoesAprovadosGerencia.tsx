import { useMemo, useState } from "react";
import { FileOutput } from "lucide-react";
import { analistaReferencia, formatCompetencia, gerenteReferencia } from "@/lib/mock-data";
import { useAdminRole } from "@/lib/use-admin-role";
import { versaoDeSnapshot } from "@/lib/email-relatorios";
import {
  emitirAprovadosGerencia,
  getEmissoesAprovadosGerencia,
  linhasDisponiveisParaEmissao,
  specDaEmissaoAprovados,
  type EmissaoAprovadosGerencia,
  type OrigemAprovadosGerencia,
} from "@/lib/aprovados-gerencia-emissao";
import { ExportarRelatorio } from "@/components/ExportarRelatorio";
import { BotaoEnviarEmail } from "@/components/BotaoEnviarEmail";

const dinheiro = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/**
 * Fase 3 (HU01) — emissão oficial do relatório "Aprovado pelo gerente" (pagamento ou ressarcimento):
 * "Emitir relatório" (Analista e Gerência), "Enviar por e-mail" ao final da emissão e "Emissões
 * anteriores", cada uma exportada/enviada a partir do próprio snapshot (sem recálculo).
 */
export function EmissoesAprovadosGerencia({ origem, referencia, onEmitido }: { origem: OrigemAprovadosGerencia; referencia: string; onEmitido?: () => void }) {
  const perfil = useAdminRole("gerencia");
  const responsavel = perfil === "gerencia" ? gerenteReferencia : analistaReferencia;
  const [versao, setVersao] = useState(0);
  const [confirmando, setConfirmando] = useState(false);
  const [emitida, setEmitida] = useState<EmissaoAprovadosGerencia | null>(null);
  const [erro, setErro] = useState("");
  const disponiveis = useMemo(() => linhasDisponiveisParaEmissao(origem, referencia), [origem, referencia, versao]);
  const emissoes = useMemo(() => getEmissoesAprovadosGerencia(origem, referencia), [origem, referencia, versao]);
  const tipoEmail = origem === "pagamento" ? "aprovados_gerencia_pagamento" : "aprovados_gerencia_ressarcimento";
  const rotuloRef = `${origem === "pagamento" ? "Competência" : "Ciclo"} ${formatCompetencia(referencia)}`;

  function emitir() {
    setErro("");
    try {
      const e = emitirAprovadosGerencia(origem, referencia, responsavel);
      setEmitida(e);
      setConfirmando(false);
      setVersao((v) => v + 1);
      onEmitido?.();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível emitir.");
      setConfirmando(false);
    }
  }

  return (
    <section className="rounded-lg border border-border bg-muted/20 p-3 space-y-3 text-sm" aria-label="Emissão oficial — Aprovado pelo gerente">
      <div className="flex flex-wrap items-center gap-3">
        {!confirmando ? (
          <button type="button" onClick={() => setConfirmando(true)} disabled={disponiveis.length === 0} className="inline-flex items-center gap-2 bg-primary text-primary-foreground rounded-md px-4 py-2 text-sm font-medium disabled:opacity-50">
            <FileOutput className="h-4 w-4" /> Emitir relatório ({disponiveis.length})
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span>
              Emitir o relatório nº {emissoes.length + 1} — {rotuloRef}, com {disponiveis.length} registro(s)? Os registros incluídos não entram em outro relatório desta {origem === "pagamento" ? "competência" : "ciclo"}.
            </span>
            <button type="button" onClick={emitir} className="bg-primary text-primary-foreground rounded-md px-3 py-1.5 text-xs font-medium">Confirmar e emitir</button>
            <button type="button" onClick={() => setConfirmando(false)} className="border border-border rounded-md px-3 py-1.5 text-xs font-medium">Cancelar</button>
          </div>
        )}
        {disponiveis.length === 0 && !confirmando && <span className="text-xs text-muted-foreground">Nenhum registro novo para emitir — {rotuloRef}.</span>}
      </div>
      {erro && <p className="text-destructive text-xs" role="alert">{erro}</p>}
      {emitida && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-status-aprovado-fg font-medium">Relatório nº {emitida.sequencia} — {rotuloRef} emitido.</span>
          <BotaoEnviarEmail tipo={tipoEmail} spec={() => specDaEmissaoAprovados(emitida)} versao={versaoDeSnapshot(emitida, formatCompetencia(emitida.referencia))} />
        </div>
      )}
      {emissoes.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Emissões anteriores — {rotuloRef}</p>
          <ul className="divide-y divide-border">
            {emissoes.map((e) => (
              <li key={e.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Relatório nº {e.sequencia} · {new Date(e.geradoEm).toLocaleString("pt-BR")} · {e.responsavel} · {e.linhas.length} registro(s)
                  {origem === "pagamento" && ` · ${dinheiro(e.linhas.reduce((t, l) => t + (l.valorB ?? 0), 0))} a ressarcir`}
                </span>
                <ExportarRelatorio spec={specDaEmissaoAprovados(e)} flutuante email={{ tipo: tipoEmail, versao: versaoDeSnapshot(e, formatCompetencia(e.referencia)) }} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
