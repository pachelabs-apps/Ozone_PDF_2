import { useState } from "react";
import { T } from "../i18n";

export default function ModalClave(p: { error: boolean; propietario?: boolean; alProbar: (c: string) => void; alCancelar: () => void }) {
  const [clave, setClave] = useState("");
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="titulo-clave">
      <form className="modal__caja" onSubmit={(e) => { e.preventDefault(); p.alProbar(clave); }}>
        <h2 id="titulo-clave">{T(p.propietario ? "Contraseña de propietario" : "Este PDF tiene contraseña")}</h2>
        <input className="campo" type="password" autoFocus value={clave} onChange={(e) => setClave(e.target.value)} placeholder={T("Contraseña")} aria-label={T("Contraseña")} />
        {p.error && <p className="error">{T("Contraseña incorrecta.")}</p>}
        <div className="modal__botones">
          <span className="espacio" />
          <button type="button" className="boton boton--suave" onClick={p.alCancelar}>{T("Cancelar")}</button>
          <button className="boton boton--primario" disabled={!clave}>{T("Aceptar")}</button>
        </div>
      </form>
    </div>
  );
}
