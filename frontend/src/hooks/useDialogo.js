import { useEffect, useRef } from "react";

const ENFOCABLES =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])';

/**
 * Ventanas emergentes usables con teclado y lector de pantalla (WCAG 2.1.2, 2.4.3):
 * al abrir lleva el foco adentro, Tab no se escapa de la ventana y al cerrar el foco vuelve
 * a donde estaba. Con `onCerrar`, Escape también la cierra.
 *
 * Uso: const ref = useDialogo(abierto, cerrar);
 *      <div ref={ref} role="dialog" aria-modal="true" aria-label="..." tabIndex={-1}>
 */
export const useDialogo = (abierto, onCerrar) => {
  const ref = useRef(null);
  const cerrarRef = useRef(onCerrar);

  useEffect(() => {
    cerrarRef.current = onCerrar;
  }, [onCerrar]);

  useEffect(() => {
    const dialogo = ref.current;
    if (!abierto || !dialogo) return undefined;

    const anterior = document.activeElement;
    const enfocables = () =>
      [...dialogo.querySelectorAll(ENFOCABLES)].filter((el) => el.getClientRects().length > 0);

    (enfocables()[0] || dialogo).focus({ preventScroll: true });

    const alTeclear = (e) => {
      if (e.key === "Escape" && cerrarRef.current) {
        e.stopPropagation();
        cerrarRef.current();
        return;
      }
      if (e.key !== "Tab") return;
      const lista = enfocables();
      if (lista.length === 0) {
        e.preventDefault();
        return;
      }
      const primero = lista[0];
      const ultimo = lista[lista.length - 1];
      if (e.shiftKey && (document.activeElement === primero || document.activeElement === dialogo)) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault();
        primero.focus();
      }
    };

    dialogo.addEventListener("keydown", alTeclear);
    return () => {
      dialogo.removeEventListener("keydown", alTeclear);
      if (anterior instanceof HTMLElement && document.contains(anterior)) {
        anterior.focus({ preventScroll: true });
      }
    };
  }, [abierto]);

  return ref;
};
