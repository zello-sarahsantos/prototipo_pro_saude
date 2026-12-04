/**
 * Anexos do painel "Email" (HU01): cada relatório do envio vira dois arquivos candidatos — PDF e
 * Excel — gerados pela camada compartilhada de exportação (`relatorio-export-pdf/xlsx`), com a mesma
 * spec do envio (filtros da tela ou versão oficial congelada). O usuário marca os que vão no e-mail.
 */
import type { RelatorioExportSpec } from "./relatorio-export";
import type { VersaoOficialEnvio } from "./email-relatorios";

export type FormatoAnexo = "pdf" | "xlsx";

export interface AnexoEmail {
  /** `${specIndex}-${formato}` — estável dentro de um envio. */
  id: string;
  /** Posição da spec no envio: 0 = principal, 1.. = anexos adicionais (ex.: Inadimplentes). */
  specIndex: number;
  formato: FormatoAnexo;
  nome: string;
  registros: number;
}

/** Anexo gravado no registro do envio (histórico). */
export interface AnexoEnviado {
  specIndex: number;
  formato: FormatoAnexo;
  nome: string;
  registros: number;
  tamanhoBytes?: number;
}

export const ROTULO_FORMATO_ANEXO: Record<FormatoAnexo, string> = { pdf: "PDF", xlsx: "Excel" };

export const idAnexo = (specIndex: number, formato: FormatoAnexo) => `${specIndex}-${formato}`;

export function registrosDaSpec<T>(spec: RelatorioExportSpec<T>): number {
  return spec.secoes ? spec.secoes.reduce((t, s) => t + s.linhas.length, 0) : spec.linhas.length;
}

/** Texto legível para nome de arquivo: travessão curto entre partes, sem "/" e sem caracteres inválidos. */
function limparParaArquivo(texto: string): string {
  return texto
    .replace(/\s+[—-]\s+/g, " – ")
    .replace(/\//g, " ")
    .replace(/[\\:*?"<>|]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** O título já traz a parte? (todas as palavras dela, sem distinguir caixa — ex.: "SETEMBRO … 2026" cobre "Setembro 2026"). */
const contem = (a: string, b: string) => {
  const t = a.toLocaleLowerCase("pt-BR");
  return t.includes(b.toLocaleLowerCase("pt-BR")) || b.toLocaleLowerCase("pt-BR").split(/\s+/).filter(Boolean).every((p) => t.includes(p));
};

/**
 * Nome do arquivo anexado: "{título} – {competência}.pdf" ou, na versão oficial,
 * "{título} – Relatório nº N – {referência}.pdf". Partes já presentes no título não se repetem.
 */
export function nomeArquivoAnexo<T>(spec: RelatorioExportSpec<T>, formato: FormatoAnexo, versao?: VersaoOficialEnvio): string {
  const titulo = limparParaArquivo(spec.titulo);
  const partes = [titulo];
  if (versao) {
    // "Relatório nº N — Julho/2026": acrescenta o número e a referência que o título ainda não traz.
    const [numero, ...referencia] = versao.rotulo.split(/\s+—\s+/);
    const jaTemNumero = contem(titulo, `nº ${versao.numero}`) || contem(titulo, `Relatório ${versao.numero}`);
    if (!jaTemNumero) partes.push(limparParaArquivo(numero));
    const ref = limparParaArquivo(referencia.join(" – "));
    if (ref && !contem(titulo, ref)) partes.push(ref);
  } else if (spec.competencia) {
    const comp = limparParaArquivo(spec.competencia);
    if (!contem(titulo, comp)) partes.push(comp);
  }
  return `${partes.join(" – ").slice(0, 150).trim()}.${formato}`;
}

/** Todos os anexos possíveis do envio: cada spec em PDF e em Excel. */
export function anexosCandidatos(specs: RelatorioExportSpec<unknown>[], versao?: VersaoOficialEnvio): AnexoEmail[] {
  return specs.flatMap((spec, specIndex) =>
    (["pdf", "xlsx"] as const).map((formato) => ({
      id: idAnexo(specIndex, formato),
      specIndex,
      formato,
      nome: nomeArquivoAnexo(spec, formato, versao),
      registros: registrosDaSpec(spec),
    })),
  );
}

/** Gera o arquivo do anexo pela camada compartilhada de exportação. */
export async function gerarBlobAnexo<T>(spec: RelatorioExportSpec<T>, formato: FormatoAnexo): Promise<Blob> {
  if (formato === "pdf") return (await import("./relatorio-export-pdf")).buildRelatorioPdfBlob(spec);
  return (await import("./relatorio-export-xlsx")).buildRelatorioXlsxBlob(spec);
}

export function formatarTamanho(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
}

/** Linha de resumo do cartão: "48 registros · PDF · 120 KB". */
/** `tamanhoBytes`: undefined = ainda calculando; null = indisponível (omitido). */
export function resumoAnexo(a: { registros: number; formato: FormatoAnexo }, tamanhoBytes?: number | null): string {
  const partes = [`${a.registros} ${a.registros === 1 ? "registro" : "registros"}`, ROTULO_FORMATO_ANEXO[a.formato]];
  if (tamanhoBytes !== null) partes.push(tamanhoBytes === undefined ? "calculando…" : formatarTamanho(tamanhoBytes));
  return partes.join(" · ");
}
