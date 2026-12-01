import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { CmsDeleteModal } from "../components/cms/CmsModals";
import { edicionDescartadaFuera } from "../utils/publicacion";
import { mensajeDeError } from "../utils/mensajeDeError";

/**
 * Botón "Editar" de un contenido publicado cuya edición rechazada está en la Papelera.
 *
 * El registro guarda la edición descartada, no lo publicado: si el formulario se abriera con esos datos, el CM
 * editaría sobre algo que el portal nunca mostró. Por eso, antes de abrirlo, se pide confirmación, el servidor
 * descarta esa edición (lo mismo que pasaría a los 15 días) y el formulario se abre con lo publicado, recargado.
 * En cualquier otro caso abre el formulario directamente.
 *
 *   editarPublicado(item)  llamada a la API (PATCH /cms/<módulo>/:id/editar-publicado)
 *   recargar()             vuelve a pedir la lista del módulo
 *   lista                  la lista que muestra la vista (para encontrar el registro ya recargado)
 *   abrir(item)            abre el formulario de edición con ese registro
 */
export const useEditarPublicado = ({ editarPublicado, recargar, lista, abrir }) => {
  const [porConfirmar, setPorConfirmar] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  // Registro cuyo formulario hay que abrir apenas la lista recargada lo traiga como versión publicada.
  const idPorAbrir = useRef(null);

  useEffect(() => {
    if (idPorAbrir.current == null) return;
    const item = (lista || []).find((i) => String(i?.id) === String(idPorAbrir.current));
    if (item && !item.edicionEnPapelera) {
      idPorAbrir.current = null;
      abrir(item);
    }
  }, [lista, abrir]);

  const pedirEditar = (item) => (edicionDescartadaFuera(item) ? setPorConfirmar(item) : abrir(item));

  const confirmar = async () => {
    if (!porConfirmar) return;
    setOcupado(true);
    try {
      await editarPublicado(porConfirmar);
      // Antes de recargar: la lista nueva puede llegar en cuanto termina el pedido.
      idPorAbrir.current = porConfirmar.id;
      await recargar();
      setPorConfirmar(null);
    } catch (error) {
      idPorAbrir.current = null;
      toast.error(mensajeDeError(error, "No se pudo preparar la edición."));
    } finally {
      setOcupado(false);
    }
  };

  const modal = porConfirmar ? (
    <CmsDeleteModal
      isOpen
      onClose={() => !ocupado && setPorConfirmar(null)}
      onConfirm={confirmar}
      loading={ocupado}
      title="¿Editar la versión publicada?"
      message={
        <>
          La edición que rechazó el administrador está en la <strong>Papelera</strong>. Para editar lo que se ve hoy en el
          portal, esa edición se <strong>descarta definitivamente</strong> (ya no se va a poder restaurar).
        </>
      }
      confirmText="DESCARTAR Y EDITAR"
    />
  ) : null;

  return { pedirEditar, modal };
};
