import { useMemo, useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { analistaReferencia, gerenteReferencia } from "@/lib/mock-data";
import { useAdminRole } from "@/lib/use-admin-role";
import { emailValido, getConfiguracaoEmail, modeloPadraoDoTipo, modelosDoTipo, type ModeloEmail } from "@/lib/email-relatorios";
import { diaLocal, enviarCobrancaManual, montarEmail, reenviarCobranca, type EmailCobranca, type PendenciaNotificavel } from "@/lib/notificacoes-pendencias";
import { PainelEmail } from "@/components/PainelEmail";

/**
 * Fase 4 (HU02) — cobrança manual de pendências pelo painel "Email" (ficha do servidor, Planilhas das
 * associações). Modelo "Cobrança de pendências", destinatário do cadastro, corpo com as pendências do
 * destinatário. Ao enviar, cada pendência registra o aviso "Manual". Sem anexo; envio simulado.
 */
export function EnviarCobrancaEmail({
  pendencias,
  reenvio,
  onFechar,
  onEnviado,
}: {
  pendencias: PendenciaNotificavel[];
  /** Reenvio de um e-mail já registrado (Configurações › E-mails enviados): parte do texto e dos endereços dele. */
  reenvio?: EmailCobranca;
  onFechar: () => void;
  onEnviado?: () => void;
}) {
  const perfil = useAdminRole("gerencia");
  const usuario = perfil === "gerencia" ? gerenteReferencia : analistaReferencia;
  const config = useMemo(() => getConfiguracaoEmail(), []);
  const modelos = useMemo(() => modelosDoTipo("cobranca_pendencias"), []);
  const destinatario = pendencias[0]?.destinatario ?? reenvio?.destinatario;
  const hoje = diaLocal(new Date());

  const conteudoDe = (m?: ModeloEmail) => montarEmail(destinatario!, pendencias.map((p) => ({ p, tipoAviso: "manual" as const })), hoje, m);
  const padrao = reenvio ? modelos.find((m) => m.id === reenvio.modeloId) ?? modeloPadraoDoTipo("cobranca_pendencias") : modeloPadraoDoTipo("cobranca_pendencias");
  const inicial = useMemo(() => (reenvio ? { assunto: reenvio.assunto, corpo: reenvio.corpo } : conteudoDe(padrao)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const [modeloId, setModeloId] = useState(padrao?.id);
  const [destinatarios, setDestinatarios] = useState<string[]>(reenvio ? (reenvio.enderecos ?? (reenvio.destinatario.email ? [reenvio.destinatario.email] : [])) : destinatario?.email ? [destinatario.email] : []);
  const [copia, setCopia] = useState<string[]>(reenvio?.copia ?? []);
  const [assunto, setAssunto] = useState(inicial.assunto);
  const [mensagem, setMensagem] = useState(inicial.corpo);
  const [erro, setErro] = useState("");
  const [enviado, setEnviado] = useState<EmailCobranca | null>(null);

  function trocarModelo(m: ModeloEmail) {
    // No reenvio sem pendências abertas, a lista vem do e-mail original (não há como remontá-la).
    if (pendencias.length === 0) return setModeloId(m.id);
    const c = conteudoDe(m);
    setModeloId(m.id);
    setAssunto(c.assunto);
    setMensagem(c.corpo);
  }

  function enviar() {
    if (destinatarios.length === 0) return setErro("Informe pelo menos um destinatário.");
    const invalidos = [...destinatarios, ...copia].filter((e) => !emailValido(e));
    if (invalidos.length) return setErro(`Endereço inválido: ${invalidos.join(", ")}.`);
    if (!assunto.trim()) return setErro("Informe o assunto.");
    setErro("");
    const dados = { assunto, corpo: mensagem, enderecos: destinatarios, copia, usuario, perfil: perfil === "gerencia" ? "Gerência" : "Analista", modeloId };
    const e = reenvio ? reenviarCobranca(reenvio, dados) : enviarCobrancaManual(pendencias, dados);
    onEnviado?.();
    if (e.situacao === "falhou") setErro(e.motivoFalha ?? "Falha na entrega.");
    else setEnviado(e);
  }

  if (!destinatario) return null;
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
      assunto={assunto}
      onAssunto={setAssunto}
      mensagem={mensagem}
      onMensagem={setMensagem}
      erro={
        erro ? (
          <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive flex items-center gap-1.5" role="alert">
            <XCircle className="h-4 w-4 shrink-0" /> {erro}
          </p>
        ) : null
      }
      onEnviar={enviar}
      onFechar={onFechar}
      sucesso={
        enviado ? (
          <div className="space-y-3 text-center">
            <CheckCircle2 className="h-12 w-12 text-status-aprovado-fg mx-auto" />
            <p className="text-lg font-semibold">{reenvio ? "Cobrança reenviada" : "Cobrança enviada"} a {destinatario.nome}.</p>
            <button type="button" onClick={onFechar} className="bg-primary text-primary-foreground rounded-lg px-6 py-2.5 text-sm font-medium">
              Concluir
            </button>
          </div>
        ) : undefined
      }
    />
  );
}
