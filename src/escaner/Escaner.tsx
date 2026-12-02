import { useEffect, useRef, useState } from "react";
import { registrar } from "../registro";
import { Camera, ImagePlus, RotateCw, Trash2, X, ChevronLeft, ChevronRight, Check, ArrowLeft, ZoomIn } from "lucide-react";
import VisorHoja from "./VisorHoja";
import { T } from "../i18n";
import type { Filtro } from "./escaner.worker";

type Punto = [number, number];
type Img = { w: number; h: number; d: Uint8ClampedArray };
type Foto = {
  id: number;
  url: string;          // la foto original, para ajustar las esquinas
  img: Img;             // la foto decodificada (achicada si era enorme)
  esquinas: Punto[];
  auto: Punto[];        // las esquinas que encontró la detección, para "Restablecer"
  filtro: Filtro;
  giro: number;
  resultado?: { bytes: Uint8Array; url: string };
};

const FILTROS: { id: Filtro; nombre: string }[] = [
  { id: "original", nombre: "Original" },
  { id: "mejorado", nombre: "Mejorado" },
  { id: "grises", nombre: "Grises" },
  { id: "bn", nombre: "Blanco y negro" },
];
const LADO_MAX = 2400;

// ---------- worker de procesamiento ----------
let trabajador: Worker | null = null;
let nPedido = 0;
const pendientes = new Map<number, (v: any) => void>();
function pedir<R>(op: string, args: any, transferir: Transferable[] = []): Promise<R> {
  if (!trabajador) {
    trabajador = new Worker(new URL("./escaner.worker.ts", import.meta.url), { type: "module" });
    trabajador.onmessage = (e) => { const f = pendientes.get(e.data.id); pendientes.delete(e.data.id); f?.(e.data); };
    // si el worker se cae, se avisa a todo lo que esperaba (así "Procesando…" no queda trabado)
    trabajador.onerror = (e) => {
      for (const f of pendientes.values()) f({ ok: false, error: String(e.message || "ERROR") });
      pendientes.clear(); trabajador?.terminate(); trabajador = null;
    };
  }
  const id = ++nPedido;
  return new Promise((ok, mal) => {
    pendientes.set(id, (m) => (m.ok ? ok(m.r) : mal(new Error(m.error))));
    trabajador!.postMessage({ id, op, args }, transferir);
  });
}

async function decodificar(blob: Blob): Promise<{ img: Img; url: string }> {
  const bmp = await createImageBitmap(blob, { imageOrientation: "from-image" } as ImageBitmapOptions);
  const k = Math.min(1, LADO_MAX / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const ctx = c.getContext("2d")!;
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const datos = ctx.getImageData(0, 0, c.width, c.height);
  const url = await new Promise<string>((r) => c.toBlob((b) => r(URL.createObjectURL(b!)), "image/jpeg", 0.9));
  return { img: { w: c.width, h: c.height, d: datos.data }, url };
}

async function procesar(f: Foto): Promise<{ bytes: Uint8Array; url: string }> {
  // se manda una copia para no perder la foto original
  const copia = new Uint8ClampedArray(f.img.d);
  const r = await pedir<Img>("procesar", { img: { w: f.img.w, h: f.img.h, d: copia }, esquinas: f.esquinas, filtro: f.filtro, giro: f.giro }, [copia.buffer]);
  const c = document.createElement("canvas");
  c.width = r.w; c.height = r.h;
  c.getContext("2d")!.putImageData(new ImageData(r.d as Uint8ClampedArray<ArrayBuffer>, r.w, r.h), 0, 0);
  const tipo = f.filtro === "bn" ? "image/png" : "image/jpeg";
  const blob = await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), tipo, 0.85));
  return { bytes: new Uint8Array(await blob.arrayBuffer()), url: URL.createObjectURL(blob) };
}

// ---------- vista previa del filtro en el editor ----------
// Se aplica el filtro a una copia chica de la foto entera (sin recortar) y se guarda por foto y
// filtro, así cambiar de filtro ya muestra cómo va a quedar y volver a uno ya visto es inmediato.
const LADO_VISTA = 1000;
const vistas = new Map<number, { chico: Img; urls: Partial<Record<Filtro, string>> }>();

