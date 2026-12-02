/**
 * Parâmetros do sistema (tela da Gerência): valores do grupo "Cálculo do reembolso" e histórico de
 * alterações dos grupos "Cálculo do reembolso" e "E-mail institucional" (append-only, com justificativa).
 * A régua de lembretes guarda o próprio histórico em `notificacoes-pendencias.ts`.
 * Antes ficavam só em memória (sumiam ao recarregar). Valores demonstrativos.
 */
import { anexarEvento } from "./auditoria";
import { PROSAUDE_STORAGE_KEYS } from "./prosaude-storage";

export type GrupoParametros = "calculo" | "email";

export interface ValoresCalculo {
  teto: string;
  percentual: string;
  idadeFilho: string;
  idadeEnteado: string;
}

export const ROTULO_CALCULO: Record<keyof ValoresCalculo, string> = {
  teto: "Teto máximo de reembolso por família",
  percentual: "Percentual de reembolso",
  idadeFilho: "Limite de idade — filhos",
  idadeEnteado: "Limite de idade — enteados",
};

const CALCULO_PADRAO: ValoresCalculo = { teto: "R$ 4.000,00", percentual: "90%", idadeFilho: "21 / 24 anos", idadeEnteado: "21 / 24 anos" };

export interface AlteracaoParametro {
  dataHora: string;
  usuario: string;
  grupo: GrupoParametros;
  parametro: string;
  de: string;
  para: string;
  justificativa: string;
}

const HISTORICO_INICIAL: AlteracaoParametro[] = [
  { dataHora: "2026-01-02T09:10:00-03:00", usuario: "Rebeca M.", grupo: "calculo", parametro: "Percentual de reembolso", de: "85%", para: "90%", justificativa: "Adequação ao normativo interno DG-002/2026." },
  { dataHora: "2026-03-15T14:22:00-03:00", usuario: "Erandir L.", grupo: "calculo", parametro: "Teto máximo de reembolso por família", de: "R$ 3.500,00", para: "R$ 4.000,00", justificativa: "Reajuste aprovado em reunião de 14/03/2026." },
];

interface Armazenado {
  calculo: ValoresCalculo;
  historico: AlteracaoParametro[];
}

function ler(): Armazenado {
  const padrao = { calculo: CALCULO_PADRAO, historico: HISTORICO_INICIAL };
  if (typeof window === "undefined") return padrao;
  try {
    const raw = localStorage.getItem(PROSAUDE_STORAGE_KEYS.parametrosSistema);
    return raw ? { ...padrao, ...(JSON.parse(raw) as Partial<Armazenado>) } : padrao;
  } catch {
    return padrao;
  }
}
function gravar(a: Armazenado) {
  if (typeof window !== "undefined") localStorage.setItem(PROSAUDE_STORAGE_KEYS.parametrosSistema, JSON.stringify(a));
}

export function getValoresCalculo(): ValoresCalculo {
  return ler().calculo;
}

export function getHistoricoParametros(grupo: GrupoParametros): AlteracaoParametro[] {
  return ler().historico.filter((h) => h.grupo === grupo);
}

/** Registra no histórico do grupo as mudanças `[parametro, de, para]` (uma justificativa para todas). */
export function registrarAlteracoes(grupo: GrupoParametros, mudancas: [string, string, string][], justificativa: string, usuario: string) {
  const a = ler();
  const dataHora = new Date().toISOString();
  gravar({ ...a, historico: mudancas.reduce((h, [parametro, de, para]) => anexarEvento(h, { dataHora, usuario, grupo, parametro, de, para, justificativa }), a.historico) });
}

/** Salva o grupo Cálculo do reembolso e devolve as mudanças registradas. */
export function salvarCalculo(novos: ValoresCalculo, justificativa: string, usuario: string): [string, string, string][] {
  const atual = getValoresCalculo();
  const mudancas = (Object.keys(novos) as (keyof ValoresCalculo)[])
    .filter((k) => novos[k].trim() !== atual[k])
    .map((k): [string, string, string] => [ROTULO_CALCULO[k], atual[k], novos[k].trim()]);
  if (mudancas.length === 0) return [];
  const a = ler();
  gravar({ ...a, calculo: { ...novos } });
  registrarAlteracoes("calculo", mudancas, justificativa, usuario);
  return mudancas;
}
