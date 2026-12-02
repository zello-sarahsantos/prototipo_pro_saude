/**
 * Configurações › "E-mails enviados" — leitura UNIFICADA (sem cópia de dados) dos e-mails registrados:
 *  - envios de relatórios (HU01, `email-relatorios.ts`), inclusive o Comprovante de Rendimentos enviado pelo servidor;
 *  - cobranças de pendências (HU02, `notificacoes-pendencias.ts`): manual, lote, simulação e reenvio.
 */
import { TIPOS_RELATORIO_EMAIL, getEnviosEmail, type EnvioEmail } from "./email-relatorios";
import { getEmailsCobranca, type EmailCobranca } from "./notificacoes-pendencias";

export type OrigemEmailEnviado = "relatorio" | "cobranca";
export type SituacaoEmailEnviado = "enviado" | "falhou" | "reenviado";

export const ROTULO_SITUACAO_EMAIL: Record<SituacaoEmailEnviado, string> = { enviado: "Enviado", falhou: "Falhou", reenviado: "Reenviado" };
const ROTULO_ORIGEM_COBRANCA: Record<EmailCobranca["origem"], string> = { automatico: "automática", lote: "lote", manual: "manual" };

export interface EmailEnviado {
  id: string;
  dataHora: string;
  origem: OrigemEmailEnviado;
  tipo: string;
  remetente: string;
  destinatarios: string[];
  copia: string[];
  assunto: string;
  corpo: string;
  usuario: string;
  perfil: string;
  simulacao: boolean;
  situacao: SituacaoEmailEnviado;
  motivoFalha?: string;
  anexos: string[];
  versao?: string;
  formato?: string;
  registro: { origem: "relatorio"; envio: EnvioEmail } | { origem: "cobranca"; email: EmailCobranca };
}

function deRelatorio(e: EnvioEmail): EmailEnviado {
  return {
    id: e.id,
    dataHora: e.dataHora,
    origem: "relatorio",
    tipo: TIPOS_RELATORIO_EMAIL[e.tipo]?.rotulo ?? e.tipo,
    remetente: e.remetente,
    destinatarios: e.destinatarios,
    copia: e.copia,
    assunto: e.assunto,
    corpo: e.mensagem,
    usuario: e.usuario,
    perfil: e.perfil,
    simulacao: false,
    situacao: e.situacao,
    motivoFalha: e.motivoFalha,
    anexos: e.titulosAnexos ?? [e.titulo],
    versao: e.versao?.rotulo,
    formato: e.formato === "ambos" ? "PDF e Excel" : e.formato === "pdf" ? "PDF" : "Excel",
    registro: { origem: "relatorio", envio: e },
  };
}

function deCobranca(c: EmailCobranca): EmailEnviado {
  return {
    id: c.id,
    dataHora: c.dataHora,
    origem: "cobranca",
    tipo: `Cobrança de pendências — ${c.simulacao ? "simulação" : c.reenvioDe ? "reenvio" : ROTULO_ORIGEM_COBRANCA[c.origem]}`,
    remetente: c.remetente,
    destinatarios: c.enderecos ?? (c.destinatario.email ? [c.destinatario.email] : []),
    copia: c.copia ?? [],
    assunto: c.assunto,
    corpo: c.corpo,
    usuario: c.usuario,
    perfil: c.perfil,
    simulacao: c.simulacao,
    situacao: c.situacao === "falhou" ? "falhou" : c.reenvioDe ? "reenviado" : "enviado",
    motivoFalha: c.motivoFalha,
    anexos: [],
    registro: { origem: "cobranca", email: c },
  };
}

/** Todos os e-mails registrados, mais recentes primeiro. */
export function getEmailsEnviados(): EmailEnviado[] {
  return [...getEnviosEmail().map(deRelatorio), ...getEmailsCobranca().map(deCobranca)].sort((a, b) => b.dataHora.localeCompare(a.dataHora));
}
