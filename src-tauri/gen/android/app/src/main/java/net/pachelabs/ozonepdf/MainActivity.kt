package net.pachelabs.ozonepdf

import android.os.Bundle
import android.view.View
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.ScriptHandler
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.google.android.play.agesignals.AgeSignalsAccessRequest
import com.google.android.play.agesignals.AgeSignalsManagerFactory
import com.google.android.play.agesignals.AgeSignalsRequest
import com.google.android.play.agesignals.ApplicableAgeFeaturesRequest
import com.google.android.play.agesignals.model.AgeSignalsStatus
import com.google.android.play.agesignals.model.ApplicableAgeFeature
import kotlin.math.roundToInt

// La app ocupa toda la pantalla, también detrás de la barra de estado y de los botones del sistema.
// El WebView de Android no le avisa a la página cuánto miden esas barras (solo el "notch"),
// así que se lo pasamos nosotros en window.__ozoneBordes (en dp, que equivalen a px de CSS).
// Se inyecta al empezar cada carga de página y además se repite unas veces por si la página
// terminó de cargar después del primer aviso.
class MainActivity : TauriActivity() {
  private var vista: WebView? = null
  private var guion: ScriptHandler? = null
  private var ultimo = ""

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    if (savedInstanceState == null) pedirSenalDeEdad()
  }

  // Señal de edad de Google Play (Play Age Signals). Algunas leyes (California AB 1043, Brasil y otras)
  // piden que la app la consulte al abrirse. Ozone PDF es apta para todo público, así que la respuesta
  // no cambia nada: no se guarda, no se manda a ningún lado y la app funciona igual para cualquier edad.
  // La consulta la resuelve la app de Play Store del celular; Ozone PDF sigue sin usar internet.
  // Si no hay Play Store (por ejemplo, una versión instalada con el .apk), simplemente no pasa nada.
  private fun pedirSenalDeEdad() {
    try {
      val gestor = AgeSignalsManagerFactory.create(applicationContext)
      gestor.getApplicableAgeFeatures(ApplicableAgeFeaturesRequest.builder().build())
        .addOnSuccessListener { aplicables ->
          // solo donde la ley lo exige: ahí Play Store puede mostrar su pedido de compartir la edad
          if (!aplicables.features().contains(ApplicableAgeFeature.MANDATORY_SHARING)) return@addOnSuccessListener
          gestor.requestAgeSignalsAccess(AgeSignalsAccessRequest.builder().setActivity(this).build())
            .addOnSuccessListener { acceso ->
              if (acceso.ageSignalsStatus() == AgeSignalsStatus.SHARED) {
                gestor.checkAgeSignals(AgeSignalsRequest.builder().build())
                  .addOnSuccessListener { /* apta para todo público: no se usa la edad */ }
                  .addOnFailureListener { /* sin Play Store o sin respuesta: la app sigue igual */ }
              }
            }
            .addOnFailureListener { }
        }
        .addOnFailureListener { }
    } catch (e: Throwable) {
      // nunca debe impedir que la app abra
    }
  }

  override fun onWebViewCreate(webView: WebView) {
    vista = webView
    val raiz = findViewById<View>(android.R.id.content)
    // Abajo y a los costados no se dibuja detrás de los botones del sistema: la vista se achica
    // para terminar justo encima (y al costado, con el celular girado). Arriba sí se llega hasta
    // el borde para que la barra oscura de la app se vea detrás de la hora y la batería.
    ViewCompat.setOnApplyWindowInsetsListener(raiz) { v, insets ->
      val nav = insets.getInsets(WindowInsetsCompat.Type.navigationBars() or WindowInsetsCompat.Type.displayCutout())
      v.setPadding(nav.left, 0, nav.right, nav.bottom)
      avisar(insets, false)
      insets
    }
    ViewCompat.requestApplyInsets(raiz)
    for (ms in longArrayOf(0, 700, 2000, 5000)) {
      webView.postDelayed({ ViewCompat.getRootWindowInsets(webView)?.let { avisar(it, true) } }, ms)
    }
  }

  private fun avisar(insets: WindowInsetsCompat, forzar: Boolean) {
    val w = vista ?: return
    val b = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
    val d = resources.displayMetrics.density
    val js = "window.__ozoneBordes={arriba:${(b.top / d).roundToInt()},abajo:0};" +
      "window.dispatchEvent(new Event('ozone-bordes'));"
    if (js == ultimo && !forzar) return
    if (js != ultimo && WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
      guion?.remove()
      guion = WebViewCompat.addDocumentStartJavaScript(w, js, setOf("*"))
    }
    ultimo = js
    w.evaluateJavascript(js, null)
  }
}
