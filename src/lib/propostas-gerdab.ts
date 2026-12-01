import type { CampoExtraido } from "./mock-data";

/**
 * Fase 2 (reunião de 24/11/2026) — PROPOSTAS EM AVALIAÇÃO pela GERDAB. Toda a interface destas
 * propostas fica atrás de `propostaAtiva(...)`: para retirar uma proposta não aprovada, basta trocar
 * o valor para `false` aqui (as telas voltam ao comportamento da Fase 1). Pontos de uso listados em
 * `docs/MODULO_PAGAMENTO.md`, seção 16.
 */
export const PROPOSTAS_EM_AVALIACAO = {
  /** Leitura do contrato do plano por IA no cadastro + estimativa do contrato × boleto no comprovante. */
  leituraContratoIA: true,
  /** Grau de confiança da leitura (percentual, contagem, "Conferir primeiro") na análise da GERDAB. */
  confiancaLeituraGerdab: true,
} as const;

export type PropostaGerdab = keyof typeof PROPOSTAS_EM_AVALIACAO;

export function propostaAtiva(proposta: PropostaGerdab): boolean {
  return PROPOSTAS_EM_AVALIACAO[proposta];
}

/**
 * Pesos do percentual de confiança da leitura (proposta, DEMONSTRATIVO — ajustável aqui): alta 100,
 * média 50, não identificado 0, preenchido à mão 0 (não veio da leitura). O percentual é a média dos
 * pesos sobre os campos do beneficiário. Apoio à conferência; não decide nada.
 */
export const PESOS_CONFIANCA_LEITURA = { alta: 100, media: 50, naoIdentificado: 0, manual: 0 } as const;

export interface ResumoConfianca {
  percentual: number;
  alta: number;
  media: number;
  naoIdentificado: number;
  manual: number;
  /** Campos a conferir primeiro: confiança média, não identificados ou preenchidos à mão. */
  conferirPrimeiro: { chave: CampoExtraido["chave"]; motivo: "media" | "nao_identificado" | "manual" }[];
}

export function calcularResumoConfianca(campos: CampoExtraido[]): ResumoConfianca {
  const r: ResumoConfianca = { percentual: 0, alta: 0, media: 0, naoIdentificado: 0, manual: 0, conferirPrimeiro: [] };
  if (campos.length === 0) return r;
  let soma = 0;
  for (const c of campos) {
    if (c.valor.trim() === "") {
      r.naoIdentificado++;
      soma += PESOS_CONFIANCA_LEITURA.naoIdentificado;
      r.conferirPrimeiro.push({ chave: c.chave, motivo: "nao_identificado" });
    } else if (c.origem === "manual") {
      r.manual++;
      soma += PESOS_CONFIANCA_LEITURA.manual;
      r.conferirPrimeiro.push({ chave: c.chave, motivo: "manual" });
    } else if (c.confianca === "alta") {
      r.alta++;
      soma += PESOS_CONFIANCA_LEITURA.alta;
    } else {
      r.media++;
      soma += PESOS_CONFIANCA_LEITURA.media;
      r.conferirPrimeiro.push({ chave: c.chave, motivo: "media" });
    }
  }
  r.percentual = Math.round(soma / campos.length);
  return r;
}