function achicar(img: Img, lado: number): Img {
  const k = Math.min(1, lado / Math.max(img.w, img.h));
  const a = document.createElement("canvas");
  a.width = img.w; a.height = img.h;
  a.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(img.d), img.w, img.h), 0, 0);
  const b = document.createElement("canvas");
  b.width = Math.max(1, Math.round(img.w * k)); b.height = Math.max(1, Math.round(img.h * k));
  const ctx = b.getContext("2d")!;
  ctx.drawImage(a, 0, 0, b.width, b.height);
  return { w: b.width, h: b.height, d: ctx.getImageData(0, 0, b.width, b.height).data };
}

async function vistaDe(f: Foto): Promise<string> {
  if (f.filtro === "original") return f.url;
  let v = vistas.get(f.id);
  if (!v) { v = { chico: achicar(f.img, LADO_VISTA), urls: {} }; vistas.set(f.id, v); }
  const ya = v.urls[f.filtro];
  if (ya) return ya;
  const copia = new Uint8ClampedArray(v.chico.d);
  const r = await pedir<Img>("vista", { img: { w: v.chico.w, h: v.chico.h, d: copia }, filtro: f.filtro }, [copia.buffer]);
  const c = document.createElement("canvas");
  c.width = r.w; c.height = r.h;
  c.getContext("2d")!.putImageData(new ImageData(r.d as Uint8ClampedArray<ArrayBuffer>, r.w, r.h), 0, 0);
  const url = await new Promise<string>((ok) => c.toBlob((b) => ok(URL.createObjectURL(b!)), "image/jpeg", 0.85));
  v.urls[f.filtro] = url;
  return url;
}

function olvidarVistas(id?: number) {
  for (const [k, v] of vistas) {
    if (id !== undefined && k !== id) continue;
    Object.values(v.urls).forEach((u) => u && URL.revokeObjectURL(u));
    vistas.delete(k);
  }
}

let nFoto = 0;

