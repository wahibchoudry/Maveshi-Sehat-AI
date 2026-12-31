package com.maveshisehatapp

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread
import org.json.JSONObject

/** Starts and stops the ringing on a push message, also when the app is closed, and declines a call. */
class IncomingCallReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == ACTION_DECLINE) {
            val call = Call.from(intent) ?: return
            IncomingCall.stop(context, call.id)
            decline(context, call)
            return
        }
        when (intent.getStringExtra("type")) {
            "incoming_call" -> Call.from(intent)?.let { if (readToken(context) != null) IncomingCall.show(context, it) }
            "call_over" -> IncomingCall.stop(context, intent.getStringExtra("callId") ?: return)
        }
    }

    /** Tells the caller, so that their phone stops calling. */
    private fun decline(context: Context, call: Call) {
        val token = readToken(context) ?: return
        val pending = goAsync()
        thread {
            try {
                val connection = URL("$API_BASE_URL/api/calls/reject").openConnection() as HttpURLConnection
                connection.requestMethod = "POST"
                connection.connectTimeout = TIMEOUT_MS
                connection.readTimeout = TIMEOUT_MS
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "application/json")
                connection.setRequestProperty("Authorization", "Bearer $token")
                connection.outputStream.use { it.write(JSONObject().put("conversationId", call.conversationId).toString().toByteArray()) }
                connection.responseCode
                connection.disconnect()
            } catch (_: Exception) {
                // No internet: the caller stops by themselves after 35 seconds
            } finally {
                pending.finish()
            }
        }
    }

    /** The login saved by the app (sessionStore.js), or null when nobody is signed in. */
    private fun readToken(context: Context): String? = try {
        val session = context.getSharedPreferences("maveshi_session_storage", Context.MODE_PRIVATE)
            .getString("@maveshi_user_session", null)
        session?.let { JSONObject(it).getJSONObject("profile").getString("token").takeIf(String::isNotEmpty) }
    } catch (_: Exception) {
        null
    }

    companion object {
        const val ACTION_DECLINE = "com.maveshisehatapp.DECLINE_CALL"
        private const val API_BASE_URL = "https://maveshi-sehat-api.onrender.com"
        private const val TIMEOUT_MS = 8000
    }
}
