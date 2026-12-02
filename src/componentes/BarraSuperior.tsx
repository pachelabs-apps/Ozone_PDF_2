// Barra de arriba: marca y archivo abierto, buscador, tema, accesibilidad, idioma y los botones
// Herramientas, Abrir y Guardar. Solo muestra: todo lo que hace lo decide App con los "al…".
import { Accessibility, BadgeCheck, FolderOpen, Languages, LayoutGrid, Lock, Moon, Save, Search, Settings, ShieldAlert, Sun, SunMoon, X } from "lucide-react";
import { T, IDIOMAS, idioma, type Idioma } from "../i18n";
import { marca } from "../marca";
import { NOMBRE_TEMA, type Tema } from "../accesibilidad";

type Props = {
  hayDocumento: boolean;
  archivo: string | null;
  cambios: boolean;
  conClave: boolean;
  firmado: boolean;
  restringido: boolean;
  tema: Tema;
  ocupado: boolean;
  ajustesAbiertos: boolean;
  alInicio: () => void;
  alBuscar: () => void;
  alAjustes: () => void;
  alTema: () => void;
  alAccesibilidad: () => void;
  alIdioma: (i: Idioma) => void;
  alHerramientas: () => void;
  alAbrir: () => void;
  alGuardar: () => void;
};

export default function BarraSuperior(p: Props) {
  return (
    <header className="barra">
      <div className="marca">
        <button type="button" className="marca__volver" onClick={p.alInicio} disabled={!p.hayDocumento}
          title={p.hayDocumento ? T("Volver al inicio") : undefined} aria-label={p.hayDocumento ? T("Volver al inicio") : marca.nombre}>
        <img className="marca__logo" src={marca.logoClaro} alt="" width={34} height={34} />
        <div className="marca__texto">
          <strong>{marca.nombre}</strong>
          <span className="marca__archivo" title={p.archivo ?? undefined}>
            {p.archivo ? p.archivo + (p.cambios ? " •" : "") : marca.subtitulo ?? <>Pache<span className="marca__punto">.</span>Labs</>}
            {p.conClave && <Lock size={12} className="marca__candado" aria-label={T("Al guardar, el PDF queda con contraseña.")} />}
            {p.firmado && <BadgeCheck size={13} className="marca__candado" aria-label={T("Con firma digital")} />}
            {p.restringido && <ShieldAlert size={13} className="marca__candado" aria-label={T("Con restricciones")} />}
          </span>
        </div>
        </button>
        {p.hayDocumento && (
          <button type="button" className="marca__cerrar" onClick={p.alInicio} title={T("Cerrar PDF") + " (Ctrl+W)"} aria-label={T("Cerrar PDF")}>
            <X size={17} />
          </button>
        )}
      </div>
      <div className="barra__acciones">
        <button className="icono icono--barra" onClick={p.alBuscar} title={T("Buscar herramienta") + " (Ctrl+K)"} aria-label={T("Buscar herramienta")}>
          <Search size={19} />
        </button>
        <button className="boton boton--suave solo-celular" onClick={p.alAjustes} aria-expanded={p.ajustesAbiertos}
          title={T("Ajustes")} aria-label={T("Ajustes")}>
          <Settings size={18} aria-hidden />
        </button>
        <button className="icono icono--barra tema-btn solo-compu" onClick={() => p.alTema()}
          title={T("Tema: {t}", { t: T(NOMBRE_TEMA[p.tema]) }) + " — " + T("tocá para cambiar")} aria-label={T("Tema: {t}", { t: T(NOMBRE_TEMA[p.tema]) })}>
          {p.tema === "claro" ? <Sun size={19} /> : p.tema === "oscuro" ? <Moon size={19} /> : <SunMoon size={19} />}
          {p.tema === "auto" && <span className="tema-btn__letra" aria-hidden>A</span>}
        </button>
        <button className="icono icono--barra solo-compu" onClick={p.alAccesibilidad} title={T("Accesibilidad") + " (Alt+A)"} aria-label={T("Accesibilidad")}>
          <Accessibility size={20} />
        </button>
        <label className="idioma solo-compu" title={T("Idioma")}>
          <Languages size={17} aria-hidden />
          <select
            value={idioma()}
            aria-label={T("Idioma")}
            onChange={(e) => p.alIdioma(e.target.value as Idioma)}
          >
            {IDIOMAS.map((i) => <option key={i.id} value={i.id}>{i.nombre}</option>)}
          </select>
        </label>
        <button className="boton boton--suave" onClick={p.alHerramientas} title={T("Herramientas")} aria-label={T("Herramientas")}>
          <LayoutGrid size={18} aria-hidden /> <span>{T("Herramientas")}</span>
        </button>
        <button className="boton boton--suave" onClick={p.alAbrir} title={T("Abrir")} aria-label={T("Abrir")}>
          <FolderOpen size={18} aria-hidden /> <span>{T("Abrir")}</span>
        </button>
        <button className="boton boton--primario" onClick={p.alGuardar} disabled={!p.hayDocumento || p.ocupado} title={T("Guardar")} aria-label={T("Guardar")}>
          <Save size={18} aria-hidden /> <span>{T("Guardar")}</span>
        </button>
      </div>
    </header>
  );
}
