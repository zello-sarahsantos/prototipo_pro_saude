import { useMemo, useState } from "react";
import { CheckCircle2, ChevronRight, XCircle } from "lucide-react";
import { PainelEmail } from "@/components/PainelEmail";
import { AnexosEmail } from "@/components/AnexosEmail";
import { anexosCandidatos, idAnexo, type FormatoAnexo } from "@/lib/anexos-email";
import { analistaReferencia, gerenteReferencia } from "@/lib/mock-data";
import { useAdminRole } from "@/lib/use-admin-role";
import { formatarDataHoraGeracao, type RelatorioExportSpec } from "@/lib/relatorio-export";
import {
  TIPOS_RELATORIO_EMAIL,
  contatosUsados,
  enviarRelatorioPorEmail,
  getConfiguracaoEmail,
  modeloPadraoDoTipo,
  modelosDoTipo,
  preencherCampos,
  quantidadeDeRegistros,
  type ModeloEmail,
  type ResultadoEnvio,
  type TipoRelatorioEmail,
  type VersaoOficialEnvio,
} from "@/lib/email-relatorios";

/**
 * Fase 3 — HU01: painel "Enviar por e-mail" (layout da tela de referência "Email — Edite e envie o
 * e-mail"). Remetente fixo, modelo padrão do tipo com troca, destinatários e cópia, anexos (PDF e
 * Excel de cada relatório, marcados pelo formato principal), assunto/mensagem editáveis e detalhes
 * (filtros e versão oficial). Os anexos são os mesmos arquivos da exportação (`spec`). Envio SIMULADO.
 */
