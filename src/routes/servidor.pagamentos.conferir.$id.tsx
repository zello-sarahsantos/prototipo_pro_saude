import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { ConferenciaBeneficiarios } from "@/components/ConferenciaBeneficiarios";
import { ComprovanteStatusBadge } from "@/components/ComprovanteStatusBadge";
import { beneficiariosPagamento, formatCompetencia, type CampoExtraido, type StatusComprovante } from "@/lib/mock-data";
import {
  getBeneficiariosPagamentoAtual,
  getComprovantesUnificados,
  removerComprovanteAguardandoConferencia,
  updateComprovantePagamento,
} from "@/lib/prosaude-storage";

export const Route = createFileRoute("/servidor/pagamentos/conferir/$id")({
  component: ConferirComprovante,
});

const titularPagamento = beneficiariosPagamento.find((b) => b.parentesco === "Titular");

/**
 * Fase 1 (reunião 24/11/2026) — conferência dos campos pelo Servidor **depois** da leitura da IA
 * em segundo plano. O comprovante chega aqui em `aguardando_conferencia` (aviso no sino e e-mail
 * simulado, com link direto). Reaproveita `ConferenciaBeneficiarios` com as mesmas regras do envio:
 * justificativa de divergência de valor, decisão sobre operadora divergente, campos do comprovante
 * de pagamento somente leitura e bloqueio de comprovante incompleto ou em nome de terceiro. Só
 * depois da confirmação o comprovante vai para a GERDAB (`em_analise`).
 */
function ConferirComprovante() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const comprovante = useMemo(() => getComprovantesUnificados().find((c) => c.id === id), [id]);
  const beneficiariosAtuais = useMemo(() => getBeneficiariosPagamentoAtual(), []);
  const [grupos, setGrupos] = useState<{ beneficiarioId: string; campos: CampoExtraido[] }[]>(() => {
    if (!comprovante) return [];
    return (
      comprovante.gruposExtraidos ?? [{ beneficiarioId: comprovante.beneficiarioIds[0], campos: comprovante.camposExtraidos }]
    );
  });
  const [justificativas, setJustificativas] = useState<Record<string, string>>({});
  const [operadoraConfirmada, setOperadoraConfirmada] = useState<Record<string, boolean>>({});

  const voltar = (
    <Link to="/servidor/pagamentos" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="h-4 w-4" /> Voltar para Pagamentos
    </Link>
  );

  if (!comprovante) {
    return (
      <div className="p-4 space-y-3">
        {voltar}
        <p className="text-sm text-destructive">Comprovante não encontrado.</p>
      </div>
    );
  }

  if (comprovante.status !== "aguardando_conferencia") {
    return (
      <div className="p-4 space-y-3">
        {voltar}
        <div className="rounded-lg border border-border p-4 text-sm space-y-2">
          <div className="flex items-center gap-2">
            Situação: <ComprovanteStatusBadge status={comprovante.status} />
          </div>
          {comprovante.status === "em_leitura_ia" ? (
            <p className="text-muted-foreground flex items-center gap-1.5">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> A leitura do documento ainda está em andamento. Você será
              avisado quando puder conferir.
            </p>
          ) : (
            <p className="text-muted-foreground">Este comprovante não está aguardando conferência.</p>
          )}
        </div>
      </div>
    );
  }

  const beneficiarios = beneficiariosAtuais.filter((b) => comprovante.beneficiarioIds.includes(b.id));
  const statusFinal: StatusComprovante = comprovante.isRetroativo ? "retroativo_aguardando_aprovacao" : "em_analise";

  function confirmarEnvio() {
    if (!comprovante) return;
    const justificativasArray = Object.entries(justificativas)
      .filter(([, texto]) => texto.trim() !== "")
      .map(([beneficiarioId, texto]) => ({ beneficiarioId, texto }));
    updateComprovantePagamento(comprovante.id, {
      camposExtraidos: grupos[0]?.campos ?? comprovante.camposExtraidos,
      gruposExtraidos: grupos.length > 1 ? grupos : undefined,
      justificativasDivergencia: justificativasArray.length > 0 ? justificativasArray : undefined,
      operadoraDivergenteCadastro: Object.values(operadoraConfirmada).some(Boolean) || undefined,
      status: statusFinal,
      statusPorBeneficiario: comprovante.statusPorBeneficiario?.map((s) => ({ ...s, status: statusFinal })),
      aprovacoes: [
        ...comprovante.aprovacoes,
        {
          etapa: "servidor",
          acao: "conferencia_confirmada",
          aprovadoPor: titularPagamento?.nome ?? "Servidor",
          data: new Date().toISOString(),
        },
      ],
    });
    navigate({ to: "/servidor/pagamentos" });
  }

  /** Comprovante incompleto ou em nome de terceiro: descarta o envio ainda não conferido (nunca
   *  chegou à GERDAB) e reabre o envio para o mesmo beneficiário anexar o documento correto. */
  function substituir() {
    if (!comprovante) return;
    removerComprovanteAguardandoConferencia(comprovante.id);
    navigate({
      to: "/servidor/pagamentos/enviar",
      search: { competencia: comprovante.competencia, beneficiario: comprovante.beneficiarioIds[0] },
    });
  }

  return (
    <div className="p-4 space-y-4">
      {voltar}
      <p className="text-xs text-muted-foreground">
        Competência {formatCompetencia(comprovante.competencia)} · enviado em{" "}
        {new Date(comprovante.dataEnvio).toLocaleString("pt-BR")}
      </p>
      <ConferenciaBeneficiarios
        titulo="Confira os dados lidos e confirme o envio"
        rotuloContinuar="Confirmar envio para a GERDAB"
        arquivos={comprovante.arquivos.map((a) => ({ nome: a.nome, documentos: a.documentos ?? [] }))}
        beneficiarios={beneficiarios}
        competencia={comprovante.competencia}
        gruposExtraidos={grupos}
        onChangeGrupo={(beneficiarioId, campos) =>
          setGrupos((prev) => prev.map((g) => (g.beneficiarioId === beneficiarioId ? { ...g, campos } : g)))
        }
        onVoltar={() => navigate({ to: "/servidor/pagamentos" })}
        onSubstituir={substituir}
        onContinuar={confirmarEnvio}
        nomeTitular={titularPagamento?.nome}
        justificativasDivergencia={justificativas}
        onChangeJustificativaDivergencia={(beneficiarioId, texto) =>
          setJustificativas((prev) => ({ ...prev, [beneficiarioId]: texto }))
        }
        operadoraDivergenteConfirmada={operadoraConfirmada}
        onConfirmarOperadoraDivergente={(beneficiarioId) =>
          setOperadoraConfirmada((prev) => ({ ...prev, [beneficiarioId]: true }))
        }
      />
    </div>
  );
}
