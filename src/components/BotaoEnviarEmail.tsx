import { useState } from "react";
import { useLocation } from "@tanstack/react-router";
import { Mail } from "lucide-react";
import type { RelatorioExportSpec } from "@/lib/relatorio-export";
import { ehPerfilGerdab, useAdminRole } from "@/lib/use-admin-role";
import type { TipoRelatorioEmail, VersaoOficialEnvio } from "@/lib/email-relatorios";
import { EnviarRelatorioEmail } from "@/components/EnviarRelatorioEmail";

/**
 * Fase 3 (HU01) — botão "Enviar por e-mail" para telas com exportação própria (Alterações, Suspensões,
 * NUPLA, Dashboard) e para o fim das emissões oficiais. Mesma regra de perfil do `ExportarRelatorio`:
 * só Analista e Gerência, nas telas da GERDAB.
 */
export function BotaoEnviarEmail<T>({
  tipo,
  spec,
  anexosExtras,
  versao,
  rotulo = "Enviar por e-mail",
  className,
  style,
}: {
  tipo: TipoRelatorioEmail;
  /** Função para montar a spec só no clique (telas que geram a spec sob demanda). */
  spec: RelatorioExportSpec<T> | (() => RelatorioExportSpec<T>);
  /** Anexos adicionais do mesmo e-mail, montados no clique. */
  anexosExtras?: () => RelatorioExportSpec<unknown>[];
  versao?: VersaoOficialEnvio;
  rotulo?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const perfil = useAdminRole(null);
  const { pathname } = useLocation();
  const [specAberta, setSpecAberta] = useState<RelatorioExportSpec<T> | null>(null);
  const [extras, setExtras] = useState<RelatorioExportSpec<unknown>[] | undefined>(undefined);
  if (!pathname.startsWith("/admin") || !ehPerfilGerdab(perfil)) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setExtras(anexosExtras?.());
          setSpecAberta(typeof spec === "function" ? spec() : spec);
        }}
        className={className ?? "inline-flex items-center gap-2 border border-border rounded-md px-3 py-2 text-sm font-medium hover:bg-muted"}
        style={style}
      >
        <Mail className="h-4 w-4" /> {rotulo}
      </button>
      {specAberta && <EnviarRelatorioEmail tipo={tipo} spec={specAberta} anexosExtras={extras} versao={versao} onFechar={() => setSpecAberta(null)} />}
    </>
  );
}
