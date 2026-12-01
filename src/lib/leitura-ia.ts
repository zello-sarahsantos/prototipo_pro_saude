import { type BeneficiarioPagamento, type CampoExtraido, type DocumentoDetectado } from "./mock-data";
import { gerarCamposExtraidos, mesclarCamposDeArquivos } from "./ocr-mock";
import { beneficiariosCobertosPeloDocumento } from "./comprovante-status";

/**
 * Leitura da IA em segundo plano (Fase 1, reunião 24/11/2026) — extração dos campos de cada
 * beneficiário a partir dos arquivos do envio. É a mesma regra que antes rodava na tela "lendo"
 * do wizard: só entram arquivos com pelo menos 1 documento (tipo) que cobre o beneficiário, e só
 * com os tipos que de fato o cobrem; os campos de vários arquivos são consolidados por
 * `mesclarCamposDeArquivos`. Agora roda no envio e o resultado fica guardado no comprovante até
 * o Servidor conferir (`aguardando_conferencia`).
 */
export function extrairGruposDoEnvio(
  beneficiarios: BeneficiarioPagamento[],
  arquivos: { nome: string; documentos: DocumentoDetectado[] }[],
  competencia: string,
): { beneficiarioId: string; campos: CampoExtraido[] }[] {
  const todosIds = beneficiarios.map((b) => b.id);
  return beneficiarios.map((b) => {
    const porArquivo = arquivos.flatMap((a) => {
      const tiposQueCobrem = a.documentos
        .filter((d) => beneficiariosCobertosPeloDocumento(d, todosIds).includes(b.id))
        .map((d) => d.tipo);
      if (tiposQueCobrem.length === 0) return [];
      return [{ nome: a.nome, campos: gerarCamposExtraidos(b, competencia, a.nome, tiposQueCobrem) }];
    });
    return { beneficiarioId: b.id, campos: mesclarCamposDeArquivos(porArquivo) };
  });
}
