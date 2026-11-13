import { Camera, FolderOpen, LayoutGrid, ShieldCheck, Coffee, RefreshCw, Minimize2, Combine, Scissors, Lock, FileType2, FilePenLine, Images, FileImage, Signature, Highlighter, Type, EyeOff } from "lucide-react";
import { T } from "../i18n";
import { abrirEnlace } from "../archivos";
import { marca, esOrganismo } from "../marca";

type Tarea = { id: string; icono: typeof Type; titulo: string };
// ordenadas de la más usada a la menos usada
// Atajos del inicio, agrupados como en el panel de herramientas (el resto está en "Ver todas").
const GRUPOS_INICIO: { titulo: string; ayuda: string; tareas: Tarea[] }[] = [
  { titulo: "Organizar y mandar", ayuda: "Uní, separá, achicá o protegé.", tareas: [
    { id: "achicar", icono: Minimize2, titulo: "Achicar para mandar" },
    { id: "unir", icono: Combine, titulo: "Unir varios PDF" },
    { id: "dividir", icono: Scissors, titulo: "Dividir un PDF" },
    { id: "proteger", icono: Lock, titulo: "Proteger con contraseña" },
  ] },
  { titulo: "Convertir", ayuda: "Te dan un archivo nuevo, sin tocar el original.", tareas: [
    { id: "word2pdf", icono: FileType2, titulo: "Word a PDF" },
    { id: "pdf2word", icono: FilePenLine, titulo: "PDF a Word" },
    { id: "img2pdf", icono: Images, titulo: "Imagen a PDF" },
    { id: "imagenes", icono: FileImage, titulo: "PDF a imágenes" },
  ] },
  { titulo: "Editar y firmar", ayuda: "Abrí un PDF y trabajá sobre él.", tareas: [
    { id: "firmar", icono: Signature, titulo: "Firmar un documento" },
    { id: "anotar", icono: Highlighter, titulo: "Resaltar y anotar" },
    { id: "escribir", icono: Type, titulo: "Escribir sobre el PDF" },
    { id: "censurar", icono: EyeOff, titulo: "Tapar datos privados" },
  ] },
];

export default function Inicio({ alAbrir, alEscanear, alTarea, alActualizar }: { alAbrir: () => void; alEscanear: () => void; alTarea: (id: string) => void; alActualizar: () => void }) {
  const titulo = T("Firmá o editá un PDF");
  const celular = window.matchMedia("(max-width: 760px)").matches;
  return (
    <section className="inicio inicio--tareas">
      <div className="inicio__zona">
        {esOrganismo(marca)
          ? <img src={marca.logo} alt={marca.subtitulo ?? ""} width={112} height={112} className="inicio__avatar inicio__avatar--organismo" />
          : <img src="/img/intro-avatar-solo.png" alt="" width={112} height={112} className="inicio__avatar" />}
        <h1>{titulo}<span>.</span></h1>
        <p>{celular ? T("Para firmar, escribir o resaltar.") : T("Arrastralo acá o tocá “Abrir” para firmar, escribir o resaltar.")}</p>
        <div className="inicio__botones">
          {/* en el celular lo más usado es escanear: va primero y en rojo */}
          {celular && <button className="boton boton--primario boton--grande" onClick={alEscanear}>
            <Camera size={20} aria-hidden /> {T("Escanear")}
          </button>}
          <button className={"boton boton--grande " + (celular ? "boton--suave" : "boton--primario")} onClick={alAbrir}>
            <FolderOpen size={20} aria-hidden /> {T("Elegir PDF")}
          </button>
          {!celular && <button className="boton boton--suave boton--grande" onClick={alEscanear}>
            <Camera size={20} aria-hidden /> {T("Escanear")}
          </button>}
        </div>
      </div>
      {GRUPOS_INICIO.map((grupo, g) => (
        <div key={grupo.titulo} className="inicio__grupo">
          <h2 className="inicio__pregunta">{T(grupo.titulo)} <small>{T(grupo.ayuda)}</small></h2>
          <ul className="tareas">
            {grupo.tareas.map((t, i) => {
              const I = t.icono;
              return (
                <li key={t.id} style={{ animationDelay: `${0.3 + (g * 4 + i) * 0.04}s` }}>
                  <button className="tarea" onClick={() => alTarea(t.id)}>
                    <span className="tarea__icono"><I size={22} aria-hidden /></span>
                    <span>{T(t.titulo)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <button className="boton boton--suave boton--grande inicio__todas" onClick={() => alTarea("todas")}>
        <LayoutGrid size={20} aria-hidden /> {T("Ver todas las herramientas")}
      </button>
      <p className="inicio__sello"><ShieldCheck size={16} aria-hidden /> {T("Sin conexión · Nada sale de tu equipo")}{!celular && <> · <kbd>Ctrl</kbd>+<kbd>K</kbd> {T("para buscar")}</>}</p>
      <footer className="inicio__pie">
        {esOrganismo(marca)
          ? <span>{marca.nombre} · {marca.subtitulo} · {T("Desarrollado por")} <strong>Nicolás Pacheco</strong> · <a href="https://pachelabs.net" onClick={(e) => { e.preventDefault(); abrirEnlace("https://pachelabs.net"); }}>Pache<span className="marca__punto">.</span>Labs</a></span>
          : <span>{T("Ozone PDF es gratis y de código abierto. Hecho por")} <strong>Nicolás Pacheco</strong> · <a href="https://pachelabs.net" onClick={(e) => { e.preventDefault(); abrirEnlace("https://pachelabs.net"); }}>Pache<span className="marca__punto">.</span>Labs</a> · {T("Argentina")}</span>}
        {marca.apoyo && <a className="inicio__cafecito" href="https://cafecito.app/pachelabs" onClick={(e) => { e.preventDefault(); abrirEnlace("https://cafecito.app/pachelabs"); }}>
          <Coffee size={16} aria-hidden /> {T("Invitame un cafecito")}
        </a>}
        <button type="button" className="inicio__version" onClick={alActualizar} title={T("Buscar actualizaciones")}>
          <RefreshCw size={14} aria-hidden /> v{__VERSION__} · {T("Buscar actualizaciones")}
        </button>
      </footer>
    </section>
  );
}
