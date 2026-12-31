package com.maveshisehatapp

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.media.AudioAttributes
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.Person
import androidx.core.content.ContextCompat
import java.util.Locale

/** Someone calling. `id` differs for each call, also in the same conversation. */
data class Call(
    val id: String,
    val conversationId: String,
    val callerName: String,
    val callerRole: String,
    val isVideo: Boolean
) {
    fun writeTo(intent: Intent): Intent = intent
        .putExtra("callId", id)
        .putExtra("conversationId", conversationId)
        .putExtra("callerName", callerName)
        .putExtra("callerRole", callerRole)
        .putExtra("isVideo", isVideo.toString())

    companion object {
        /** Push messages carry the same fields, all as text. */
        fun from(intent: Intent): Call? {
            val id = intent.getStringExtra("callId") ?: return null
            val conversationId = intent.getStringExtra("conversationId") ?: return null
            return Call(
                id,
                conversationId,
                intent.getStringExtra("callerName").orEmpty().ifEmpty { "Maveshi Sehat" },
                intent.getStringExtra("callerRole").orEmpty(),
                intent.getStringExtra("isVideo") != "false"
            )
        }
    }
}

/**
 * Rings while the app itself is not on screen: with a call page on a locked phone, and with a notification
 * on top while the phone is in use. It works without React Native, which takes seconds to start.
 */
object IncomingCall {
    private const val CHANNEL_ID = "maveshi_ringing"
    private const val NOTIFICATION_ID = 4102
    private const val EXTRA_CALL_ID = "maveshi.callId"
    const val RING_MS = 35_000L

    private var lastShownId: String? = null
    private var lastOverId: String? = null // Its push message can still arrive after the call is over

    /** The open call page, which closes with the ringing. */
    var page: IncomingCallActivity? = null

    /** Read from the notification: Android can remove the app from memory while it is ringing. */
    private fun ringingId(context: Context): String? =
        (context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).activeNotifications
            .find { it.id == NOTIFICATION_ID }?.notification?.extras?.getString(EXTRA_CALL_ID)

    fun isRinging(context: Context, call: Call) = ringingId(context) == call.id

    fun show(context: Context, call: Call) {
        if (call.id == lastShownId || call.id == lastOverId || CallService.isRunning || MainActivity.isOnScreen) return
        val app = context.applicationContext
        if (isRinging(app, call)) return
        stop(app) // Android opens the page only for a new notification
        lastShownId = call.id
        createChannel(app)
        try {
            NotificationManagerCompat.from(app).notify(NOTIFICATION_ID, buildNotification(app, call))
        } catch (_: SecurityException) {
            // Notifications are not allowed
        }
    }

    /** Stops the ringing of this call, or of any call. */
    fun stop(context: Context, callId: String? = null) {
        val ringing = ringingId(context)
        lastOverId = callId ?: ringing
        if (callId != null && ringing != null && ringing != callId) return
        NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID)
        page?.finish()
    }

    fun declineIntent(context: Context, call: Call): Intent =
        call.writeTo(Intent(context, IncomingCallReceiver::class.java).setAction(IncomingCallReceiver.ACTION_DECLINE))

    fun answerIntent(context: Context, call: Call): Intent = call.writeTo(
        Intent(context, MainActivity::class.java)
            .setAction(MainActivity.ACTION_ANSWER)
            .putExtra(MainActivity.EXTRA_SHOWN_AT, System.currentTimeMillis())
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    )

    /** The app's own language, which can differ from the phone's. */
    fun localized(context: Context): Context {
        val language = context.getSharedPreferences("maveshi_language", Context.MODE_PRIVATE).getString("language", null)
        val locale = Locale(if (language == "Urdu") "ur" else "en")
        val config = Configuration(context.resources.configuration).apply {
            setLocale(locale)
            setLayoutDirection(locale)
        }
        return context.createConfigurationContext(config)
    }

    private fun createChannel(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val channel = NotificationChannel(CHANNEL_ID, "Incoming calls", NotificationManager.IMPORTANCE_HIGH).apply {
            setSound(
                Settings.System.DEFAULT_RINGTONE_URI,
                AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build()
            )
            enableVibration(true)
            vibrationPattern = VIBRATION
            lockscreenVisibility = NotificationCompat.VISIBILITY_PUBLIC
        }
        context.getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
    }

    private fun buildNotification(context: Context, call: Call): android.app.Notification {
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        val openPage = PendingIntent.getActivity(
            context, 1, call.writeTo(Intent(context, IncomingCallActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)), flags
        )
        val answer = PendingIntent.getActivity(context, 2, answerIntent(context, call), flags)
        val decline = PendingIntent.getBroadcast(context, 3, declineIntent(context, call), flags)
        val caller = Person.Builder().setName(call.callerName).setImportant(true).build()
        val text = localized(context).getString(if (call.isVideo) R.string.incoming_video_call else R.string.incoming_voice_call)

        return NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(ContextCompat.getColor(context, R.color.notification))
            .setContentTitle(call.callerName)
            .setContentText(text)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setSound(Settings.System.DEFAULT_RINGTONE_URI, android.media.AudioManager.STREAM_RING)
            .setVibrate(VIBRATION)
            .setStyle(NotificationCompat.CallStyle.forIncomingCall(caller, decline, answer).setIsVideo(call.isVideo))
            .setContentIntent(openPage)
            .setFullScreenIntent(openPage, true)
            .setOngoing(true)
            .setTimeoutAfter(RING_MS)
            .addExtras(Bundle().apply { putString(EXTRA_CALL_ID, call.id) })
            .build()
            .apply { this.flags = this.flags or NotificationCompat.FLAG_INSISTENT } // Repeats the ringtone
    }

    private val VIBRATION = longArrayOf(0, 1000, 1000)
}
