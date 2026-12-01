/**
 * MASSA DE DEMONSTRAÇÃO da Fase 1 (reunião de 24/11/2026) — SOMENTE PROTÓTIPO. Mesmo padrão de
 * `massa-demonstracao-complementares.ts`: ids com prefixo `demo-f1-`, arquivos com sufixo `_demo`,
 * marcador de versão no `localStorage` (idempotente, nunca sobrescreve um id existente) e gravação
 * direta (sem `addComprovantePagamento`, para não disparar as rotinas do envio do servidor).
 *
 * Cenários (grupo familiar fictício de referência do Módulo de Pagamento — Carlos/Marina):
 *  - Out/2026 — comprovante em nome de terceiro **aprovado por exceção** pela Gerência ("Aprovado pelo
 *    gerente"): aparece no Histórico de Comprovantes e na aba "Aprovado pelo gerente" do Fechamento
 *    (`/admin/relatorios/pagamentos?competencia=2026-10&aba=aprovado_gerencia`).
 *  - Nov/2026 — boleto com **IOF** (+ comprovante) em análise na fila da GERDAB: banner de item não
 *    reembolsável e valor elegível sem o IOF.
 *  - Nov/2026 — envio **aguardando a conferência** do servidor (leitura da IA concluída): banner em
 *    Pagamentos e aviso no sino do Portal do Servidor.
 * As competências 2026-10 e 2026-11 ficam fora das competências padrão do Fechamento (04 a 07).
 * A competência de ressarcimento "Aprovado pelo gerente" fica em `massa-demonstracao.ts` (v6) e a
 * linha "Com atenção" na planilha em análise em `planilhas-associacao.ts` (v5).
 */
import {
  beneficiariosPagamento,
  gerenteMatriculaReferencia,
  gerenteReferencia,
  type ArquivoAnexado,
  type Comprovante,
} from "./mock-data";
import { PROSAUDE_STORAGE_KEYS, loadComprovantesPagamento } from "./prosaude-storage";
import { extrairGruposDoEnvio } from "./leitura-ia";

// v2 (Fase 2): o comprovante do cenário IOF passou a trazer o IOF também (valor pago = boleto, R$ 313,20),
// para não mostrar "Valor diverge do boleto anexado" na demonstração.
const VERSAO = "2";
const NOME_COMPROVANTE_IOF_V1 = "comprovante_novembro_marina_demo.pdf";
const iso = (d: string) => `${d}:00-03:00`;

function comprovanteDemo(params: {
  id: string;
  beneficiarioId: string;
  competencia: string;
  arquivos: ArquivoAnexado[];
  status: Comprovante["status"];
  dataEnvio: string;
  aprovacoes?: Comprovante["aprovacoes"];
  leituraConcluiEm?: string;
}): Comprovante {
  const beneficiario = beneficiariosPagamento.find((b) => b.id === params.beneficiarioId)!;
  const [grupo] = extrairGruposDoEnvio([beneficiario], params.arquivos.map((a) => ({ nome: a.nome, documentos: a.documentos })), params.competencia);
  return {
    id: params.id,
    arquivos: params.arquivos,
    beneficiarioIds: [params.beneficiarioId],
    competencia: params.competencia,
    isRetroativo: false,
    camposExtraidos: grupo.campos,
    status: params.status,
    aprovacoes: params.aprovacoes ?? [],
    dataEnvio: iso(params.dataEnvio),
    leituraConcluiEm: params.leituraConcluiEm ? iso(params.leituraConcluiEm) : undefined,
  };
}

