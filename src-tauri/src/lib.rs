// Ozone PDF 2 — Pache Labs. La app no hace conexiones de red: todo el trabajo con el PDF
// ocurre en el motor local (MuPDF) dentro de la ventana.

/// PDF que otra app mandó a abrir (en el celular: "Abrir con…" o "Compartir" desde WhatsApp, Gmail, Archivos).
struct Pendiente(std::sync::Mutex<Option<String>>);

/// Si la app se abrió con "Abrir con… Ozone PDF", devuelve la ruta (o la dirección content:// en Android).
/// Se entrega una sola vez.
#[tauri::command]
fn archivo_inicial(pendiente: tauri::State<Pendiente>) -> Option<String> {
    if let Some(u) = pendiente.0.lock().ok().and_then(|mut x| x.take()) {
        return Some(u);
    }
    static LEIDO: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
    if LEIDO.swap(true, std::sync::atomic::Ordering::SeqCst) {
        return None;
    }
    std::env::args()
        .skip(1)
        .find(|a| a.to_lowercase().ends_with(".pdf"))
}

/// De dónde se instaló: "tienda" si es el paquete de Microsoft Store (las apps MSIX viven en
/// WindowsApps y se actualizan solas), "directo" si vino del instalador de la página.
#[tauri::command]
fn origen_instalacion() -> String {
    // en el celular se instala y se actualiza desde la tienda del sistema
    if cfg!(target_os = "android") {
        return "play".into();
    }
    if cfg!(target_os = "ios") {
        return "appstore".into();
    }
    let ruta = std::env::current_exe().map(|p| p.to_string_lossy().to_lowercase()).unwrap_or_default();
    if ruta.contains("\\windowsapps\\") { "tienda".into() } else { "directo".into() }
}

/// Carpetas que OneDrive sincroniza con la nube, leídas del registro local de Windows
/// (cuentas personales, de la organización y bibliotecas de SharePoint/Teams). No usa la red.
#[cfg(windows)]
fn carpetas_onedrive() -> Vec<String> {
    use std::os::windows::process::CommandExt;
    let mut rutas: Vec<String> = ["OneDrive", "OneDriveCommercial", "OneDriveConsumer"]
        .iter()
        .filter_map(|v| std::env::var(v).ok())
        .collect();
    let salida = std::process::Command::new("reg")
        .args(["query", r"HKCU\Software\Microsoft\OneDrive\Accounts", "/s"])
        .creation_flags(0x0800_0000) // sin ventana de consola
        .output();
    if let Ok(s) = salida {
        let texto = String::from_utf8_lossy(&s.stdout);
        let mut clave = String::new();
        for linea in texto.lines() {
            if linea.starts_with("HKEY_") {
                clave = linea.to_lowercase();
                continue;
            }
            // formato:  "    Nombre    REG_SZ    Valor"
            let Some(pos) = linea.find("    REG_") else { continue };
            let nombre = linea[..pos].trim();
            let resto = &linea[pos + 4..];
            let valor = resto.splitn(2, "    ").nth(1).unwrap_or("").trim();
            let absoluta = |x: &str| x.len() > 2 && x.as_bytes()[1] == b':';
            if nombre.eq_ignore_ascii_case("UserFolder") && absoluta(valor) {
                rutas.push(valor.to_string());
            } else if clave.ends_with("scopeidtomountpointpathcache") && absoluta(valor) {
                rutas.push(valor.to_string());
            } else if clave.contains("\\tenants\\") && absoluta(nombre) {
                rutas.push(nombre.to_string());
            }
        }
    }
    rutas
}
#[cfg(not(windows))]
fn carpetas_onedrive() -> Vec<String> {
    Vec::new()
}

fn normalizar(r: &str) -> String {
    let mut x = r.replace('\\', "/").to_lowercase();
    while x.ends_with('/') {
        x.pop();
    }
    x
}

/// Si la ruta está en una carpeta que se sube a la nube (OneDrive, Google Drive, Dropbox,
/// iCloud…), devuelve esa carpeta para avisarle a la persona antes de guardar.
#[tauri::command]
fn carpeta_nube(ruta: String) -> Option<String> {
    let destino = normalizar(&ruta);
    for base in carpetas_onedrive() {
        let b = normalizar(&base);
        if !b.is_empty() && (destino == b || destino.starts_with(&(b.clone() + "/"))) {
            return Some(base);
        }
    }
    // otros servicios: se reconocen por el nombre de sus carpetas
    let original: Vec<&str> = ruta.split(['/', '\\']).collect();
    let partes: Vec<String> = original.iter().map(|p| p.to_lowercase()).collect();
    for (i, p) in partes.iter().enumerate() {
        let siguiente = partes.get(i + 1).map(String::as_str).unwrap_or("");
        let es_nube = p.starts_with("onedrive")
            || p == "google drive" || p == "googledrive" || p == "mi unidad" || p == "my drive"
            || p == "dropbox" || p.starts_with("dropbox (")
            || p == "icloud drive" || p == "iclouddrive" || p == "mobile documents"
            || p == "pcloud drive" || p == "nextcloud" || p == "mega"
            || (p == "library" && siguiente == "cloudstorage");
        if es_nube {
            let fin = if p == "library" { i + 3 } else { i + 1 };
            return Some(original[..fin.min(original.len())].join("/"));
        }
    }
    None
}

