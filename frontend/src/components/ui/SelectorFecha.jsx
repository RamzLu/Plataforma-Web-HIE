import React from "react";
import DatePicker, { registerLocale } from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { format, isToday, isValid } from "date-fns";
import es from "date-fns/locale/es";
import { Calendar, ChevronDown, Clock, X } from "lucide-react";
import { esHoraFutura } from "../../utils/programacion.js";
import "../../styles/ui/SelectorFecha.css";

registerLocale("es", es);

// Calendario y selector de hora de todo el CMS (el diseño es el de Noticias): un solo lugar para que sean iguales.

// "textoVacio" y no "placeholder": DatePicker pisa ese prop y el botón quedaría vacío.
const BotonSelector = React.forwardRef(({ value, onClick, icono, textoVacio, texto, etiqueta }, ref) => {
  const visible = texto || value || textoVacio;
  return (
    <button className="schedule-custom-btn" onClick={onClick} ref={ref} type="button" aria-label={`${etiqueta}: ${visible}`}>
      <span className="schedule-icon">{icono}</span>
      <span className="schedule-text">{visible}</span>
      <ChevronDown className="schedule-chevron" size={14} aria-hidden="true" />
    </button>
  );
});
BotonSelector.displayName = "BotonSelector";

const Calendario = ({ fecha, onChange, minDate, etiqueta }) => (
  <DatePicker
    selected={fecha}
    onChange={onChange}
    minDate={minDate}
    locale="es"
    dateFormat="dd/MM/yyyy"
    portalId="root-portal"
    customInput={
      <BotonSelector
        etiqueta={etiqueta}
        textoVacio="Elegir fecha"
        texto={fecha && isToday(fecha) ? "Hoy" : ""}
        icono={<Calendar size={16} aria-hidden="true" />}
      />
    }
  />
);

const Reloj = ({ fecha, onChange, filterTime, etiqueta }) => (
  <DatePicker
    selected={fecha}
    onChange={onChange}
    showTimeSelect
    showTimeSelectOnly
    filterTime={filterTime}
    timeIntervals={5}
    timeCaption="Hora"
    timeFormat="HH:mm"
    dateFormat="HH:mm"
    locale="es"
    portalId="root-portal"
    customInput={
      <BotonSelector etiqueta={etiqueta} textoVacio="Elegir hora" icono={<Clock size={16} aria-hidden="true" />} />
    }
  />
);

// Se arma con año, mes y día locales: new Date("2026-03-01") es UTC y en Argentina daría el día anterior.
const leerFecha = (texto) => {
  const partes = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto || "");
  const fecha = partes ? new Date(Number(partes[1]), Number(partes[2]) - 1, Number(partes[3])) : null;
  return fecha && isValid(fecha) ? fecha : null;
};

const leerHora = (texto) => {
  const partes = /^(\d{1,2}):(\d{2})/.exec(texto || "");
  return partes ? new Date(new Date().setHours(Number(partes[1]), Number(partes[2]), 0, 0)) : null;
};

/** Solo fecha, opcional. `valor` y lo que recibe onChange son "AAAA-MM-DD" (o ""). */
export const SelectorFecha = ({ valor, onChange, etiqueta }) => {
  const fecha = leerFecha(valor);
  return (
    <div className="schedule-picker-container">
      <Calendario fecha={fecha} onChange={(d) => onChange(d ? format(d, "yyyy-MM-dd") : "")} etiqueta={etiqueta} />
      {fecha && (
        <button type="button" className="schedule-quitar-btn" onClick={() => onChange("")} title="Quitar fecha" aria-label={`Quitar fecha: ${etiqueta}`}>
          <X size={15} aria-hidden="true" />
        </button>
      )}
    </div>
  );
};

/** Solo hora, opcional. `valor` y lo que recibe onChange son "HH:mm" (o ""). */
export const SelectorHora = ({ valor, onChange, etiqueta }) => {
  const hora = leerHora(valor);
  return (
    <div className="schedule-picker-container">
      <Reloj fecha={hora} onChange={(d) => onChange(d ? format(d, "HH:mm") : "")} etiqueta={etiqueta} />
      {hora && (
        <button type="button" className="schedule-quitar-btn" onClick={() => onChange("")} title="Quitar hora" aria-label={`Quitar hora: ${etiqueta}`}>
          <X size={15} aria-hidden="true" />
        </button>
      )}
    </div>
  );
};

/** Fecha y hora futuras para programar una publicación. `valor` es un Date (o null). */
export const SelectorProgramacion = ({ valor, onChange }) => (
  <div className="schedule-picker-container">
    <Calendario
      fecha={valor}
      onChange={(d) => {
        if (valor && d) d.setHours(valor.getHours(), valor.getMinutes());
        onChange(d);
      }}
      minDate={new Date()}
      etiqueta="Fecha de publicación"
    />
    <Reloj fecha={valor} onChange={onChange} filterTime={esHoraFutura} etiqueta="Hora de publicación" />
  </div>
);
