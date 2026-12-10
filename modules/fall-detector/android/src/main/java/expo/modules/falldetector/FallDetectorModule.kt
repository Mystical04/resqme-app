package expo.modules.falldetector

import android.content.Context
import android.content.Intent
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class FallDetectorModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext)

  override fun definition() = ModuleDefinition {
    Name("FallDetector")

    Events("onFall")

    OnCreate {
      FallDetectorService.onFall = { sendEvent("onFall", mapOf<String, Any>()) }
    }
    OnDestroy {
      FallDetectorService.onFall = null
    }
    OnActivityEntersForeground {
      FallDetectorService.appInForeground = true
    }
    OnActivityEntersBackground {
      FallDetectorService.appInForeground = false
    }

    // Call while the app is open: Android blocks starting it from the background
    Function("start") {
      FallDetectorService.appInForeground = true
      try {
        ContextCompat.startForegroundService(context, Intent(context, FallDetectorService::class.java))
        true
      } catch (e: Exception) {
        false
      }
    }

    Function("stop") {
      context.stopService(Intent(context, FallDetectorService::class.java))
    }

    Function("consumePendingFall") {
      FallDetectorService.consumePendingFall(context)
    }

    Function("endAlert") {
      FallDetectorService.endAlert(context)
    }
  }
}
