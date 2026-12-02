// Aviso al abrir un PDF con restricciones de su autor o con firma digital (válida o ya alterada).
import { BadgeCheck, ShieldAlert } from "lucide-react";
import { T } from "../../i18n";
import type { Seguridad } from "../../motor/motor";

type Props = { s: Seguridad; alCerrar: () => void; alTengoClave: () => void; alUsarIgual: () => void };

export default function AvisoSeguridad({ s, alCerrar, alTengoClave, alUsarIgual }: Props) {
  return (
        <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="titulo-seg">
          <div className="modal__caja modal__caja--seguridad">
            {s.restringido ? (
              <>
                <h2 id="titulo-seg"><ShieldAlert size={22} aria-hidden /> {T("Este PDF tiene restricciones")}</h2>
                <p>{T("Su autor pidió que no se modifique: no se puede anotar, firmar, unir ni cambiarle páginas sin la contraseña de permisos. Si tenés derecho a usarlo así (por ejemplo, es tuyo o lo necesitás para un trámite), podés usarlo igual.")}</p>
                <p className="modal__ayuda">{s.permisos.copiar && s.permisos.imprimir ? T("Sí podés copiar el texto e imprimirlo.")
                  : s.permisos.copiar ? T("Sí podés copiar el texto.") : s.permisos.imprimir ? T("Sí podés imprimirlo.") : ""}
                  </p>
              </>
            ) : s.firma === "valida" ? (
              <>
                <h2 id="titulo-seg"><BadgeCheck size={22} aria-hidden /> {T("Este PDF tiene firma digital")}</h2>
                <p>{T("Podés verlo y usar las herramientas, pero el archivo que guardes NO va a tener una firma válida: cualquier cambio la invalida (en Acrobat aparece como alterada), y al unir o extraer páginas se pierde.")}</p>
                <p className="modal__ayuda">{T("El original no se modifica y sigue firmado: para trámites o para mandarlo como documento firmado, usá siempre el original.")}</p>
              </>
            ) : (
              <>
                <h2 id="titulo-seg"><ShieldAlert size={22} aria-hidden /> {T("La firma digital ya no es válida")}</h2>
                <p>{T("Este PDF tiene una firma digital, pero el archivo se modificó después de firmarse (por ejemplo, es una copia unida o comprimida). Aunque se vea el sello de la firma, no sirve como documento firmado.")}</p>
                <p className="modal__ayuda">{T("Si necesitás el documento firmado, pedí el original a quien lo firmó.")}</p>
              </>
            )}
            <div className="modal__botones">
              {s.restringido && <button className="boton boton--suave" onClick={alTengoClave}>{T("Tengo la contraseña")}</button>}
              {s.restringido && <button className="boton boton--suave" onClick={() => {
                if (!window.confirm(T("Su autor pidió que no se modifique este PDF. Seguí solo si tenés derecho a usarlo así (por ejemplo, es tuyo o lo necesitás para un trámite). ¿Usarlo igual?"))) return;
                alUsarIgual();
              }}>{T("Usarlo igual")}</button>}
              <span className="espacio" />
              <button className="boton boton--primario" autoFocus onClick={alCerrar}>{T("Entendido")}</button>
            </div>
          </div>
        </div>
  );
}
