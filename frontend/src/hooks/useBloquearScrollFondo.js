import { useEffect } from "react";

/**
 * Mientras `activo` sea true (un modal abierto), la página de atrás no se desplaza: la rueda del mouse o el dedo
 * mueven solo el contenido del modal. Al cerrar se devuelve todo como estaba.
 */
export const useBloquearScrollFondo = (activo) => {
  useEffect(() => {
    if (!activo) return undefined;
    const { body, documentElement: html } = document;
    const anterior = { html: html.style.overflow, gutter: html.style.scrollbarGutter, body: body.style.overflow };

    // Se reserva el lugar de la barra aunque se oculte: sin esto la página y el header fijo se corren ~15px.
    // (Un padding-right en el body no alcanza: no mueve los elementos con position: fixed, como el header.)
    html.style.scrollbarGutter = "stable";
    // Hay que bloquear los dos: <html> tiene overflow-x: hidden, así que el overflow del body no pasa a la ventana
    // y el que se desplaza es <html>.
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";

    return () => {
      html.style.overflow = anterior.html;
      html.style.scrollbarGutter = anterior.gutter;
      body.style.overflow = anterior.body;
    };
  }, [activo]);
};
