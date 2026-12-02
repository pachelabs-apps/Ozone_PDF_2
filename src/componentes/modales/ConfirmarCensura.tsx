// Confirmación antes de guardar con censuras: lo que está debajo se borra del archivo para siempre.
import { EyeOff } from "lucide-react";
import { T } from "../../i18n";

type Props = { zonas: number; alCancelar: () => void; alConfirmar: () => void };

export default function ConfirmarCensura({ zonas, alCancelar, alConfirmar }: Props) {
  return (
        <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="titulo-censura">
          <div className="modal__caja">
            <h2 id="titulo-censura"><EyeOff size={20} aria-hidden /> {T("Censura definitiva")}</h2>
            <p>{T("Hay {n} zonas marcadas para censurar. Al guardar, el texto, las imágenes y los dibujos que estén debajo se borran del archivo y no se pueden recuperar.", { n: zonas })}</p>
            <div className="modal__botones">
              <span className="espacio" />
              <button className="boton boton--suave" onClick={alCancelar}>{T("Cancelar")}</button>
              <button className="boton boton--peligro" onClick={alConfirmar}>{T("Censurar y guardar")}</button>
            </div>
          </div>
        </div>
  );
}
