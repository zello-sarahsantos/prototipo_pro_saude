import type { ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";

/**
 * Camada de modal única do protótipo (sobre o Dialog do Radix): fundo escurecido e desfocado igual ao das
 * modais do Dashboard (`.camada-modal-fundo`) e empilhamento correto — uma camada aberta sobre outra
 * (ex.: painel "Email" sobre o "Histórico de relatórios") só fecha a de cima, por "Voltar"/"Cancelar"/Esc;
 * clique fora não fecha. Ao fechar, o foco volta para a camada de baixo.
 */
export function CamadaModal({
  titulo,
  onFechar,
  children,
  alinharBaseNoCelular = false,
}: {
  /** Nome acessível da camada (lido por leitores de tela). */
  titulo: string;
  onFechar: () => void;
  children: ReactNode;
  alinharBaseNoCelular?: boolean;
}) {
  return (
    <DialogPrimitive.Root open onOpenChange={(v) => !v && onFechar()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="camada-modal-fundo fixed inset-0 z-[100]" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onPointerDownOutside={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
          className={`fixed inset-0 z-[100] flex justify-center overflow-y-auto outline-none ${alinharBaseNoCelular ? "items-end sm:items-center p-0 sm:p-4" : "items-center p-4"}`}
        >
          <DialogPrimitive.Title className="sr-only">{titulo}</DialogPrimitive.Title>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