export function EnviarRelatorioEmail<T>({
  tipo,
  spec,
  anexosExtras,
  versao,
  onFechar,
  inicial,
  reenvioDe,
}: {
  tipo: TipoRelatorioEmail;
  spec: RelatorioExportSpec<T>;
  /** Anexos adicionais no mesmo e-mail (ex.: Fechamento — Adimplentes + Inadimplentes). */
  anexosExtras?: RelatorioExportSpec<unknown>[];
  versao?: VersaoOficialEnvio;
  onFechar: () => void;
  /** Reenvio a partir do histórico: destinatários/assunto/mensagem e os anexos do envio original
   *  (o painel lista só esses anexos, já marcados — pode desmarcar, não acrescentar). */
  inicial?: { destinatarios: string[]; copia: string[]; assunto: string; mensagem: string; anexos: { specIndex: number; formato: FormatoAnexo }[]; modeloId?: string };
  reenvioDe?: string;
}) {
  const perfil = useAdminRole("gerencia");
  const usuario = perfil === "gerencia" ? gerenteReferencia : analistaReferencia;
  const config = useMemo(() => getConfiguracaoEmail(), []);
  const info = TIPOS_RELATORIO_EMAIL[tipo];
  const modelos = useMemo(() => modelosDoTipo(tipo), [tipo]);
  const geradoEm = useMemo(() => new Date(), []);
  const todosAnexos: RelatorioExportSpec<unknown>[] = [spec as RelatorioExportSpec<unknown>, ...(anexosExtras ?? [])];
  const quantidade = todosAnexos.reduce((t, s) => t + quantidadeDeRegistros(s), 0);
  // Título usado nos campos do modelo: com vários anexos, o título comum (antes do " — " da aba).
  const tituloModelo = anexosExtras?.length ? spec.titulo.split(" — ")[0] : spec.titulo;

  const valoresCampos = useMemo(
    () => ({
      "{titulo}": tituloModelo,
      "{competencia}": spec.competencia ?? "—",
      "{periodo}": spec.competencia ?? "—",
      "{setor}": "GERDAB — Pró-Saúde",
      "{quantidade}": String(quantidade),
      "{versao}": versao ? versao.rotulo : "conforme filtros da tela",
      "{data_geracao}": formatarDataHoraGeracao(versao ? new Date(versao.geradoEm) : geradoEm),
      "{usuario}": usuario,
    }),
    [spec, quantidade, versao, geradoEm, usuario, tituloModelo],
  );

  const aplicarModelo = (m?: ModeloEmail) => ({
    destinatarios: m?.destinatariosSugeridos ?? [],
    assunto: m ? preencherCampos(m.assunto, valoresCampos) : spec.titulo,
    mensagem: m ? preencherCampos(m.corpo, valoresCampos) : "",
  });

  // Anexos: cada relatório em PDF e Excel; no reenvio, só os do envio original.
  const candidatos = useMemo(() => {
    const todos = anexosCandidatos(todosAnexos, versao);
    if (!inicial) return todos;
    const originais = new Set(inicial.anexos.map((a) => idAnexo(a.specIndex, a.formato)));
    return todos.filter((a) => originais.has(a.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [marcados, setMarcados] = useState<Set<string>>(() => (inicial ? new Set(candidatos.map((a) => a.id)) : new Set(candidatos.filter((a) => a.formato === info.formatoPrincipal).map((a) => a.id))));
  const alternar = (id: string) =>
    setMarcados((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  const nenhumMarcado = marcados.size === 0;

  const padrao = inicial?.modeloId ? modelos.find((m) => m.id === inicial.modeloId) ?? modeloPadraoDoTipo(tipo) : modeloPadraoDoTipo(tipo);
  const [modeloId, setModeloId] = useState<string | undefined>(padrao?.id);
  const base = inicial ?? { ...aplicarModelo(padrao), copia: [] as string[] };
  const [destinatarios, setDestinatarios] = useState<string[]>(base.destinatarios);
  const [copia, setCopia] = useState<string[]>(base.copia);
  const [assunto, setAssunto] = useState(base.assunto);
  const [mensagem, setMensagem] = useState(base.mensagem);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoEnvio | null>(null);

  const modeloAtual = modelos.find((m) => m.id === modeloId);
  const sugestoes = [...new Set([...(modeloAtual?.destinatariosSugeridos ?? []), ...contatosUsados(tipo)])];

  function trocarModelo(m: ModeloEmail) {
    const a = aplicarModelo(m);
    setModeloId(m.id);
    setAssunto(a.assunto);
    setMensagem(a.mensagem);
    setDestinatarios((atual) => [...new Set([...atual, ...a.destinatarios])]);
  }

  async function enviar() {
    // "Tentar novamente" após falha de entrega = reenvio do envio que falhou (situação "reenviado").
    const reenvio = reenvioDe ?? (resultado && "falha" in resultado ? resultado.envio.id : undefined);
    setEnviando(true);
    setResultado(null);
    try {
      const r = await enviarRelatorioPorEmail({ tipo, spec, anexosExtras, versao, destinatarios, copia, anexos: candidatos.filter((a) => marcados.has(a.id)).map((a) => ({ specIndex: a.specIndex, formato: a.formato })), assunto, mensagem, modeloId, usuario, perfil: perfil === "gerencia" ? "Gerência" : "Analista", reenvioDe: reenvio });
      setResultado(r);
    } finally {
      setEnviando(false);
    }
  }

  const sucesso = resultado && "ok" in resultado && resultado.ok;

  const erro =
    resultado && !("ok" in resultado && resultado.ok) ? (
      <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm space-y-1" role="alert">
        <p className="font-medium text-destructive flex items-center gap-1.5">
          <XCircle className="h-4 w-4" />
          {"bloqueio" in resultado && resultado.bloqueio === "dominio" && "Destinatário fora dos domínios autorizados."}
          {"bloqueio" in resultado && resultado.bloqueio === "tamanho" && "Arquivo acima do limite de anexo."}
          {"bloqueio" in resultado && resultado.bloqueio === "validacao" && resultado.mensagem}
          {"falha" in resultado && "O serviço de e-mail não confirmou o envio."}
        </p>
        {"bloqueio" in resultado && resultado.bloqueio === "dominio" && <p>{resultado.enderecos.join(", ")} — permitidos: {config.dominiosAutorizados.join(", ")}.</p>}
        {"bloqueio" in resultado && resultado.bloqueio === "tamanho" && (
          <p>
            {resultado.tamanhoMb.toFixed(1)} MB (limite {resultado.limiteMb} MB). Envie um formato só ou refine os filtros.
          </p>
        )}
        {"falha" in resultado && <p>{resultado.envio.motivoFalha}</p>}
      </div>
    ) : null;

  const secaoAnexos = (
    <AnexosEmail
      anexos={candidatos}
      specs={todosAnexos}
      marcados={marcados}
      onAlternar={alternar}
      aviso={
        nenhumMarcado ? (
          <p className="text-xs font-medium text-destructive" role="alert">
            Selecione ao menos um anexo
          </p>
        ) : null
      }
    />
  );

  const extras = (
    <details className="group text-sm">
      <summary className="cursor-pointer list-none inline-flex items-center gap-1 text-primary font-medium">
        <ChevronRight className="h-4 w-4 transition-transform group-open:rotate-90" /> Detalhes do relatório
      </summary>
      <div className="mt-2 rounded-lg bg-muted/40 p-3 text-xs space-y-1" aria-label="Detalhes do relatório">
        <p>Filtros: {spec.filtrosAplicados.length ? spec.filtrosAplicados.join(" · ") : "Todos"}</p>
        {versao && (
          <p>
            Versão oficial: <strong>{versao.rotulo}</strong> — emitida em {new Date(versao.geradoEm).toLocaleString("pt-BR")} por {versao.responsavel}.
          </p>
        )}
      </div>
    </details>
  );

  return (
    <PainelEmail
      modelos={modelos}
      modeloId={modeloId}
      onTrocarModelo={trocarModelo}
      remetente={config.remetente}
      destinatarios={destinatarios}
      onDestinatarios={setDestinatarios}
      copia={copia}
      onCopia={setCopia}
      sugestoes={sugestoes}
      assunto={assunto}
      onAssunto={setAssunto}
      mensagem={mensagem}
      onMensagem={setMensagem}
      anexos={secaoAnexos}
      extras={extras}
      erro={erro}
      enviando={enviando}
      podeEnviar={!nenhumMarcado}
      rotuloEnviar={resultado && "falha" in resultado ? "Tentar novamente" : "Enviar"}
      onEnviar={enviar}
      onFechar={onFechar}
      sucesso={
        sucesso ? (
          <div className="space-y-3 text-center">
            <CheckCircle2 className="h-12 w-12 text-status-aprovado-fg mx-auto" />
            <p className="text-lg font-semibold">E-mail enviado para {resultado.envio.destinatarios.length + resultado.envio.copia.length} destinatário(s).</p>
            <button type="button" onClick={onFechar} className="bg-primary text-primary-foreground rounded-lg px-6 py-2.5 text-sm font-medium">
              Concluir
            </button>
          </div>
        ) : undefined
      }
    />
  );
}
