import { PencilLine } from "lucide-react";
import "../../styles/ui/MarcaEditado.css";

/** "Editado": el contenido se modificó después de cargarlo. La misma marca en todas las listas del CMS y del Admin. */
const MarcaEditado = () => (
  <span className="marca-editado" title="Se modificó después de cargarlo">
    <PencilLine size={11} strokeWidth={2.4} aria-hidden="true" />
    Editado
  </span>
);

export default MarcaEditado;
