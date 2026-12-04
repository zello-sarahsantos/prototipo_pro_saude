import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Download, Eye, FileText, Loader2, X } from "lucide-react";
import { CamadaModal } from "@/components/ui-gerdab/CamadaModal";
import { baixarBlob, formatarValorExport, prepararSecoes, type RelatorioExportSpec } from "@/lib/relatorio-export";
import { gerarBlobAnexo, idAnexo, resumoAnexo, type AnexoEmail } from "@/lib/anexos-email";
import { anexosDoRegistro, anexosExtrasDoEnvio, specDoEnvio, type EnvioEmail } from "@/lib/email-relatorios";

const BTN = "inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50";

/**
 * Seção "Anexos" do painel "Email" (HU01): um cartão por arquivo, com caixa de seleção (incluir ou
 * retirar do envio), ícone, nome, resumo (registros · formato · tamanho), "Baixar" e "Visualizar".
 * Em `somenteLeitura` (histórico), sem a caixa de seleção. Os arquivos são gerados pela camada
 * compartilhada de exportação, a partir das mesmas specs do envio.
 */
export function AnexosEmail({
  anexos,
  specs,
  marcados,
  onAlternar,
  somenteLeitura = false,
  tamanhosRegistrados,
  aviso,
  rotulo = "Anexos",
}: {
  anexos: AnexoEmail[];
  specs: (RelatorioExportSpec<unknown> | undefined)[];
  marcados?: Set<string>;
  onAlternar?: (id: string) => void;
  somenteLeitura?: boolean;
  /** Tamanhos já gravados (histórico): evita gerar os arquivos só para exibir o tamanho. */
  tamanhosRegistrados?: Record<string, number | undefined>;
  aviso?: ReactNode;
  rotulo?: string;
}) {
  const cache = useRef(new Map<string, Blob>());
  const [tamanhos, setTamanhos] = useState<Record<string, number>>({});
  const [previa, setPrevia] = useState<AnexoEmail | null>(null);
  const [baixando, setBaixando] = useState<string | null>(null);

  const blobDe = async (a: AnexoEmail) => {
    const salvo = cache.current.get(a.id);
    if (salvo) return salvo;
    const spec = specs[a.specIndex];
    if (!spec) throw new Error("Arquivo indisponível");
    const blob = await gerarBlobAnexo(spec, a.formato);
    cache.current.set(a.id, blob);
    return blob;
  };

  // Tamanho real de cada arquivo (soma usada também na regra do limite de anexo).
  useEffect(() => {
    let vivo = true;
    (async () => {
      for (const a of anexos) {
        if (tamanhosRegistrados?.[a.id] !== undefined || !specs[a.specIndex]) continue;
        try {
          const b = await blobDe(a);
          if (vivo) setTamanhos((t) => ({ ...t, [a.id]: b.size }));
        } catch {
          /* arquivo indisponível: o resumo fica sem tamanho */
        }
      }
    })();
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anexos.map((a) => a.id).join("|")]);

  async function baixar(a: AnexoEmail) {
    setBaixando(a.id);
    try {
      baixarBlob(await blobDe(a), a.nome);
    } finally {
      setBaixando(null);
    }
  }

  if (anexos.length === 0) return null;

  return (
    <section aria-label={rotulo} className="space-y-2">
      <p className="text-sm font-medium text-muted-foreground">{rotulo}</p>
      <ul className="space-y-2">
        {anexos.map((a) => {
          const disponivel = !!specs[a.specIndex];
          const tamanho = tamanhosRegistrados?.[a.id] ?? tamanhos[a.id];
          return (
            <li key={a.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card px-3 py-3 sm:px-4">
              {!somenteLeitura && (
                <input
                  type="checkbox"
                  checked={marcados?.has(a.id) ?? false}
                  onChange={() => onAlternar?.(a.id)}
                  aria-label={`Incluir ${a.nome} no envio`}
                  className="h-4 w-4 shrink-0 accent-[hsl(var(--primary))] cursor-pointer"
                />
              )}
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary" aria-hidden>
                <FileText className="h-5 w-5" />
              </span>
              <div className="min-w-[11rem] flex-1">
                <p className="text-sm font-semibold break-words">{a.nome}</p>
                <p className="text-xs text-muted-foreground">{resumoAnexo(a, tamanho ?? (disponivel ? undefined : null))}</p>
              </div>
              <div className="flex gap-2 ml-auto">
                <button type="button" onClick={() => baixar(a)} disabled={!disponivel || baixando === a.id} className={BTN} aria-label={`Baixar ${a.nome}`}>
                  {baixando === a.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />} Baixar
                </button>
                <button type="button" onClick={() => setPrevia(a)} disabled={!disponivel} className={BTN} aria-label={`Visualizar ${a.nome}`}>
                  <Eye className="h-3.5 w-3.5" /> Visualizar
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {aviso}
      {previa && specs[previa.specIndex] && (
        <PreviaAnexo anexo={previa} spec={specs[previa.specIndex]!} blob={() => blobDe(previa)} tamanho={tamanhosRegistrados?.[previa.id] ?? tamanhos[previa.id]} onBaixar={() => baixar(previa)} onFechar={() => setPrevia(null)} />
      )}
    </section>
  );
}

/** Anexos de um envio registrado, só para leitura: "Baixar" e "Visualizar" do conteúdo congelado. */
export function AnexosDoEnvio({ envio }: { envio: EnvioEmail }) {
  const { anexos, specs, tamanhos } = useMemo(() => {
    const registrados = anexosDoRegistro(envio);
    return {
      anexos: registrados.map((a) => ({ id: idAnexo(a.specIndex, a.formato), specIndex: a.specIndex, formato: a.formato, nome: a.nome, registros: a.registros })),
      specs: [specDoEnvio(envio), ...anexosExtrasDoEnvio(envio)] as (RelatorioExportSpec<unknown> | undefined)[],
      tamanhos: Object.fromEntries(registrados.map((a) => [idAnexo(a.specIndex, a.formato), a.tamanhoBytes])),
    };
  }, [envio]);
  return <AnexosEmail anexos={anexos} specs={specs} somenteLeitura tamanhosRegistrados={tamanhos} />;
}

const LINHAS_PREVIA = 20;

/** Pré-visualização de um anexo, numa camada por cima do painel (fundo desfocado). */
function PreviaAnexo({
  anexo,
  spec,
  blob,
  tamanho,
  onBaixar,
  onFechar,
}: {
  anexo: AnexoEmail;
  spec: RelatorioExportSpec<unknown>;
  blob: () => Promise<Blob>;
  tamanho?: number;
  onBaixar: () => void;
  onFechar: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (anexo.formato !== "pdf") return;
    let criado: string | null = null;
    let vivo = true;
    blob().then((b) => {
      if (!vivo) return;
      criado = URL.createObjectURL(b);
      setUrl(criado);
    });
    return () => {
      vivo = false;
      if (criado) URL.revokeObjectURL(criado);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anexo.id]);

  // Excel: as primeiras linhas de cada aba, como o arquivo traz (mesmas colunas e formatação).
  const abas = useMemo(() => {
    if (anexo.formato !== "xlsx") return [];
    const celulas = (l: unknown) => spec.colunas.map((c) => formatarValorExport(c.valor(l), c.tipo));
    if (spec.secoes) {
      return prepararSecoes(spec).map((s) => ({ nome: s.nomeAba, total: s.linhas.length, linhas: s.linhas.slice(0, LINHAS_PREVIA).map((x) => celulas(x.linha)) }));
    }
    return [{ nome: spec.nomeAba ?? spec.titulo, total: spec.linhas.length, linhas: spec.linhas.slice(0, LINHAS_PREVIA).map(celulas) }];
  }, [anexo.formato, spec]);

  return (
    <CamadaModal titulo={`Pré-visualização — ${anexo.nome}`} onFechar={onFechar}>
      <div className="bg-card text-foreground rounded-2xl shadow-elevated w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        <header className="flex items-start gap-3 border-b border-border px-5 py-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary" aria-hidden>
            <FileText className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">Pré-visualização do anexo</p>
            <h2 className="text-sm font-semibold break-words">{anexo.nome}</h2>
            <p className="text-xs text-muted-foreground">{resumoAnexo(anexo, tamanho)}</p>
          </div>
          <button type="button" onClick={onBaixar} className={BTN}>
            <Download className="h-3.5 w-3.5" /> Baixar
          </button>
          <button type="button" onClick={onFechar} aria-label="Fechar pré-visualização" className="rounded-md p-1.5 hover:bg-muted">
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="flex-1 overflow-auto bg-muted/30">
          {anexo.formato === "pdf" ? (
            url ? (
              <iframe src={`${url}#toolbar=0&navpanes=0&view=FitH`} title={anexo.nome} className="h-[72vh] w-full border-0 bg-white" />
            ) : (
              <p className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Gerando o arquivo…
              </p>
            )
          ) : (
            <div className="space-y-5 p-4">
              {abas.map((aba) => (
                <div key={aba.nome} className="rounded-lg border border-border bg-card">
                  <p className="border-b border-border px-3 py-2 text-xs font-semibold">Aba: {aba.nome}</p>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-muted/50">
                        <tr>
                          {spec.colunas.map((c) => (
                            <th key={c.header} className="whitespace-nowrap px-3 py-2 text-left font-semibold">{c.header}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {aba.linhas.length === 0 ? (
                          <tr>
                            <td colSpan={spec.colunas.length} className="px-3 py-4 text-center text-muted-foreground">Nenhum registro encontrado para os filtros aplicados.</td>
                          </tr>
                        ) : (
                          aba.linhas.map((l, i) => (
                            <tr key={i} className="border-t border-border">
                              {l.map((v, j) => (
                                <td key={j} className="whitespace-nowrap px-3 py-1.5">{v}</td>
                              ))}
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                  <p className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
                    Mostrando {Math.min(LINHAS_PREVIA, aba.total)} de {aba.total} {aba.total === 1 ? "linha" : "linhas"} desta aba.
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </CamadaModal>
  );
}
