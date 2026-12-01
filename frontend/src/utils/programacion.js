// Programar una publicación: la fecha y hora tienen que ser futuras.
// El servidor aplica la misma regla (validation/comunes.js, exigirFechaSiProgramado) con un minuto de margen
// por la diferencia de reloj entre el navegador y el servidor.

const MARGEN_MS = 60 * 1000;

/** Para el selector de hora (filterTime): solo se ofrecen horarios que todavía no pasaron. */
export const esHoraFutura = (hora) => hora instanceof Date && hora.getTime() > Date.now();

/** ¿Se puede programar para esta fecha? (no vacía y no en el pasado). */
export const esFechaProgramable = (fecha) =>
  fecha instanceof Date && !Number.isNaN(fecha.getTime()) && fecha.getTime() >= Date.now() - MARGEN_MS;

export const MENSAJE_FECHA_PASADA = "La fecha programada ya pasó: elegí una fecha y hora futuras.";
