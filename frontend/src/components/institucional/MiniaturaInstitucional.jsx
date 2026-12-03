import { ListOrdered, Share2, UserRound } from "lucide-react";
import fotoSede from "../../assets/foto-sede.jpg";

const ICONOS = { ORDEN: ListOrdered, REDES: Share2, AUTORIDAD: UserRound };

/** Miniatura de la fila en las listas de Institucional: la foto o un ícono si no tiene. */
const MiniaturaInstitucional = ({ item }) => {
  const src = item.imagenUrl || (item.tipo === "SEDE" ? fotoSede : null);
  if (src) return <img src={src} alt="" className="cg-miniatura" />;
  const Icono = ICONOS[item.tipo];
  return (
    <span className="cg-miniatura inst-miniatura-icono" aria-hidden="true">
      <Icono size={20} />
    </span>
  );
};

export default MiniaturaInstitucional;
