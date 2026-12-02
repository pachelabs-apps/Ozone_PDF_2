// "¿Guardar los cambios?" al cerrar un PDF con cambios sin guardar.
import { T } from "../../i18n";

type Props = { nombre: string; alCancelar: () => void; alCerrarSinGuardar: () => void; alGuardar: () => void };

export default function PreguntaGuardar({ nombre, alCancelar, alCerrarSinGuardar, alGuardar }: Props) {
  return (
        <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="titulo-cerrar" onPointerDown={(e) => e.target === e.currentTarget && alCancelar()}>
          <div className="modal__caja">
            <h2 id="titulo-cerrar">{T("¿Guardar los cambios?")}</h2>
            <p>{T("Hiciste cambios en “{n}”. Si cerrás sin guardar, se pierden.", { n: nombre })}</p>
            <div className="modal__botones">
              <button className="boton boton--suave" onClick={alCancelar}>{T("Cancelar")}</button>
              <span className="espacio" />
              <button className="boton boton--suave" onClick={alCerrarSinGuardar}>{T("Cerrar sin guardar")}</button>
              <button className="boton boton--primario" autoFocus onClick={alGuardar}>{T("Guardar")}</button>
            </div>
          </div>
        </div>
  );
}
