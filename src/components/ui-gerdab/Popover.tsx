import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

/**
 * Menu flutuante renderizado em portal (`document.body`), posicionado abaixo do elemento de origem —
 * não é cortado por contêineres com `overflow-hidden` (ex.: cartões em sanfona). Fecha ao clicar fora
 * (fora do menu e da origem) ou com Esc; acompanha rolagem e redimensionamento.
 */
export function Popover({ ancora, aberto, onFechar, children, largura = 288 }: { ancora: RefObject<HTMLElement | null>; aberto: boolean; onFechar: () => void; children: ReactNode; largura?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    if (!aberto) return;
    const posicionar = () => {
      const r = ancora.current?.getBoundingClientRect();
      if (!r) return;
      const left = Math.min(r.left, window.innerWidth - largura - 8);
      const alturaMenu = ref.current?.offsetHeight ?? 260;
      const top = r.bottom + 4 + alturaMenu > window.innerHeight ? Math.max(8, r.top - 4 - alturaMenu) : r.bottom + 4;
      setPos({ top, left: Math.max(8, left) });
    };
    posicionar();
    window.addEventListener("scroll", posicionar, true);
    window.addEventListener("resize", posicionar);
    return () => {
      window.removeEventListener("scroll", posicionar, true);
      window.removeEventListener("resize", posicionar);
    };
  }, [aberto, ancora, largura]);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      const alvo = e.target as Node;
      if (ref.current?.contains(alvo) || ancora.current?.contains(alvo)) return;
      onFechar();
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onFechar();
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto, ancora, onFechar]);

  if (!aberto || typeof document === "undefined") return null;
  return createPortal(
    <div ref={ref} style={{ position: "fixed", top: pos?.top ?? -9999, left: pos?.left ?? -9999, width: largura, zIndex: 120, pointerEvents: "auto" }} className="max-h-72 overflow-y-auto rounded-lg border border-border bg-card p-2 shadow-elevated">
      {children}
    </div>,
    document.body,
  );
}
