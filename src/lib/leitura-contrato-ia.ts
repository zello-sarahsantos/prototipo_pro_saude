import { EXCECOES_NAO_REEMBOLSAVEIS, type SituacaoNaoReembolsavel } from "./mock-data";
import { detectarSituacoesNaoReembolsaveis } from "./ocr-mock";

/**
 * Fase 2 — PROPOSTA EM AVALIAÇÃO (GERDAB): leitura do contrato do plano por IA no cadastro
 * (inclusão inicial, inclusão de dependente e mudança de plano). SIMULAÇÃO determinística pela
 * mesma convenção de nome de arquivo do `ocr-mock.ts` (no sistema real, viria do conteúdo do contrato).
 *
 * Caso demonstrado: o servidor informa o valor total do contrato, com itens não cobertos embutidos,
 * e a IA identifica um valor coberto menor.
 *  - valor total do contrato = valor digitado;
 *  - itens desconsiderados = palavras-chave do catálogo `EXCECOES_NAO_REEMBOLSAVEIS` no nome do arquivo
 *    (ex.: `contrato_odontologico.pdf`), com os valores ilustrativos do catálogo;
 *  - valor identificado (coberto) = total − itens desconsiderados (nunca negativo);
 *  - sem palavra-chave: valor identificado = valor digitado, sem alerta.
 * Não preenche nada e não bloqueia nada — só informa e compara. O reembolso considera o boleto mensal.
 */
export interface ItemDesconsideradoContrato {
  situacao: SituacaoNaoReembolsavel;
  descricao: string;
  valor: number;
}

export interface LeituraContrato {
  nomeArquivo: string;
  valorTotalContrato: number;
  itensDesconsiderados: ItemDesconsideradoContrato[];
  valorIdentificado: number;
  /** `true` quando o valor coberto identificado difere do valor informado pelo servidor. */
  divergeDoInformado: boolean;
}

export const TEXTO_ESTIMATIVA_CONTRATO = "Estimativa a partir do contrato. O reembolso considera o boleto mensal.";

export function simularLeituraContrato(nomeArquivo: string, valorInformado: number): LeituraContrato {
  const itensDesconsiderados = detectarSituacoesNaoReembolsaveis(nomeArquivo).map((s) => ({
    situacao: s,
    descricao: EXCECOES_NAO_REEMBOLSAVEIS[s].rotulo,
    valor: EXCECOES_NAO_REEMBOLSAVEIS[s].valorMock,
  }));
  const desconsiderado = itensDesconsiderados.reduce((t, i) => t + i.valor, 0);
  const valorIdentificado = Math.max(0, Math.round((valorInformado - desconsiderado) * 100) / 100);
  return {
    nomeArquivo,
    valorTotalContrato: valorInformado,
    itensDesconsiderados,
    valorIdentificado,
    divergeDoInformado: valorIdentificado !== valorInformado,
  };
}

/** Comparação guardada no requerimento para a fila da GERDAB (valor informado × identificado pela IA). */
export interface LeituraContratoRequerimento {
  /** Quem/qual plano o contrato cobre (ex.: "Titular — novo plano", "Dependente Ana"). */
  referencia: string;
  nomeArquivo: string;
  valorInformado: number;
  valorIdentificado: number;
  itensDesconsiderados: ItemDesconsideradoContrato[];
}

export function paraRequerimento(referencia: string, leitura: LeituraContrato): LeituraContratoRequerimento {
  return {
    referencia,
    nomeArquivo: leitura.nomeArquivo,
    valorInformado: leitura.valorTotalContrato,
    valorIdentificado: leitura.valorIdentificado,
    itensDesconsiderados: leitura.itensDesconsiderados,
  };
}
