package expo.modules.falldetector

import android.annotation.SuppressLint
import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import java.lang.ref.WeakReference
import kotlin.math.sqrt

/**
 * Keeps fall detection running while ResQMe is minimised or the screen is off.
 * Android stops accelerometer updates (and pauses JS timers) for background apps,
 * so detection runs here, in a foreground service, with the same thresholds the app used.
 * On a fall it opens the app (over the lock screen) so the in-app countdown and SOS run.
 */
class FallDetectorService : Service(), SensorEventListener {
  companion object {
    // Free-fall below this (g), then an impact above IMPACT_G within IMPACT_WINDOW_MS = fall
    private const val FREE_FALL_G = 0.5
    private const val IMPACT_G = 2.5
    private const val IMPACT_WINDOW_MS = 600L
    private const val COOLDOWN_MS = 5_000L
    // A fall nobody has seen yet is still shown if the app opens within this time
    private const val PENDING_MS = 10 * 60_000L
    // Re-alert until the app shows the fall (a full-screen alert only opens the app if the phone is locked)
    private const val RENOTIFY_MS = 15_000L

    private const val STATUS_CHANNEL = "fall_detector_status"
    private const val ALERT_CHANNEL = "fall_detector_alert"
    private const val STATUS_ID = 4101
    private const val ALERT_ID = 4102
    const val EXTRA_FALL = "resqme_fall"

    @Volatile var appInForeground = false
    @Volatile var onFall: (() -> Unit)? = null
    @Volatile var activityRef: WeakReference<Activity>? = null
    @Volatile private var pendingFallAt = 0L

    /** True (once) if a fall happened that the app hasn't shown yet. */
    fun consumePendingFall(context: Context): Boolean {
      val at = pendingFallAt
      pendingFallAt = 0L
      NotificationManagerCompat.from(context).cancel(ALERT_ID)
      return at > 0 && System.currentTimeMillis() - at < PENDING_MS
    }

    /** The fall was answered: stop showing the app over the lock screen. */
    fun endAlert(context: Context) {
      pendingFallAt = 0L
      NotificationManagerCompat.from(context).cancel(ALERT_ID)
      activityRef?.get()?.let { setLockScreen(it, false) }
    }

    /** While a fall is being handled: show over the lock screen, wake it and keep it on, so the countdown and SOS keep running. */
    fun setLockScreen(activity: Activity, on: Boolean) {
      activity.runOnUiThread {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
          activity.setShowWhenLocked(on)
          activity.setTurnScreenOn(on)
        } else {
          @Suppress("DEPRECATION")
          val flags = WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
          if (on) activity.window.addFlags(flags) else activity.window.clearFlags(flags)
        }
        val keepOn = WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
        if (on) activity.window.addFlags(keepOn) else activity.window.clearFlags(keepOn)
      }
    }
  }

  private val main = Handler(Looper.getMainLooper())
  private var sensorManager: SensorManager? = null
  private var wakeLock: PowerManager.WakeLock? = null
  private var lastFreeFall = 0L
  private var lastTrigger = 0L

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    createChannels()
    val status = NotificationCompat.Builder(this, STATUS_CHANNEL)
      .setSmallIcon(smallIcon())
      .setContentTitle("Fall detection is on")
      .setContentText("ResQMe will alert you if you fall, even when the app is closed.")
      .setContentIntent(openAppIntent(false))
      .setOngoing(true)
      .build()
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        ServiceCompat.startForeground(this, STATUS_ID, status, ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH)
      } else {
        startForeground(STATUS_ID, status)
      }
    } catch (e: Exception) {
      // Android refused (e.g. restarted while the app is in the background): the app starts it again when opened
      stopSelf()
      return
    }

    // Keeps the CPU awake with the screen off so accelerometer readings keep arriving
    wakeLock = (getSystemService(Context.POWER_SERVICE) as PowerManager)
      .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ResQMe:FallDetector")
      .apply { acquire() }

    sensorManager = getSystemService(Context.SENSOR_SERVICE) as SensorManager
    sensorManager?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)?.let {
      sensorManager?.registerListener(this, it, SensorManager.SENSOR_DELAY_GAME)
    }
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int = START_STICKY

  override fun onDestroy() {
    sensorManager?.unregisterListener(this)
    wakeLock?.let { if (it.isHeld) it.release() }
    super.onDestroy()
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

  override fun onSensorChanged(event: SensorEvent) {
    val (x, y, z) = event.values
    val g = sqrt(x * x + y * y + z * z) / SensorManager.GRAVITY_EARTH
    val now = System.currentTimeMillis()
    if (g < FREE_FALL_G) {
      lastFreeFall = now
    } else if (g > IMPACT_G && lastFreeFall > 0 && now - lastFreeFall <= IMPACT_WINDOW_MS && now - lastTrigger > COOLDOWN_MS) {
      lastFreeFall = 0L
      lastTrigger = now
      fallDetected(now)
    }
  }

  private fun fallDetected(now: Long) {
    pendingFallAt = now
    activityRef?.get()?.let { setLockScreen(it, true) }
    val app = onFall
    if (appInForeground && app != null) {
      app()
    } else {
      showAlert()
      main.postDelayed({ renotify() }, RENOTIFY_MS)
    }
  }

  // Phone unlocked in a pocket: the alert only pops up, so repeat it; once the screen locks it opens the app
  private fun renotify() {
    if (pendingFallAt == 0L || System.currentTimeMillis() - pendingFallAt > PENDING_MS) return
    NotificationManagerCompat.from(this).cancel(ALERT_ID)
    showAlert()
    main.postDelayed({ renotify() }, RENOTIFY_MS)
  }

  @SuppressLint("MissingPermission") // notify() is wrapped in try/catch
  private fun showAlert() {
    val open = openAppIntent(true)
    val alert = NotificationCompat.Builder(this, ALERT_CHANNEL)
      .setSmallIcon(smallIcon())
      .setContentTitle("ResQMe: Fall detected")
      .setContentText("Are you OK? Open ResQMe now, or an SOS will be sent.")
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setCategory(NotificationCompat.CATEGORY_ALARM)
      .setContentIntent(open)
      .setFullScreenIntent(open, true)
      .setAutoCancel(true)
      .build()
    try {
      NotificationManagerCompat.from(this).notify(ALERT_ID, alert)
    } catch (e: SecurityException) {
      // Notifications blocked: the fall is still shown the next time the app is opened
    }
  }

  private fun openAppIntent(fall: Boolean): PendingIntent {
    val intent = (packageManager.getLaunchIntentForPackage(packageName) ?: Intent())
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      .putExtra(EXTRA_FALL, fall)
    return PendingIntent.getActivity(
      this, if (fall) 1 else 0, intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  // The app's notification icon (added by expo-notifications), else the launcher icon
  private fun smallIcon(): Int {
    val id = resources.getIdentifier("notification_icon", "drawable", packageName)
    return if (id != 0) id else applicationInfo.icon
  }

  private fun createChannels() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = getSystemService(NotificationManager::class.java)
    manager.createNotificationChannel(
      NotificationChannel(STATUS_CHANNEL, "Fall detection running", NotificationManager.IMPORTANCE_LOW),
    )
    manager.createNotificationChannel(
      NotificationChannel(ALERT_CHANNEL, "Fall detected", NotificationManager.IMPORTANCE_HIGH).apply {
        // Alarm sound: loud even on silent, so a nearby person (or the victim) notices
        setSound(
          RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),
          AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build(),
        )
        enableVibration(true)
      },
    )
  }
}
