// Menú de ajustes del celular (engranaje): idioma, tema, accesibilidad y actualizaciones.
import { Accessibility, Languages, Moon, RefreshCw, Sun } from "lucide-react";
import { T, IDIOMAS, idioma, type Idioma } from "../i18n";
import { NOMBRE_TEMA, type Tema } from "../accesibilidad";

type Props = {
  tema: Tema;
  alCerrar: () => void;
  alIdioma: (i: Idioma) => void;
  alTema: (t: Tema) => void;
  alAccesibilidad: () => void;
  alActualizar: () => void;
};

export default function MenuAjustes(p: Props) {
  return (
              <div className="ajustes__fondo" onClick={p.alCerrar}>
          <div className="ajustes" role="dialog" aria-label={T("Ajustes")} onClick={(e) => e.stopPropagation()}>
            <label className="ajustes__fila">
              <span><Languages size={18} aria-hidden /> {T("Idioma")}</span>
              <select className="campo" value={idioma()}
                onChange={(e) => p.alIdioma(e.target.value as Idioma)}>
                {IDIOMAS.map((i) => <option key={i.id} value={i.id}>{i.nombre}</option>)}
              </select>
            </label>
            <div className="ajustes__fila">
              <span>{p.tema === "oscuro" ? <Moon size={18} aria-hidden /> : <Sun size={18} aria-hidden />} {T("Tema")}</span>
              <div className="segmentos" role="radiogroup" aria-label={T("Tema")}>
                {(["claro", "oscuro", "auto"] as Tema[]).map((x) => (
                  <label key={x}>
                    <input type="radio" name="tema-celular" checked={p.tema === x} onChange={() => p.alTema(x)} />
                    <span>{T(NOMBRE_TEMA[x])}</span>
                  </label>
                ))}
              </div>
            </div>
            <button className="ajustes__boton" onClick={p.alAccesibilidad}>
              <Accessibility size={18} aria-hidden /> {T("Accesibilidad")}
            </button>
            <button className="ajustes__boton" onClick={p.alActualizar}>
              <RefreshCw size={18} aria-hidden /> {T("Buscar actualizaciones")} <small>v{__VERSION__}</small>
            </button>
          </div>
        </div>
  );
}