// ---------- guardar archivos ----------
// La pantalla manda los bytes "crudos" (sin convertirlos a texto, así no se duplican en memoria
// aunque el PDF pese cientos de MB) y la ruta en un encabezado, escapada con encodeURIComponent.

/// Deshace el escapado de encodeURIComponent (%XX → byte) y devuelve el texto UTF-8.
fn desescapar(s: &str) -> Option<String> {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' {
            let h = std::str::from_utf8(b.get(i + 1..i + 3)?).ok()?;
            out.push(u8::from_str_radix(h, 16).ok()?);
            i += 3;
        } else {
            out.push(b[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

/// Tipos de archivo que Ozone PDF guarda. Cualquier otro se rechaza.
const EXTENSIONES: &[&str] = &["pdf", "docx", "png", "jpg", "jpeg", "txt"];

/// Revisa que la ruta sea absoluta, de un tipo que Ozone guarda y fuera de las carpetas del
/// sistema (Windows, programas, inicio automático), para que nunca se pueda escribir ahí.
fn ruta_permitida(p: &std::path::Path) -> Result<(), String> {
    if !p.is_absolute() || p.file_name().is_none() {
        return Err("RUTA".into());
    }
    let ext = p.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
    if !EXTENSIONES.contains(&ext.as_str()) {
        return Err("TIPO".into());
    }
    let s = normalizar(&p.to_string_lossy());
    let sistema = std::env::var("SystemRoot").map(|r| normalizar(&r) + "/").unwrap_or_default();
    let prohibidas = ["/program files/", "/program files (x86)/", "/programdata/microsoft/", "/start menu/programs/startup",
        "/library/launchagents/", "/library/launchdaemons/", "/.config/autostart/"];
    let unix = ["/etc/", "/usr/", "/bin/", "/sbin/", "/boot/", "/system/", "/proc/", "/dev/"];
    if (!sistema.is_empty() && s.starts_with(&sistema))
        || prohibidas.iter().any(|x| s.contains(x))
        || unix.iter().any(|x| s.starts_with(x))
    {
        return Err("SISTEMA".into());
    }
    Ok(())
}

/// Escribe primero un archivo temporal en la misma carpeta y después lo renombra: si se corta la
/// luz o se cuelga a mitad de camino, el archivo de destino (que puede ser el original) queda intacto.
fn escribir_seguro(destino: &std::path::Path, datos: &[u8]) -> std::io::Result<()> {
    use std::io::Write;
    let nombre = destino.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let tmp = destino.with_file_name(format!("~{nombre}.ozone-tmp"));
    let r = (|| {
        let mut f = std::fs::File::create(&tmp)?;
        f.write_all(datos)?;
        f.sync_all()?;
        drop(f);
        std::fs::rename(&tmp, destino)
    })();
    if r.is_err() {
        let _ = std::fs::remove_file(&tmp);
    }
    r
}

/// Traduce el error del sistema a un código que la pantalla sabe explicar.
fn codigo_error(e: &std::io::Error) -> String {
    use std::io::ErrorKind::*;
    match (e.kind(), e.raw_os_error()) {
        (_, Some(32 | 33)) => "EN_USO".into(), // Windows: el archivo está abierto en otro programa
        (PermissionDenied, _) => "PERMISO".into(),
        (StorageFull, _) | (_, Some(28 | 112)) => "SIN_ESPACIO".into(),
        (NotFound, _) => "CARPETA".into(),
        _ => format!("ESCRIBIR: {e}"),
    }
}

/// Guarda un archivo de forma segura (ver escribir_seguro).
#[tauri::command]
fn guardar_archivo(request: tauri::ipc::Request) -> Result<(), String> {
    let tauri::ipc::InvokeBody::Raw(datos) = request.body() else {
        return Err("CUERPO".into());
    };
    let ruta = request
        .headers()
        .get("ruta")
        .and_then(|v| v.to_str().ok())
        .and_then(desescapar)
        .ok_or_else(|| "RUTA".to_string())?;
    let destino = std::path::PathBuf::from(&ruta);
    ruta_permitida(&destino)?;
    escribir_seguro(&destino, datos).map_err(|e| codigo_error(&e))
}

/// De estos nombres, cuáles ya existen en la carpeta (para no pisarlos sin preguntar).
#[tauri::command]
fn archivos_existentes(carpeta: String, nombres: Vec<String>) -> Vec<String> {
    let base = std::path::Path::new(&carpeta);
    nombres.into_iter().filter(|n| base.join(n).exists()).collect()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .manage(Pendiente(std::sync::Mutex::new(None)))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        // solo abre en el navegador de la persona los enlaces de Pache Labs y Cafecito (la app no se conecta)
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            // la ventana abre a un tamaño que entra en la pantalla, para no tener que scrollear el inicio
            // en el celular la app ocupa toda la pantalla: esto es solo para la compu
            #[cfg(desktop)]
            if let Some(w) = tauri::Manager::get_webview_window(app, "main") {
                if let Ok(Some(m)) = w.current_monitor() {
                    let esc = m.scale_factor();
                    let area = m.work_area().size;
                    let (aw, ah) = (area.width as f64 / esc, area.height as f64 / esc);
                    let ancho = (aw * 0.92).min(1280.0).max(360.0);
                    let alto = (ah * 0.97).min(880.0).max(480.0);
                    let _ = w.set_size(tauri::LogicalSize::new(ancho, alto));
                    let _ = w.center();
                }
                let _ = w.show();
            }
            #[cfg(mobile)]
            let _ = app;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![archivo_inicial, carpeta_nube, origen_instalacion, guardar_archivo, archivos_existentes])
        .build(tauri::generate_context!())
        .expect("no se pudo iniciar Ozone PDF");
    app.run(|_app, _evento| {
        // otra app pidió abrir un PDF con Ozone PDF: se guarda y se avisa a la pantalla
        #[cfg(any(target_os = "macos", target_os = "ios", target_os = "android"))]
        if let tauri::RunEvent::Opened { urls } = _evento {
            if let Some(u) = urls.first() {
                let texto = if u.scheme() == "file" {
                    u.to_file_path().map(|p| p.to_string_lossy().into_owned()).unwrap_or_else(|_| u.to_string())
                } else {
                    u.to_string()
                };
                use tauri::{Emitter, Manager};
                if let Some(p) = _app.try_state::<Pendiente>() {
                    if let Ok(mut x) = p.0.lock() {
                        *x = Some(texto);
                    }
                }
                let _ = _app.emit("archivo-abierto", ());
            }
        }
    });
}

#[cfg(test)]
mod pruebas {
    use super::{carpeta_nube, desescapar, escribir_seguro, ruta_permitida};
    #[test]
    fn reconoce_carpetas_de_nube() {
        assert!(carpeta_nube(r"C:\Users\nico\OneDrive\Escritorio\a.pdf".into()).is_some());
        assert!(carpeta_nube(r"C:\Users\nico\OneDrive - Empresa\a.pdf".into()).is_some());
        assert!(carpeta_nube(r"G:\Mi unidad\docs\a.pdf".into()).is_some());
        assert!(carpeta_nube(r"C:\Users\nico\Dropbox\a.pdf".into()).is_some());
        assert!(carpeta_nube("/Users/nico/Library/CloudStorage/GoogleDrive-x/a.pdf".into()).is_some());
        assert!(carpeta_nube("/Users/nico/Library/Mobile Documents/com~apple~CloudDocs/a.pdf".into()).is_some());
        assert!(carpeta_nube(r"C:\Users\nico\Documents\a.pdf".into()).is_none());
        assert!(carpeta_nube(r"D:\Trabajo\Mega proyecto\a.pdf".into()).is_none());
    }

    #[test]
    fn desescapa_rutas_con_acentos() {
        assert_eq!(desescapar("C%3A%5CUsers%5CNicol%C3%A1s%5Ca%C3%B1o.pdf").as_deref(), Some(r"C:\Users\Nicolás\año.pdf"));
        assert_eq!(desescapar("%ZZ"), None);
        assert_eq!(desescapar("%4"), None);
    }

    #[test]
    fn no_escribe_en_carpetas_del_sistema_ni_otros_tipos() {
        use std::path::Path;
        assert!(ruta_permitida(Path::new("/etc/passwd.pdf")).is_err());
        assert!(ruta_permitida(Path::new("/home/nico/.config/autostart/x.pdf")).is_err());
        assert!(ruta_permitida(Path::new("/home/nico/doc.exe")).is_err());
        assert!(ruta_permitida(Path::new("doc.pdf")).is_err());
        assert!(ruta_permitida(Path::new("/home/nico/Documentos/expediente.pdf")).is_ok());
    }

    #[test]
    fn guarda_con_temporal_y_reemplaza() {
        let dir = std::env::temp_dir().join(format!("ozone-prueba-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let f = dir.join("a.pdf");
        std::fs::write(&f, b"viejo").unwrap();
        escribir_seguro(&f, b"nuevo").unwrap();
        assert_eq!(std::fs::read(&f).unwrap(), b"nuevo");
        assert!(std::fs::read_dir(&dir).unwrap().count() == 1, "no queda el temporal");
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
