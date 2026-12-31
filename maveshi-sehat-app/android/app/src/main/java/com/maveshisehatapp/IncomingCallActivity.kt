package com.maveshisehatapp

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.WindowManager
import android.widget.ImageButton
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity

/** The call page Android opens on a locked phone. */
class IncomingCallActivity : AppCompatActivity() {

    private val handler = Handler(Looper.getMainLooper())

    override fun attachBaseContext(newBase: Context) = super.attachBaseContext(IncomingCall.localized(newBase))

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        showOverLockScreen(true)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        setContentView(R.layout.incoming_call)
        IncomingCall.page = this
        showCall(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        showCall(intent)
    }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        if (IncomingCall.page === this) IncomingCall.page = null
        super.onDestroy()
    }

    private fun showCall(intent: Intent) {
        val call = Call.from(intent)
        if (call == null || !IncomingCall.isRinging(this, call)) {
            finish() // Already over
            return
        }
        handler.removeCallbacksAndMessages(null)
        handler.postDelayed({ IncomingCall.stop(this, call.id) }, IncomingCall.RING_MS)

        findViewById<TextView>(R.id.call_kind).setText(if (call.isVideo) R.string.incoming_video_call else R.string.incoming_voice_call)
        findViewById<TextView>(R.id.caller_initial).text = call.callerName.removePrefix("Dr. ").take(1).uppercase()
        findViewById<TextView>(R.id.caller_name).text = call.callerName
        findViewById<TextView>(R.id.caller_role).setText(if (call.callerRole == "vet") R.string.veterinarian else R.string.farmer)
        findViewById<ImageButton>(R.id.accept).setImageResource(if (call.isVideo) R.drawable.ic_call_video else R.drawable.ic_call)
        findViewById<View>(R.id.accept).setOnClickListener {
            MainActivity.current?.showOverLockScreen(true) // Otherwise Android first asks to unlock the phone
            startActivity(IncomingCall.answerIntent(this, call))
        }
        findViewById<View>(R.id.decline).setOnClickListener { sendBroadcast(IncomingCall.declineIntent(this, call)) }
    }
}
