import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { getHistoricoGeralModelos, type LinhaHistoricoModelos } from "@/lib/email-relatorios";
import { CamadaModal } from "@/components/ui-gerdab/CamadaModal";
import { ComparacaoVersoes } from "@/components/ui-gerdab/ComparacaoVersoes";
import { CampoFiltro, controleFiltro, noPeriodo } from "./FiltrosLinha";

/**
 * Configurações › "Histórico de alterações" (HU01): todas as ações sobre os modelos de e-mail, inclusive
 * de modelos já excluídos. Filtros por período, usuário, modelo e busca; a linha abre o detalhe com a
 * versão anterior (Antes / Depois) quando houver. Analista e Gerência.
 */
export function HistoricoAlteracoesModelos() {
  const [linhas, setLinhas] = useState<LinhaHistoricoModelos[]>([]);
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [usuario, setUsuario] = useState("");
  const [modelo, setModelo] = useState("");
  const [busca, setBusca] = useState("");
  const [aberta, setAberta] = useState<LinhaHistoricoModelos | null>(null);
  useEffect(() => setLinhas(getHistoricoGeralModelos()), []);

  const usuarios = useMemo(() => [...new Set(linhas.map((l) => l.usuario))].sort(), [linhas]);
  const modelos = useMemo(() => [...new Map(linhas.map((l) => [l.modeloId, `${l.modeloNome}${l.excluido ? " (excluído)" : ""}`])).entries()], [linhas]);
  const termo = busca.trim().toLowerCase();
  const filtradas = linhas.filter(
    (l) =>
      noPeriodo(l.dataHora, de, ate) &&
      (!usuario || l.usuario === usuario) &&
      (!modelo || l.modeloId === modelo) &&
      (!termo || `${l.modeloNome} ${l.acao} ${l.usuario} ${l.perfil}`.toLowerCase().includes(termo)),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <CampoFiltro rotulo="De">
          <input type="date" value={de} onChange={(e) => setDe(e.target.value)} className={controleFiltro} />
        </CampoFiltro>
        <CampoFiltro rotulo="Até">
          <input type="date" value={ate} onChange={(e) => setAte(e.target.value)} className={controleFiltro} />
        </CampoFiltro>
        <CampoFiltro rotulo="Usuário">
          <select value={usuario} onChange={(e) => setUsuario(e.target.value)} className={controleFiltro}>
            <option value="">Todos</option>
            {usuarios.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </CampoFiltro>
        <CampoFiltro rotulo="Modelo">
          <select value={modelo} onChange={(e) => setModelo(e.target.value)} className={controleFiltro}>
            <option value="">Todos</option>
            {modelos.map(([id, nome]) => (
              <option key={id} value={id}>
                {nome}
              </option>
            ))}
          </select>
        </CampoFiltro>
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar" aria-label="Buscar" className="ml-auto w-full sm:w-72 rounded-lg border border-input bg-card px-3 py-2 text-sm" />
      </div>

      <div className="bg-card rounded-xl border border-border shadow-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs text-muted-foreground">
            <tr>
              <th className="text-left px-4 py-2">Data/hora</th>
              <th className="text-left px-4 py-2">Usuário</th>
              <th className="text-left px-4 py-2">Perfil</th>
              <th className="text-left px-4 py-2">Modelo</th>
              <th className="text-left px-4 py-2">Ação</th>
            </tr>
          </thead>
          <tbody>
            {filtradas.map((l) => (
              <tr key={l.id} onClick={() => setAberta(l)} className="border-t border-border cursor-pointer hover:bg-muted/30">
                <td className="px-4 py-2 whitespace-nowrap">{new Date(l.dataHora).toLocaleString("pt-BR")}</td>
                <td className="px-4 py-2">{l.usuario}</td>
                <td className="px-4 py-2 text-muted-foreground">{l.perfil}</td>
                <td className="px-4 py-2">
                  {l.modeloNome}
                  {l.excluido && <span className="ml-1 text-xs text-muted-foreground">(excluído)</span>}
                </td>
                <td className="px-4 py-2">{l.acao}</td>
              </tr>
            ))}
            {filtradas.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">
                  Nenhum registro.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {aberta && (
        <CamadaModal titulo="Detalhe da alteração" onFechar={() => setAberta(null)}>
          <div className="bg-card text-foreground rounded-2xl shadow-elevated max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <header className="px-6 py-4 border-b border-border flex items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">{aberta.acao}</h2>
                <p className="text-xs text-muted-foreground">
                  {aberta.modeloNome}
                  {aberta.excluido && " (excluído)"}
                </p>
              </div>
              <button type="button" onClick={() => setAberta(null)} aria-label="Fechar" className="p-1 hover:bg-muted rounded-md">
                <X className="h-4 w-4" />
              </button>
            </header>
            <div className="p-6 space-y-3 text-sm">
              <p>
                {new Date(aberta.dataHora).toLocaleString("pt-BR")} · Realizado por <strong>{aberta.usuario}</strong> ({aberta.perfil})
              </p>
              {aberta.categoria === "conteudo" && <ComparacaoVersoes antes={aberta.antes} depois={aberta.depois} />}
            </div>
          </div>
        </CamadaModal>
      )}
    </div>
  );
}
