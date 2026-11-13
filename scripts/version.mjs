// Cambia la versión de Ozone PDF en todos los archivos que la llevan, de una sola vez:
//   npm run cambiar-version -- 2.1.13
// Toca package.json, package-lock.json, src-tauri/tauri.conf.json, src-tauri/Cargo.toml y
// src-tauri/Cargo.lock. El versionCode de Android sale solo de la versión (2.1.13 → 2001013).
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const nueva = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(nueva || "")) {
  console.error("Uso: npm run cambiar-version -- 2.1.13   (tres números separados por puntos)");
  process.exit(1);
}

const pkg = JSON.parse(readFileSync(join(raiz, "package.json"), "utf8"));
const vieja = pkg.version;
const comparar = (a, b) => { const x = a.split(".").map(Number), y = b.split(".").map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
if (comparar(nueva, vieja) <= 0 && !process.argv.includes("--forzar")) {
  console.error(`La versión nueva (${nueva}) tiene que ser mayor que la actual (${vieja}). Google Play no acepta repetir ni bajar.`);
  console.error("Si de verdad querés hacerlo, agregá --forzar.");
  process.exit(1);
}

// Cada archivo: qué reemplazar. Se exige que haya exactamente la cantidad esperada de cambios,
// así un formato distinto no queda a medio actualizar sin que nadie se entere.
const cambios = [
  ["package.json", [[/("version":\s*")[^"]+(")/, 1]]],
  ["package-lock.json", [[/^(\{\s*"name":\s*"ozone-pdf",\s*"version":\s*")[^"]+(")/, 1], [/("packages":\s*\{\s*"":\s*\{\s*"name":\s*"ozone-pdf",\s*"version":\s*")[^"]+(")/, 1]]],
  ["src-tauri/tauri.conf.json", [[/("version":\s*")[^"]+(")/, 1]]],
  ["src-tauri/Cargo.toml", [[/(\[package\][^[]*?\nversion\s*=\s*")[^"]+(")/, 1]]],
  ["src-tauri/Cargo.lock", [[/(\[\[package\]\]\nname = "ozone-pdf"\nversion = ")[^"]+(")/, 1]]],
];

const escritos = [];
for (const [archivo, reglas] of cambios) {
  const ruta = join(raiz, archivo);
  let texto = readFileSync(ruta, "utf8");
  for (const [re] of reglas) {
    if (!re.test(texto)) { console.error(`No encontré la versión en ${archivo}. No cambié nada.`); process.exit(1); }
    texto = texto.replace(re, `$1${nueva}$2`);
  }
  escritos.push([ruta, texto]);
}
for (const [ruta, texto] of escritos) writeFileSync(ruta, texto);

const [a, b, c] = nueva.split(".").map(Number);
console.log(`Versión ${vieja} → ${nueva} en ${escritos.length} archivos.`);
console.log(`Android: versionCode ${a * 1000000 + b * 1000 + c}.`);
console.log(`Para publicar: git commit -am "Ozone PDF ${nueva}"  y después  git tag v${nueva}`);
