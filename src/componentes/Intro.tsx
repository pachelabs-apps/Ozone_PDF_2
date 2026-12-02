// Presentación al abrir: la marca de Ozone PDF o, en la versión de un organismo, su logo y su nombre
// (con la sigla que gira y se convierte en el logo). Se toca para saltearla.
import { T } from "../i18n";
import { marca, esOrganismo } from "../marca";

export default function Intro({ alCerrar }: { alCerrar: () => void }) {
  return (
        <div className={"intro" + (esOrganismo(marca) && marca.sigla ? " intro--sigla" : "")} aria-hidden onClick={alCerrar}>
          {esOrganismo(marca) ? (
            // versión de un organismo: su logo y su nombre al frente; Ozone PDF y Pache Labs, chico
            <div className="intro__marca intro__marca--organismo">
              {marca.sigla ? (
                <div className="intro__giro">
                  <span className="intro__sigla">{marca.sigla}</span>
                  <img className="intro__logo" src={marca.logoClaro} alt="" width={120} height={120} />
                </div>
              ) : <img className="intro__logo" src={marca.logoClaro} alt="" width={120} height={120} />}
              <p className="intro__nombre">{marca.subtitulo}</p>
              <p className="intro__de">{marca.nombre} · {T("Desarrollado por")} Pache Labs</p>
            </div>
          ) : (
          <div className="intro__marca">
            <div className="intro__frasco">
              <img src="/img/intro-avatar-solo.png" alt="" width={140} height={140} />
              <span className="burbuja b1" /><span className="burbuja b2" /><span className="burbuja b3" />
              <span className="burbuja b4">&lt;&gt;</span>
            </div>
            <p className="intro__nombre">Ozone<span>.</span>PDF</p>
            <p className="intro__de">Pache Labs</p>
          </div>
          )}
        </div>
  );
}
