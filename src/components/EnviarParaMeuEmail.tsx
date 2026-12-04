import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { CheckCircle2, Loader2, Mail } from "lucide-react";
import type { RelatorioExportSpec } from "@/lib/relatorio-export";
import { enviarRelatorioPorEmail, mascararEmail, modeloPadraoDoTipo, preencherCampos } from "@/lib/email-relatorios";
import { anexosCandidatos } from "@/lib/anexos-email";
import { AnexosEmail } from "@/components/AnexosEmail";

/**
 * Fase 3 — HU01 §4.6 (Portal do Servidor): "Enviar para meu e-mail" do Comprovante de Rendimentos.
 * O destino é SEMPRE o e-mail cadastrado do próprio servidor (exibido mascarado, não editável) e o
 * arquivo é o mesmo do download, para o ano selecionado. Sem e-mail cadastrado, a opção fica
 * desabilitada com orientação para Meus Dados. A confirmação mostra o anexo (o PDF do ano), que o
 * servidor também pode baixar e visualizar. Envio simulado.
 */
export function EnviarParaMeuEmail<T>({ spec, email, nomeServidor }: { spec: RelatorioExportSpec<T>; email?: string; nomeServidor: string }) {
  const [confirmando, setConfirmando] = useState(false);
  const [estado, setEstado] = useState<"ocioso" | "enviando" | "enviado" | "falhou">("ocioso");

  if (!email) {
    return (
      <div className="text-xs text-muted-foreground max-w-xs">
        <button type="button" disabled className="inline-flex items-center gap-2 border border-border rounded-md px-3 py-2 text-sm font-medium opacity-50 cursor-not-allowed">
          <Mail className="h-4 w-4" /> Enviar para meu e-mail
        </button>
        <p className="mt-1">
          Você não tem e-mail cadastrado. Atualize em{" "}
          <Link to="/servidor/meus-dados" className="text-primary hover:underline">Meus Dados</Link>.
        </p>
      </div>
    );
  }

  async function enviar() {
    setEstado("enviando");
    const modelo = modeloPadraoDoTipo("comprovante_rendimentos");
    const campos = { "{periodo}": spec.competencia ?? "—", "{titulo}": spec.titulo };
    const r = await enviarRelatorioPorEmail({
      tipo: "comprovante_rendimentos",
      spec,
      destinatarios: [email!],
      copia: [],
      anexos: [{ specIndex: 0, formato: "pdf" }],
      assunto: modelo ? preencherCampos(modelo.assunto, campos) : spec.titulo,
      mensagem: modelo ? preencherCampos(modelo.corpo, campos) : "",
      modeloId: modelo?.id,
      usuario: nomeServidor,
      perfil: "Servidor",
    });
    setEstado("ok" in r && r.ok ? "enviado" : "falhou");
    setConfirmando(false);
  }

  return (
    <div className="text-sm space-y-1.5">
      {!confirmando ? (
        <button type="button" onClick={() => { setConfirmando(true); setEstado("ocioso"); }} className="inline-flex items-center gap-2 border border-border rounded-md px-3 py-2 text-sm font-medium hover:bg-muted">
          <Mail className="h-4 w-4" /> Enviar para meu e-mail
        </button>
      ) : (
        <div className="rounded-lg border border-border p-3 space-y-3 w-full max-w-md">
          <p>
            Enviar o comprovante de {spec.competencia} para <strong>{mascararEmail(email)}</strong>?
          </p>
          <AnexosEmail anexos={anexosCandidatos([spec as RelatorioExportSpec<unknown>]).filter((a) => a.formato === "pdf")} specs={[spec as RelatorioExportSpec<unknown>]} somenteLeitura rotulo="Anexo" />
          <div className="flex gap-2">
            <button type="button" onClick={enviar} disabled={estado === "enviando"} className="inline-flex items-center gap-1.5 bg-primary text-primary-foreground rounded-md px-3 py-1.5 text-xs font-medium">
              {estado === "enviando" && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Enviar
            </button>
            <button type="button" onClick={() => setConfirmando(false)} className="border border-border rounded-md px-3 py-1.5 text-xs font-medium">Cancelar</button>
          </div>
          <span className="inline-block rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 px-2 py-0.5 text-[11px] font-semibold">Simulação</span>
        </div>
      )}
      {estado === "enviado" && (
        <p className="text-xs text-status-aprovado-fg flex items-center gap-1" role="status">
          <CheckCircle2 className="h-3.5 w-3.5" /> Enviado para {mascararEmail(email)}.
        </p>
      )}
      {estado === "falhou" && <p className="text-xs text-destructive" role="alert">Não foi possível enviar agora. Tente novamente.</p>}
    </div>
  );
}
