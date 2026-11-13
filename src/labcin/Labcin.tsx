import { useEffect, useRef, useState } from "react";
import { FlaskConical, X } from "lucide-react";
import { montarLabcin, type LabcinApi } from "./personaje.js";
import { T, idioma } from "../i18n";
import { hablar } from "../accesibilidad";
import { marca, type Asistente } from "../marca";

export type EventoLabcin = { texto: string; tipo?: "saludo" | "festejo" | "tip"; n: number; accion?: { texto: string; fn: () => void } };

const CLAVE = "ozone.labcin";
const TIPS_GENERALES = [
  "Ozone PDF funciona sin internet: tus archivos nunca salen de tu equipo.",
  "¿Preferís la pantalla oscura? Tocá el botón del sol, arriba. Lo que elijas queda guardado.",
  "Podés arrastrar un PDF directo a la ventana para abrirlo.",
  "Con Ctrl + y Ctrl − hacés zoom.",
  "Elegí una herramienta de arriba. Si te equivocás, Ctrl+Z deshace.",
  "Si te sirvió Ozone PDF, podés invitarme un cafecito en pachelabs.net ☕",
  "Si necesitás letra más grande o más contraste, tocá el botón de accesibilidad o apretá Alt+A.",
];
// En el celular no hay teclado ni ventanas para arrastrar: tips de pantalla táctil.
const TIPS_CELULAR = [
  "Ozone PDF funciona sin internet: tus archivos nunca salen de tu equipo.",
  "Para acercar o alejar el PDF, pellizcalo con dos dedos.",
  "Elegí una herramienta de abajo. Si te equivocás, tocá deshacer.",
  "Escaneá papeles con la cámara: Ozone encuentra la hoja y la endereza solo.",
  "Desde WhatsApp, Gmail o Archivos podés tocar un PDF y elegir «Abrir con» → Ozone PDF.",
  "¿Preferís la pantalla oscura o letra más grande? Tocá el engranaje de arriba: ahí cambiás el tema, el idioma y la accesibilidad.",
  "Si te sirvió Ozone PDF, podés invitarme un cafecito en pachelabs.net ☕",
];
const tactil = () => window.matchMedia("(pointer: coarse), (max-width: 760px)").matches;
// en las versiones sin cafecito (organismos) ese tip no aparece
const tips = () => (tactil() ? TIPS_CELULAR : TIPS_GENERALES).filter((t) => marca.apoyo || !t.includes("cafecito"));

// Textos que nombran al asistente: Labcin, la mascota del organismo por su nombre, o "ayudas" si es el logo.
export function textosAsistente(a: Asistente) {
  const nombre = a.tipo === "labcin" ? "Labcin" : a.nombre;
  const con = (clave: string) => T(clave).replace("{n}", nombre ?? "");
  return nombre
    ? { hola: a.tipo === "labcin" ? T("¡Hola, soy Labcin! Abrí un PDF y te voy dando tips.") : con("¡Hola, soy {n}! Abrí un PDF y te voy dando tips."),
        ocultar: a.tipo === "labcin" ? T("Ocultar a Labcin") : con("Ocultar a {n}"),
        mostrar: a.tipo === "labcin" ? T("Mostrar a Labcin") : con("Mostrar a {n}"),
        nombre }
    // el logo del organismo: "el asistente de Ozone PDF SRT" (el nombre del producto queda, con la sigla del organismo)
    : { hola: T("¡Hola, soy el asistente de {n}! Abrí un PDF y te voy dando tips.").replace("{n}", [marca.nombre, marca.sigla].filter(Boolean).join(" ")),
        ocultar: T("Ocultar ayudas"), mostrar: T("Mostrar ayudas"), nombre: T("Ayudas") };
}

function leer() {
  try { return localStorage.getItem(CLAVE); } catch { return null; }
}
function escribir(v: string | null) {
  try { v ? localStorage.setItem(CLAVE, v) : localStorage.removeItem(CLAVE); } catch { /* nada */ }
}