export default function Escaner(p: {
  hayDocumento: boolean;
  alCerrar: () => void;
  alCrear: (imagenes: Uint8Array[], anexar: boolean, reconocer: boolean) => void;
}) {
  const [fotos, setFotos] = useState<Foto[]>([]);
  const [editando, setEditando] = useState<number | null>(null);
  const [viendo, setViendo] = useState<number | null>(null); // hoja abierta de cerca (con zoom)
  const [camara, setCamara] = useState(false);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filtroGeneral, setFiltroGeneral] = useState<Filtro>("mejorado");
  const celular = window.matchMedia("(pointer: coarse)").matches;
  // reconocer el texto (OCR) al crear el PDF: se recuerda lo que eligió la persona
  const [reconocer, setReconocer] = useState(() => { try { return localStorage.getItem("ozone.ocrEscaneo") !== "0"; } catch { return true; } });

  useEffect(() => () => { fotos.forEach((f) => { URL.revokeObjectURL(f.url); f.resultado && URL.revokeObjectURL(f.resultado.url); }); olvidarVistas(); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []);

  async function agregar(blobs: Blob[], abrirEditor: boolean) {
    setTrabajando(true);
    try {
      const nuevas: Foto[] = [];
      for (const b of blobs) {
        const { img, url } = await decodificar(b);
        const copia = new Uint8ClampedArray(img.d);
        const esquinas = await pedir<Punto[]>("detectar", { img: { w: img.w, h: img.h, d: copia } }, [copia.buffer]);
        const f: Foto = { id: ++nFoto, url, img, esquinas, auto: esquinas, filtro: filtroGeneral, giro: 0 };
        f.resultado = await procesar(f);
        nuevas.push(f);
      }
      setFotos((a) => {
        const lista = [...a, ...nuevas];
        if (abrirEditor && nuevas.length === 1) setEditando(lista.length - 1);
        return lista;
      });
    } catch (e) {
      registrar("agregar", e);
      setError(T("No se pudo abrir la imagen. Probá con otra foto (JPG o PNG)."));
    } finally {
      setTrabajando(false);
    }
  }

  function elegir(conCamara: boolean) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    if (conCamara) input.setAttribute("capture", "environment");
    else input.multiple = true;
    input.onchange = () => { const l = [...(input.files || [])]; if (l.length) agregar(l, conCamara); };
    input.click();
  }

  function sacarFoto() {
    // en el celular, la cámara del sistema saca mejores fotos; en la compu se usa la cámara en vivo
    if (celular) elegir(true);
    else setCamara(true);
  }

  async function guardarEdicion(f: Foto) {
    setTrabajando(true);
    try {
      const resultado = await procesar(f);
      setFotos((a) => a.map((x) => {
        if (x.id !== f.id) return x;
        x.resultado && URL.revokeObjectURL(x.resultado.url);
        return { ...f, resultado };
      }));
      setEditando(null);
    } catch (e) {
      registrar("guardarEdicion", e);
      setError(T("No se pudo procesar la foto. Revisá las esquinas y probá de nuevo."));
    } finally {
      setTrabajando(false);
    }
  }

  async function filtroParaTodas(filtro: Filtro) {
    setFiltroGeneral(filtro);
    setTrabajando(true);
    try {
      const nuevas: Foto[] = [];
      for (const f of fotos) {
        const g = { ...f, filtro };
        g.resultado = await procesar(g);
        f.resultado && URL.revokeObjectURL(f.resultado.url);
        nuevas.push(g);
      }
      setFotos(nuevas);
    } catch (e) {
      registrar("filtroParaTodas", e);
      setError(T("No se pudo procesar la foto. Revisá las esquinas y probá de nuevo."));
    } finally {
      setTrabajando(false);
    }
  }

  function mover(i: number, d: number) {
    setFotos((a) => {
      const b = [...a];
      const j = i + d;
      if (j < 0 || j >= b.length) return a;
      [b[i], b[j]] = [b[j], b[i]];
      return b;
    });
  }

  function borrar(i: number) {
    const f = fotos[i];
    if (f) olvidarVistas(f.id);
    setFotos((a) => a.filter((_, k) => k !== i));
    setEditando(null);
  }

  function crear(anexar: boolean) {
    const imagenes = fotos.map((f) => f.resultado!.bytes.slice());
    p.alCrear(imagenes, anexar, reconocer);
  }

  const actual = editando !== null ? fotos[editando] : null;

  return (
    <div className="escaner" role="dialog" aria-modal="true" aria-label={T("Escanear")}>
      <header className="escaner__barra">
        {actual ? (
          <button className="icono icono--claro" onClick={() => setEditando(null)} aria-label={T("Volver")}><ArrowLeft size={20} /></button>
        ) : (
          <button className="icono icono--claro" onClick={p.alCerrar} aria-label={T("Cerrar")}><X size={20} /></button>
        )}
        <strong>{T("Escanear")}</strong>
        <span className="escaner__contador">{fotos.length ? `${fotos.length}` : ""}</span>
      </header>

      {camara && (
        <CamaraEnVivo
          alSacar={(b) => { setCamara(false); agregar([b], true); }}
          alCerrar={() => setCamara(false)}
          alFallar={() => { setCamara(false); setError(T("No se pudo abrir la cámara. Podés elegir fotos que ya tengas.")); }}
        />
      )}

      {actual ? (
        <Editor
          foto={actual}
          alCambiar={(f) => setFotos((a) => a.map((x) => (x.id === f.id ? f : x)))}
          alListo={guardarEdicion}
          alBorrar={() => borrar(editando!)}
          numero={editando! + 1}
        />
      ) : (
        <div className="escaner__cuerpo">
          {!fotos.length ? (
            <div className="escaner__vacio">
              <img src="/img/intro-avatar-solo.png" alt="" width={96} height={96} />
              <p>{T("Sacá una foto de cada hoja o elegí fotos que ya tengas.")}</p>
              <div className="escaner__acciones">
                <button className="boton boton--primario boton--grande" onClick={sacarFoto}><Camera size={20} aria-hidden /> {T("Sacar foto")}</button>
                <button className="boton boton--claro boton--grande" onClick={() => elegir(false)}><ImagePlus size={20} aria-hidden /> {T("Elegir fotos")}</button>
              </div>
            </div>
          ) : (
            <>
              <div className="escaner__filtros" role="radiogroup" aria-label={T("Filtro para todas")}>
                <span>{T("Filtro para todas")}</span>
                {FILTROS.map((f) => (
                  <button key={f.id} role="radio" aria-checked={filtroGeneral === f.id}
                    className={"chip" + (filtroGeneral === f.id ? " chip--activo" : "")} onClick={() => filtroParaTodas(f.id)}>
                    {T(f.nombre)}
                  </button>
                ))}
              </div>
              <p className="escaner__ayuda">{T("Tocá una hoja para ajustar las esquinas o el filtro. Con la lupa la ves de cerca.")}</p>
              <ol className="escaner__lista">
                {fotos.map((f, i) => (
                  <li key={f.id} className="escaner__hoja">
                    <button className="escaner__miniatura" onClick={() => setEditando(i)} aria-label={`${i + 1}`}>
                      {f.resultado && <img src={f.resultado.url} alt="" />}
                      <span>{i + 1}</span>
                    </button>
                    <div className="escaner__mover">
                      <button className="icono icono--claro" disabled={i === 0} onClick={() => mover(i, -1)} aria-label="←"><ChevronLeft size={18} /></button>
                      <button className="icono icono--claro" disabled={!f.resultado} onClick={() => setViendo(i)} aria-label={T("Ver de cerca")} title={T("Ver de cerca")}><ZoomIn size={17} /></button>
                      <button className="icono icono--claro" onClick={() => borrar(i)} aria-label={T("Borrar")}><Trash2 size={17} /></button>
                      <button className="icono icono--claro" disabled={i === fotos.length - 1} onClick={() => mover(i, 1)} aria-label="→"><ChevronRight size={18} /></button>
                    </div>
                  </li>
                ))}
                <li className="escaner__mas">
                  <button onClick={sacarFoto}><Camera size={22} aria-hidden /> {T("Sacar foto")}</button>
                  <button onClick={() => elegir(false)}><ImagePlus size={22} aria-hidden /> {T("Elegir fotos")}</button>
                </li>
              </ol>
            </>
          )}
          {error && <p className="escaner__error" role="alert">{error}</p>}
        </div>
      )}

      {!actual && fotos.length > 0 && (
        <footer className="escaner__pie">
          <label className="escaner__ocr">
            <input type="checkbox" checked={reconocer} onChange={(e) => { setReconocer(e.target.checked); try { localStorage.setItem("ozone.ocrEscaneo", e.target.checked ? "1" : "0"); } catch { /* nada */ } }} />
            <span>{T("Reconocer el texto")}<small>{T("Para buscar y copiar. Tarda unos segundos por hoja.")}</small></span>
          </label>
          {p.hayDocumento && (
            <button className="boton boton--claro" disabled={trabajando} onClick={() => crear(true)}>{T("Agregar al PDF abierto")}</button>
          )}
          <button className="boton boton--primario boton--grande" disabled={trabajando} onClick={() => crear(false)}>
            <Check size={20} aria-hidden /> {T("Crear PDF")} · {fotos.length}
          </button>
        </footer>
      )}

      {viendo !== null && fotos[viendo]?.resultado && (
        <VisorHoja url={fotos[viendo].resultado!.url} numero={viendo + 1} alCerrar={() => setViendo(null)} />
      )}
      {trabajando && <div className="escaner__trabajando" role="status"><span className="giro" /> {T("Procesando…")}</div>}
    </div>
  );
}

