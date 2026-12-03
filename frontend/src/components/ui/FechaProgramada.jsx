import { estaProgramado } from "../../utils/publicacion";
import { fechaCorta } from "../../utils/fechas";

/** "Para: 06/12/2026 - 10:00 hs", debajo del estado de lo programado (o de lo que espera que se apruebe su programación). */
const FechaProgramada = ({ item }) => {
  if (!estaProgramado(item)) return null;
  const hora = new Date(item.fechaPublicacion).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });
  return (
    <span style={{ display: "block", marginTop: "4px", fontSize: "0.75rem", color: "#64748b", whiteSpace: "nowrap" }}>
      Para: {fechaCorta(item.fechaPublicacion)} - {hora} hs
    </span>
  );
};

export default FechaProgramada;
