package expo.modules.falldetector

import android.app.Activity
import android.content.Context
import android.os.Bundle
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener
import java.lang.ref.WeakReference

// Gives the service the app's screen, and shows it over the lock screen when a fall alert opened it
class FallDetectorPackage : Package {
  override fun createReactActivityLifecycleListeners(activityContext: Context?): List<ReactActivityLifecycleListener> =
    listOf(object : ReactActivityLifecycleListener {
      override fun onCreate(activity: Activity?, savedInstanceState: Bundle?) {
        activity ?: return
        FallDetectorService.activityRef = WeakReference(activity)
        if (activity.intent?.getBooleanExtra(FallDetectorService.EXTRA_FALL, false) == true) {
          FallDetectorService.setLockScreen(activity, true)
        }
      }
    })
}