// ---------- ajustar esquinas y filtro de una foto ----------
const ZOOM_LUPA = 2.5;
const LADO_LUPA = 116;

function Editor(p: { foto: Foto; numero: number; alCambiar: (f: Foto) => void; alListo: (f: Foto) => void; alBorrar: () => void }) {
  const f = p.foto;
  const caja = useRef<HTMLDivElement>(null);
  const [tam, setTam] = useState({ w: 0, h: 0 });
  // esquina que se arrastra y la distancia entre el dedo y la esquina: la esquina se mueve
  // lo mismo que el dedo, sin saltar debajo de él, así se ve dónde queda
  const arrastre = useRef<{ i: number; dx: number; dy: number } | null>(null);
  const [lupa, setLupa] = useState<Punto | null>(null);
  const [vista, setVista] = useState<string>(f.url);
  // ver de cerca la hoja como va a quedar (recortada, con el filtro y el giro), antes de aceptarla
  const [cerca, setCerca] = useState<string | null>(null);
  const [preparando, setPreparando] = useState(false);
  async function verDeCerca() {
    setPreparando(true);
    try { setCerca((await procesar(f)).url); }
    catch (e) { registrar("verDeCerca", e); }
    finally { setPreparando(false); }
  }
  function cerrarCerca() { if (cerca) URL.revokeObjectURL(cerca); setCerca(null); }

  useEffect(() => {
    const el = caja.current!;
    const medir = () => {
      const r = el.getBoundingClientRect();
      const k = Math.min(r.width / f.img.w, r.height / f.img.h);
      setTam({ w: f.img.w * k, h: f.img.h * k });
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [f.img.w, f.img.h]);

  // la foto se muestra con el filtro elegido (mientras se calcula la primera vez, se ve la original)
  useEffect(() => {
    let vigente = true;
    vistaDe(f).then((u) => vigente && setVista(u)).catch(() => vigente && setVista(f.url));
    return () => { vigente = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.id, f.filtro]);

  const k = tam.w / f.img.w || 0;

  function punto(e: React.PointerEvent): Punto {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return [(e.clientX - r.left) / k, (e.clientY - r.top) / k];
  }

  function empezar(e: React.PointerEvent, i: number) {
    e.preventDefault();
    const foto = e.currentTarget.parentElement as HTMLElement;
    foto.setPointerCapture(e.pointerId);
    const r = foto.getBoundingClientRect();
    const [px, py] = [(e.clientX - r.left) / k, (e.clientY - r.top) / k];
    arrastre.current = { i, dx: f.esquinas[i][0] - px, dy: f.esquinas[i][1] - py };
    setLupa(f.esquinas[i]);
  }

  function mover(e: React.PointerEvent) {
    const a = arrastre.current;
    if (!a) return;
    const [px, py] = punto(e);
    const x = Math.min(f.img.w, Math.max(0, px + a.dx));
    const y = Math.min(f.img.h, Math.max(0, py + a.dy));
    const esquinas = f.esquinas.map((q, i) => (i === a.i ? [x, y] : q)) as Punto[];
    setLupa([x, y]);
    p.alCambiar({ ...f, esquinas });
  }

  function soltar() { arrastre.current = null; setLupa(null); }

  const cambiadas = f.esquinas.some((q, i) => Math.abs(q[0] - f.auto[i][0]) > 1 || Math.abs(q[1] - f.auto[i][1]) > 1);

  // la lupa va en la esquina de la foto opuesta al dedo, para que nunca quede tapada
  let lupaEstilo: React.CSSProperties | undefined;
  if (lupa && k) {
    const [x, y] = [lupa[0] * k, lupa[1] * k];
    const izq = x > tam.w / 2;
    const arriba = y > tam.h * 0.4;
    lupaEstilo = {
      width: LADO_LUPA, height: LADO_LUPA,
      left: izq ? 8 : tam.w - LADO_LUPA - 8,
      top: arriba ? 8 : tam.h - LADO_LUPA - 8,
      backgroundImage: `url("${vista}")`,
      backgroundSize: `${tam.w * ZOOM_LUPA}px ${tam.h * ZOOM_LUPA}px`,
      backgroundPosition: `${LADO_LUPA / 2 - x * ZOOM_LUPA}px ${LADO_LUPA / 2 - y * ZOOM_LUPA}px`,
    };
  }

  return (
    <div className="editor">
      <p className="editor__ayuda">
        {T("Ajustá las esquinas a la hoja.")}
        {cambiadas && <> · <button type="button" className="enlace enlace--claro" onClick={() => p.alCambiar({ ...f, esquinas: f.auto })}>{T("Restablecer")}</button></>}
        <button type="button" className="chip chip--oscuro editor__cerca" onClick={verDeCerca} disabled={preparando}>
          <ZoomIn size={16} aria-hidden /> {preparando ? T("Procesando…") : T("Ver de cerca")}
        </button>
      </p>
      <div className="editor__area" ref={caja}>
        <div
          className="editor__foto"
          style={{ width: tam.w, height: tam.h }}
          onPointerMove={mover}
          onPointerUp={soltar}
          onPointerCancel={soltar}
        >
          <img src={vista} alt="" draggable={false} />
          <svg width={tam.w} height={tam.h}>
            <path
              d={`M0,0 H${tam.w} V${tam.h} H0 Z M${f.esquinas.map(([x, y]) => `${x * k},${y * k}`).join(" L")} Z`}
              fill="rgba(14,15,18,.55)" fillRule="evenodd"
            />
            <polygon points={f.esquinas.map(([x, y]) => `${x * k},${y * k}`).join(" ")} style={{ fill: "rgba(var(--rojo-rgb), .08)", stroke: "var(--rojo)" }} strokeWidth={2.5} strokeLinejoin="round" />
          </svg>
          {f.esquinas.map(([x, y], i) => (
            <span
              key={i}
              className={"editor__esquina" + (arrastre.current?.i === i ? " editor__esquina--activa" : "")}
              style={{ left: x * k, top: y * k }}
              onPointerDown={(e) => empezar(e, i)}
            />
          ))}
          {lupaEstilo && <div className="editor__lupa" style={lupaEstilo} aria-hidden />}
        </div>
      </div>
      <div className="editor__filtros" role="radiogroup">
        {FILTROS.map((x) => (
          <button key={x.id} role="radio" aria-checked={f.filtro === x.id}
            className={"chip chip--oscuro" + (f.filtro === x.id ? " chip--activo" : "")} onClick={() => p.alCambiar({ ...f, filtro: x.id })}>
            <span className={`muestra muestra--${x.id}`} aria-hidden /> {T(x.nombre)}
          </button>
        ))}
      </div>
      <div className="editor__botones">
        <button className="boton boton--claro" onClick={p.alBorrar}><Trash2 size={18} aria-hidden /> {T("Borrar")}</button>
        <button className="boton boton--claro" onClick={() => p.alCambiar({ ...f, giro: (f.giro + 90) % 360 })}>
          <RotateCw size={18} aria-hidden /> {T("Rotar")}{f.giro ? ` ${f.giro}°` : ""}
        </button>
        <span className="espacio" />
        <button className="boton boton--primario" onClick={() => p.alListo(f)}><Check size={18} aria-hidden /> {T("Listo")}</button>
      </div>
      {cerca && <VisorHoja url={cerca} numero={p.numero} alCerrar={cerrarCerca} />}
    </div>
  );
}

// ---------- cámara en vivo (compu) ----------
function CamaraEnVivo(p: { alSacar: (b: Blob) => void; alCerrar: () => void; alFallar: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const flujo = useRef<MediaStream | null>(null);

  useEffect(() => {
    let vivo = true;
    if (!navigator.mediaDevices?.getUserMedia) { p.alFallar(); return; }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false })
      .then((s) => {
        if (!vivo) return s.getTracks().forEach((t) => t.stop());
        flujo.current = s;
        if (video.current) { video.current.srcObject = s; video.current.play().catch(() => {}); }
      })
      .catch(() => p.alFallar());
    return () => { vivo = false; flujo.current?.getTracks().forEach((t) => t.stop()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function sacar() {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    c.toBlob((b) => b && p.alSacar(b), "image/jpeg", 0.92);
  }

  return (
    <div className="camara">
      <video ref={video} playsInline muted />
      <div className="camara__marco" aria-hidden />
      <div className="camara__botones">
        <button className="icono icono--claro" onClick={p.alCerrar} aria-label={T("Cancelar")}><X size={22} /></button>
        <button className="camara__disparador" onClick={sacar} aria-label={T("Sacar")} />
        <span style={{ width: 36 }} />
      </div>
    </div>
  );
}
