package com.maveshisehatapp

import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.media.Ringtone
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import android.view.WindowManager
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.*

/** Phone features that calls need: ringtone, screen control, a background service and a folder for snapshots. */
class CallSupportModule(private val reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    private var ringtone: Ringtone? = null
    private var proximityLock: PowerManager.WakeLock? = null

    override fun getName(): String = "CallSupport"

    override fun getConstants(): Map<String, Any> = mapOf("snapshotDir" to reactContext.cacheDir.absolutePath)

    @ReactMethod
    fun startRingtone() {
        try {
            stopRingtone()
            val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
            ringtone = RingtoneManager.getRingtone(reactContext, uri)?.also { it.play() }
        } catch (_: Exception) {
            // No usable ringtone on this phone: it still vibrates
        }
    }

    @ReactMethod
    fun stopRingtone() {
        ringtone?.stop()
        ringtone = null
    }

    /** Rings outside the app, for when it is running but not on screen. */
    @ReactMethod
    fun showIncomingCall(id: String, conversationId: String, callerName: String, callerRole: String, isVideo: Boolean) {
        UiThreadUtil.runOnUiThread {
            IncomingCall.show(reactContext, Call(id, conversationId, callerName, callerRole, isVideo))
        }
    }

    @ReactMethod
    fun stopIncomingCall(id: String) {
        UiThreadUtil.runOnUiThread { IncomingCall.stop(reactContext, id) }
    }

    @ReactMethod
    fun hasAnsweredCall(promise: Promise) = promise.resolve(answeredCall != null)

    /** The call that was accepted outside the app, once. */
    @ReactMethod
    fun takeAnsweredCall(promise: Promise) {
        val call = answeredCall
        answeredCall = null
        promise.resolve(call?.let {
            Arguments.createMap().apply {
                putString("callId", it.id)
                putString("conversationId", it.conversationId)
                putString("callerName", it.callerName)
                putString("callerRole", it.callerRole)
                putBoolean("isVideo", it.isVideo)
            }
        })
    }

    /** After a call answered on a locked phone, so that the rest of the app is not open to anyone. */
    @ReactMethod
    fun leaveLockScreen() {
        UiThreadUtil.runOnUiThread { MainActivity.current?.showOverLockScreen(false) }
    }

    /** Whether Android lets the app open the call page on a locked phone. From Android 14 it can be turned off. */
    @ReactMethod
    fun canUseLockScreen(promise: Promise) {
        val manager = reactContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        promise.resolve(Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE || manager.canUseFullScreenIntent())
    }

    @ReactMethod
    fun openLockScreenSettings() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return
        try {
            reactContext.startActivity(
                Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:${reactContext.packageName}"))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            )
        } catch (_: Exception) {
            // This phone has no such page
        }
    }

    @ReactMethod
    fun setKeepScreenOn(keepOn: Boolean) {
        val activity = reactContext.currentActivity ?: return
        activity.runOnUiThread {
            val flag = WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
            if (keepOn) activity.window.addFlags(flag) else activity.window.clearFlags(flag)
        }
    }

    /** Turns the screen off while the phone is held to the ear, so the cheek presses nothing. */
    @ReactMethod
    fun setScreenOffAtEar(enabled: Boolean) {
        try {
            if (!enabled) {
                proximityLock?.let { if (it.isHeld) it.release() }
                proximityLock = null
                return
            }
            if (proximityLock != null) return
            val power = reactContext.getSystemService(Context.POWER_SERVICE) as PowerManager
            if (!power.isWakeLockLevelSupported(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK)) return
            proximityLock = power.newWakeLock(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK, "maveshi:voice-call").also {
                it.acquire(MAX_CALL_MS)
            }
        } catch (_: Exception) {
            // The call works without it
        }
    }

    /** Keeps the call alive in the background, with a notification that leads back to it. */
    @ReactMethod
    fun startCallService(title: String, text: String) {
        try {
            val intent = Intent(reactContext, CallService::class.java)
                .putExtra(CallService.EXTRA_TITLE, title)
                .putExtra(CallService.EXTRA_TEXT, text)
            ContextCompat.startForegroundService(reactContext, intent)
        } catch (_: Exception) {
            // Android refuses this when the app is not open: the call then works only while it is
        }
    }

    @ReactMethod
    fun stopCallService() {
        reactContext.stopService(Intent(reactContext, CallService::class.java))
    }

    override fun invalidate() {
        stopRingtone()
        setScreenOffAtEar(false)
        stopCallService()
        super.invalidate()
    }

    companion object {
        private const val MAX_CALL_MS = 3 * 60 * 60 * 1000L

        // Kept here because a call can be accepted before React Native has started
        @Volatile
        private var answeredCall: Call? = null

        fun setAnsweredCall(call: Call) {
            answeredCall = call
        }
    }
}
