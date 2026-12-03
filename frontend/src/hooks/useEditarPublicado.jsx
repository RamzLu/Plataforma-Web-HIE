import { useRef, useState } from "react";
import { CmsDeleteModal } from "../components/cms/CmsModals";
import { comoVersionPublicada, edicionDescartadaFuera, registroReal } from "../utils/publicacion";

/**
 * Botón "Editar" de un contenido publicado cuya edición rechazada está en la Papelera.
 *
 * El registro guarda la edición descartada, no lo publicado: si el formulario se abriera con esos datos, el CM
 * editaría sobre algo que el portal nunca mostró. Por eso se avisa, el formulario se abre con lo publicado y la
 * edición de la Papelera se borra recién al guardar (`antesDeGuardar`): si el CM cancela, no pierde nada.
 * En cualquier otro caso abre el formulario directamente.
 *
 *   editarPublicado(item)  llamada a la API (PATCH /cms/<módulo>/:id/editar-publicado): descarta esa edición
 *   abrir(item)            abre el formulario de edición con ese registro
 *   mapear(publicada)      pasa lo que manda el servidor al formato de la vista (si hace falta)
 */
export const useEditarPublicado = ({ editarPublicado, abrir, mapear }) => {
  const [porConfirmar, setPorConfirmar] = useState(null);
  // Registro cuya edición en la Papelera se reemplaza si se guarda el formulario abierto.
  const porReemplazar = useRef(null);

  const pedirEditar = (item) => {
    porReemplazar.current = null;
    if (edicionDescartadaFuera(item)) setPorConfirmar(registroReal(item));
    else abrir(registroReal(item));
  };

  const confirmar = () => {
    const item = porConfirmar;
    setPorConfirmar(null);
    porReemplazar.current = item;
    // Lo que el formulario muestra es lo publicado: nada de la edición rechazada (motivo, fecha, estado pedido).
    abrir({
      ...comoVersionPublicada(item, mapear),
      estado: "PUBLICADO",
      status: "PUBLICADO",
      requestedEstado: null,
      rejectionReason: null,
      motivoRechazo: null,
      fechaPublicacion: null,
    });
  };

  /** Hay que esperarlo antes de guardar una edición: descarta la de la Papelera solo si es la de ese registro. */
  const antesDeGuardar = async (id) => {
    const item = porReemplazar.current;
    if (!item || String(item.id) !== String(id)) return;
    await editarPublicado(item);
    porReemplazar.current = null;
  };

  const modal = porConfirmar ? (
    <CmsDeleteModal
      isOpen
      onClose={() => setPorConfirmar(null)}
      onConfirm={confirmar}
      title="¿Empezar una edición nueva?"
      message={
        <>
          Tenés en la <strong>Papelera</strong> una edición de este contenido que fue rechazada. Vas a editar lo que está
          publicado y, <strong>cuando guardes</strong>, esa edición se borra y no vas a poder restaurarla.
          <br />
          <br />
          Si cancelás sin guardar, sigue en la Papelera.
        </>
      }
      confirmText="EDITAR LO PUBLICADO"
    />
  ) : null;

  return { pedirEditar, antesDeGuardar, modal };
};