// Labcin se puede agarrar y arrastrar por la pantalla. Al soltarlo cae, se rompe contra el piso,
// se cura solo y vuelve caminando a su esquina. Devuelve la función que quita los eventos.
function arrastrable(el: HTMLElement, a: LabcinApi, avisos: { empieza: () => void; termina: () => void }) {
  let inicio: { x: number; y: number; id: number } | null = null;
  let lim = { x0: 0, x1: 0, y0: 0 };
  let pos = { x: 0, y: 0 }, giro = 0, ultX = 0;
  let moviendo = false, volviendo = false;
  const poner = () => { el.style.transform = `translate(${pos.x}px, ${pos.y}px) rotate(${giro}deg)`; };

  function abajo(e: PointerEvent) {
    if (volviendo || a.ocupado() || e.button > 0) return;
    const r = el.getBoundingClientRect();
    // que no se pueda sacar de la pantalla ni bajar del piso (su lugar de siempre)
    lim = { x0: -r.left + 4, x1: window.innerWidth - r.right - 4, y0: -r.top + 4 };
    inicio = { x: e.clientX, y: e.clientY, id: e.pointerId };
    ultX = e.clientX;
  }
  function mueve(e: PointerEvent) {
    if (!inicio || e.pointerId !== inicio.id) return;
    const dx = e.clientX - inicio.x, dy = e.clientY - inicio.y;
    if (!moviendo) {
      if (Math.hypot(dx, dy) < 8) return; // un toque normal, no un arrastre
      moviendo = true;
      el.setPointerCapture(e.pointerId);
      el.classList.add("labsin--agarrado");
      avisos.empieza();
      a.colgar();
    }
    pos = { x: Math.min(lim.x1, Math.max(lim.x0, dx)), y: Math.min(0, Math.max(lim.y0, dy)) };
    // se balancea para el lado contrario al que lo movés
    giro = Math.max(-28, Math.min(28, giro * 0.7 - (e.clientX - ultX) * 0.9));
    ultX = e.clientX;
    poner();
  }
  async function arriba(e: PointerEvent) {
    if (!inicio || e.pointerId !== inicio.id) return;
    inicio = null;
    if (!moviendo) return;
    moviendo = false;
    volviendo = true;
    el.classList.remove("labsin--agarrado");
    a.soltar();
    try {
      if (a.quieto()) { // "menos movimiento": vuelve a su lugar sin caer ni romperse
        pos = { x: 0, y: 0 }; giro = 0; poner();
        return;
      }
      const alto = -pos.y;
      if (alto > 24) {
        // cae acelerando hasta el piso
        const ms = Math.min(950, Math.max(260, Math.sqrt(alto) * 30));
        await el.animate(
          [{ transform: `translate(${pos.x}px, ${pos.y}px) rotate(${giro}deg)` }, { transform: `translate(${pos.x}px, 0px) rotate(0deg)` }],
          { duration: ms, easing: "cubic-bezier(.55, 0, 1, .45)" },
        ).finished;
        pos.y = 0; giro = 0; poner();
        await a.romper(true); // se cura y arranca a caminar, sin el saludo de siempre
      } else {
        giro = 0; pos.y = 0; poner();
      }
      // vuelve caminando a la esquina
      if (Math.abs(pos.x) > 4) {
        const ms = Math.max(500, Math.abs(pos.x) / 0.24); // unos 240 px por segundo
        const pasos = a.caminar(ms);
        await el.animate([{ transform: `translate(${pos.x}px, 0px)` }, { transform: "translate(0px, 0px)" }], { duration: ms, easing: "linear" }).finished;
        await pasos;
      }
      pos = { x: 0, y: 0 }; giro = 0; poner();
    } finally {
      el.style.transform = "";
      volviendo = false;
      avisos.termina();
    }
  }
  el.addEventListener("pointerdown", abajo);
  el.addEventListener("pointermove", mueve);
  el.addEventListener("pointerup", arriba);
  el.addEventListener("pointercancel", arriba);
  return () => {
    el.removeEventListener("pointerdown", abajo);
    el.removeEventListener("pointermove", mueve);
    el.removeEventListener("pointerup", arriba);
    el.removeEventListener("pointercancel", arriba);
  };
}

