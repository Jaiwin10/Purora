package expo.modules.purorashare

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Hands an image to another app with one tap (Android ACTION_SEND).
 * - WhatsApp: the extra jid = "status@broadcast" opens the share straight to "My status";
 *   apps that ignore it show their normal picker, where "My status" is listed first.
 * - Instagram: Instagram offers Feed / Stories / Chats for the shared image.
 * Tries each package in order and falls back to the system share sheet. Returns the target used.
 */
class PuroraShareModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PuroraShare")

    AsyncFunction("shareImage") { contentUri: String, mimeType: String, packages: List<String>, text: String?, extras: Map<String, String> ->
      val activity = appContext.throwingActivity
      val uri = Uri.parse(contentUri)
      fun intent(pkg: String?) = Intent(Intent.ACTION_SEND).apply {
        type = mimeType
        putExtra(Intent.EXTRA_STREAM, uri)
        if (!text.isNullOrBlank()) putExtra(Intent.EXTRA_TEXT, text)
        for ((k, v) in extras) putExtra(k, v)
        if (pkg != null) setPackage(pkg)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      for (pkg in packages) {
        try {
          activity.startActivity(intent(pkg))
          return@AsyncFunction pkg
        } catch (_: ActivityNotFoundException) {
          // not installed — try the next one
        }
      }
      activity.startActivity(Intent.createChooser(intent(null), null).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
      "chooser"
    }.runOnQueue(Queues.MAIN)
  }
}