function comprovantesDemo(): Comprovante[] {
  return [
    // Comprovante em nome de terceiro, aprovado por exceção pela Gerência.
    comprovanteDemo({
      id: "demo-f1-comp-excecao",
      beneficiarioId: "ben-titular",
      competencia: "2026-10",
      arquivos: [
        { nome: "boleto_outubro_carlos_demo.pdf", documentos: [{ tipo: "boleto" }] },
        { nome: "comprovante_outubro_pagador_divergente_demo.pdf", documentos: [{ tipo: "comprovante_pagamento" }] },
      ],
      status: "aprovado_pelo_gerente",
      dataEnvio: "2026-11-03T09:15",
      aprovacoes: [
        {
          etapa: "gerencia",
          acao: "aprovado_por_excecao",
          aprovadoPor: gerenteReferencia,
          matricula: gerenteMatriculaReferencia,
          data: iso("2026-11-05T15:40"),
          comentario: "Pagamento feito pelo cônjuge, titular do contrato; aceito pela Gerência — demonstração.",
          statusAnterior: "em_analise",
        },
      ],
    }),
    // Boleto com IOF (item não reembolsável) + comprovante, em análise pela GERDAB.
    comprovanteDemo({
      id: "demo-f1-comp-iof",
      beneficiarioId: "ben-conjuge",
      competencia: "2026-11",
      arquivos: [
        { nome: "boleto_novembro_marina_iof_misto_demo.pdf", documentos: [{ tipo: "boleto" }] },
        { nome: "comprovante_novembro_marina_iof_misto_demo.pdf", documentos: [{ tipo: "comprovante_pagamento" }] },
      ],
      status: "em_analise",
      dataEnvio: "2026-11-10T10:05",
      aprovacoes: [{ etapa: "servidor", acao: "conferencia_confirmada", aprovadoPor: "Carlos Eduardo Ramos", data: iso("2026-11-10T10:12") }],
    }),
    // Envio aguardando a conferência do servidor (leitura da IA concluída).
    comprovanteDemo({
      id: "demo-f1-comp-conferencia",
      beneficiarioId: "ben-titular",
      competencia: "2026-11",
      arquivos: [
        { nome: "boleto_novembro_carlos_demo.pdf", documentos: [{ tipo: "boleto" }] },
        { nome: "comprovante_novembro_carlos_demo.pdf", documentos: [{ tipo: "comprovante_pagamento" }] },
      ],
      status: "aguardando_conferencia",
      dataEnvio: "2026-11-12T08:30",
      leituraConcluiEm: "2026-11-12T08:31",
    }),
  ];
}

/** Semeia a massa da Fase 1 (idempotente). Chamado pelas telas que exibem esses cenários. */
export function garantirMassaDemonstracaoFase1(): void {
  if (typeof window === "undefined") return;
  const atual = localStorage.getItem(PROSAUDE_STORAGE_KEYS.massaDemoFase1);
  if (atual === VERSAO) return;
  localStorage.setItem(PROSAUDE_STORAGE_KEYS.massaDemoFase1, VERSAO);
  try {
    let existentes = loadComprovantesPagamento();
    // Migração v1 → v2: substitui o cenário IOF SOMENTE se ainda estiver intacto (não tocado na demonstração).
    if (atual === "1") {
      const v1 = existentes.find((c) => c.id === "demo-f1-comp-iof");
      const intacto = v1 && v1.status === "em_analise" && v1.aprovacoes.length === 1 && v1.arquivos.some((a) => a.nome === NOME_COMPROVANTE_IOF_V1);
      if (intacto) {
        const novo = comprovantesDemo().find((c) => c.id === "demo-f1-comp-iof")!;
        existentes = existentes.map((c) => (c.id === novo.id ? novo : c));
        localStorage.setItem(PROSAUDE_STORAGE_KEYS.comprovantesPagamento, JSON.stringify(existentes));
      }
    }
    const ids = new Set(existentes.map((c) => c.id));
    const novos = comprovantesDemo().filter((c) => !ids.has(c.id));
    if (novos.length > 0) {
      localStorage.setItem(PROSAUDE_STORAGE_KEYS.comprovantesPagamento, JSON.stringify([...existentes, ...novos]));
    }
  } catch {
    /* demonstração segue sem os registros extras */
  }
}