// El asistente: se queda en una esquina y da tips según lo que estés haciendo. Por defecto es Labcin;
// en la versión de un organismo puede ser su logo o su propia mascota (marca.json, campo "mascota").
export default function Labcin({ evento, voz, asistente = { tipo: "labcin" } }: { evento: EventoLabcin | null; voz: boolean; asistente?: Asistente }) {
  const txt = textosAsistente(asistente);
  const [gesto, setGesto] = useState<{ tipo: string; n: number }>({ tipo: "", n: 0 }); // movimiento de la imagen
  const mover = (tipo: string) => setGesto((g) => ({ tipo, n: g.n + 1 }));
  const caja = useRef<HTMLDivElement>(null);
  const api = useRef<LabcinApi | null>(null);
  const [oculto, setOculto] = useState(() => leer() === "oculto");
  const [globo, setGlobo] = useState<string | null>(null);
  const [accion, setAccion] = useState<EventoLabcin["accion"]>(undefined);
  const toques = useRef(0);
  const indice = useRef(0);
  const reloj = useRef<number | undefined>(undefined);
  const encima = useRef(false);
  const tocarRef = useRef<() => void>(() => {});

  function programarCierre(ms: number) {
    window.clearTimeout(reloj.current);
    reloj.current = window.setTimeout(() => { if (!encima.current) setGlobo(null); }, ms);
  }

  function decir(texto: string, ms = 9000, acc?: EventoLabcin["accion"]) {
    setGlobo(texto);
    setAccion(acc);
    if (voz) hablar(texto, idioma());
    // en el celular el globo tapa media pantalla: se va antes
    programarCierre(window.matchMedia("(max-width: 760px)").matches ? Math.min(ms, 5500) : ms);
  }

  function otroTip() {
    const lista = tips().filter((t) => T(t) !== globo);
    const t = lista[indice.current++ % lista.length];
    api.current?.hablar();
    mover("habla");
    decir(T(t));
  }

  const arrastrando = useRef(false); // lo están moviendo o está volviendo a su esquina
  const recienSoltado = useRef(false); // el clic que sigue a soltarlo no cuenta como toque

  tocarRef.current = () => {
    if (recienSoltado.current || arrastrando.current) return;
    if (asistente.tipo === "imagen") { otroTip(); return; } // el logo o la mascota de un organismo: sin chistes
    const a = api.current;
    if (!a || a.ocupado()) return;
    toques.current += 1;
    if (toques.current % 5 === 0) {
      a.romper();
      decir(T("No me toques tanto que me rompo… 🧪"), 6000);
    } else {
      a.reir();
      otroTip();
    }
  };

  // montar el personaje
  useEffect(() => {
    if (oculto || !caja.current || asistente.tipo !== "labcin") return;
    const el = caja.current;
    el.innerHTML = "";
    api.current = montarLabcin(el, { alTocar: () => tocarRef.current() });
    const quitar = arrastrable(el, api.current, {
      empieza: () => { arrastrando.current = true; setGlobo(null); },
      termina: () => {
        arrastrando.current = false;
        recienSoltado.current = true;
        setTimeout(() => { recienSoltado.current = false; }, 0);
      },
    });
    return () => { quitar(); api.current = null; el.innerHTML = ""; };
  }, [oculto]);

  // reaccionar a lo que pasa en la app
  useEffect(() => {
    if (!evento || oculto) return;
    decir(evento.texto, evento.accion ? 16000 : evento.tipo === "saludo" ? 10000 : 9000, evento.accion);
    mover(evento.tipo === "saludo" ? "saluda" : evento.tipo === "festejo" ? "festeja" : "habla");
    const a = api.current;
    if (!a) return;
    if (evento.tipo === "saludo") a.saludar();
    else if (evento.tipo === "festejo") a.festejar();
    else a.hablar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [evento?.n]);

  useEffect(() => () => window.clearTimeout(reloj.current), []);

  if (oculto) {
    return (
      <button
        className="labcin-volver"
        title={txt.mostrar}
        aria-label={txt.mostrar}
        onClick={() => { escribir(null); setOculto(false); setTimeout(() => decir(txt.hola), 300); }}
      >
        {asistente.tipo === "labcin" ? <FlaskConical size={20} aria-hidden /> : <img src={asistente.imagen} alt="" width={24} height={24} className="labcin-volver__imagen" />}
      </button>
    );
  }

  return (
    <aside className="labcin-app" aria-live="polite">
      {globo && (
        <div
          className="labcin-app__globo"
          onMouseEnter={() => { encima.current = true; window.clearTimeout(reloj.current); }}
          onMouseLeave={() => { encima.current = false; programarCierre(3500); }}
        >
          <button className="labcin-app__cerrar" onClick={() => setGlobo(null)} aria-label={T("Cerrar")} title={T("Cerrar")}>
            <X size={15} />
          </button>
          <p>{globo}</p>
          <div className="labcin-app__acciones">
            {accion ? (
              <button className="labcin-app__accion" onClick={() => { accion.fn(); setGlobo(null); setAccion(undefined); }}>{accion.texto}</button>
            ) : (
              <button onClick={otroTip}>{T("Otro tip")}</button>
            )}
            <button className="labcin-app__ocultar" onClick={() => { escribir("oculto"); setGlobo(null); setOculto(true); }}>
              {txt.ocultar}
            </button>
          </div>
        </div>
      )}
      {asistente.tipo === "labcin"
        ? <div ref={caja} className="labsin labcin-app__personaje" aria-label="Labcin" />
        : <button key={gesto.n} type="button" className={"labcin-app__imagen" + (gesto.tipo ? ` labcin-app__imagen--${gesto.tipo}` : "")}
            onClick={() => tocarRef.current()} title={T("Otro tip")} aria-label={txt.nombre}>
            <img src={asistente.imagen} alt="" />
          </button>}
    </aside>
  );
}
