// Baja los PDF reales para pruebas/conservacion.mjs desde el repositorio de pdf.js (Mozilla).
// No se guardan en este repo: son de terceros. Se verifica cada archivo con su sha256.
//   node pruebas/corpus/bajar.mjs
import { createHash } from "node:crypto";
import { mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = "https://raw.githubusercontent.com/mozilla/pdf.js/master/test/pdfs/";
const destino = join(dirname(fileURLToPath(import.meta.url)), "pdfs");
// formularios completados y por completar, firmados, XFA, notas de todo tipo, adjuntos,
// con contraseña o permisos del autor, páginas giradas y un PDF con la tabla interna dañada
const ARCHIVOS = [
  ["acroform_calculation_order.pdf", "9081aad78cb6bb1871eb5c51addbe75ce73e4617a3e1fa15aa3da21232b6b755"],
  ["annotation-button-widget.pdf", "f7b1c9c7b2ecb909f6b168cc1b137230076533f977a205472b212b7f0d3a78d7"],
  ["annotation-caret-ink.pdf", "afdc6fb72e8dcb8f0796a48388fc011e9db212e18d1d7b8cf95b327e88cf6ce9"],
  ["annotation-choice-widget.pdf", "2fcab2aed82afe9775359c1d166fb7aae77e99d25fe03be177e233d02d572538"],
  ["annotation-fileattachment.pdf", "b2f3751cd63e2402d95673f763e52fb105e6ce8e0b41406ca6d9965f5c894d43"],
  ["annotation-freetext.pdf", "318ed4bead93fa6ff023571b17ddca41e82fe2347b497ea24903a11e1892fb71"],
  ["annotation-highlight.pdf", "72b6387356ccfdfb95a0a5eff5e1ceb9b7667019807d7b04abaf64dad7ea143a"],
  ["annotation-line.pdf", "cea9ed8cf5726fa643da0c083bc8db8df790ab5e7ee9a2b62224aab73d9fa742"],
  ["annotation-link-text-popup.pdf", "06917202feda6b6bb8b57b048655f946f749bdff5a8bfcb35eb0116f38910312"],
  ["annotation-square-circle.pdf", "88ed9ed813c3585b3098b9f4eef5107426f7829044117cd87f77bdc38a8e3f72"],
  ["annotation-stamp.pdf", "76d566c092c23ccbec4bb488c40dc6daec8a381cb5386452b186728652436704"],
  ["annotation-text-widget.pdf", "9f091ceb368ad0406094efaa6c50d5033735ee52f383e0973dc53a7467089d7c"],
  ["attachment.pdf", "9acec9f83f1557183c83a87111b85141e657849ac2aa92864ffd63cc91572379"],
  ["bug1947248_forms.pdf", "3b7ac84716ce403f1502c7c4c7878e61e36970dff3cb3ffa4fb78e2eefeb75c1"],
  ["checkbox_no_appearance.pdf", "31e82e933f4d4664c6ae1c4418cc44efce0c614c10c85c34b515b38e04e08bcd"],
  ["crypt_filters.pdf", "19e6370432a3f4edb77900afb3e8d8d6a71344fe0912854781c391a506668d0a"],
  ["empty_protected.pdf", "69556af04215faec7da3e93e823c64f1b74679e52fd10379176f0e0462dd4b6c"],
  ["encrypted-attachment.pdf", "0f44da5152adf8cafcd7b0057d840310d78e17d033ee5414da0881b6dcd130ab"],
  ["fields_order.pdf", "21194a83042bd17908980d7dae75cad6e21030f74be1821168d05e42d09475b4"],
  ["file_pdfjs_form.pdf", "808af1e794952475e8af824ad1ee6ac41d6646de122e5ac91975e75b0951c80b"],
  ["form_two_pages.pdf", "6d7c608d0102fa1e1b3cbc2c3b0a989783e90f84ff1a7fe7cbdb6dc2a1b60fbd"],
  ["hello_world_rotated.pdf", "ab0cb700cd5e5338fd676dfca25becae800acd2be03a4e57856485b8cfd2d28b"],
  ["prefilled_f1040.pdf", "899edb271684d2451337e225268003324a583a7d3429e23efd69f1654adf9bf9"],
  ["print_protection.pdf", "e5497249e49832011090c5d7a757787192af4231fbd82980f87683e4e5e4e3fa"],
  ["resetform_parent.pdf", "3cd0b10d8f6846f99b66d5a356ba3e20d0ad2bd80dc745947d7558a82c77a871"],
  ["rotation.pdf", "5087c2afe763d145537d652bb3bc6c321ace3a267b2679ae2c178add3ba7f1d9"],
  ["signed_verified.pdf", "1fe9051d9ac1f39828988040db471916251dc2953c1a32efd6596e4975da848c"],
  ["textfields.pdf", "f05e613732fbd3013578322e84a83925e98ffe522d2868a1f41485deb5855788"],
  ["tracemonkey_with_annotations.pdf", "4271377f0efc94e1405b0d2a5ce008daa697faf25d8fdfba2e22793d087d9862"],
  ["widget_hidden_print.pdf", "025fddaaed7deb42b10dd7b09923d20b07f77c448eabfb8c7dbe7b28197b8ecf"],
  ["xfa_filled_imm1344e.pdf", "8313c52ea97b49908137fd744e85fc37584b502210fcc0a73d6c272cca9d7889"],
  ["xfa_issue14315.pdf", "d039a40ea28384bae8d1a24929a4288aae1aeb433c441fd39c04fad618fa6f19"],
  ["xref_command_missing.pdf", "88d3905774607b3f529e369db122b2d14051417993c9a704472c91c6702ccff6"]
];

mkdirSync(destino, { recursive: true });
const sha = (b) => createHash("sha256").update(b).digest("hex");
let bajados = 0, fallas = 0;
for (const [nombre, esperado] of ARCHIVOS) {
  const ruta = join(destino, nombre);
  if (existsSync(ruta) && sha(readFileSync(ruta)) === esperado) continue;
  const r = await fetch(BASE + nombre);
  const b = Buffer.from(await r.arrayBuffer());
  if (!r.ok || sha(b) !== esperado) { console.error(`No coincide: ${nombre} (${r.status})`); fallas++; continue; }
  writeFileSync(ruta, b);
  bajados++;
}
console.log(`${ARCHIVOS.length} PDF de prueba listos (${bajados} bajados ahora)${fallas ? `, ${fallas} con problemas` : ""}.`);
process.exit(fallas ? 1 : 0);
