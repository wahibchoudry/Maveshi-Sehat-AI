package com.maveshisehatapp

import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.os.Bundle
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import com.facebook.react.modules.i18nmanager.I18nUtil
import java.util.Locale

class MainActivity : ReactActivity() {

  /** Android's own pop-ups follow the direction of the app's language too (see values-ldrtl). */
  override fun attachBaseContext(newBase: Context) {
    super.attachBaseContext(newBase)
    val direction = Locale(if (I18nUtil.instance.isRTL(newBase)) "ur" else "en")
    applyOverrideConfiguration(Configuration().apply { setLayoutDirection(direction) })
  }

  /**
   * Always starts fresh. When Android has closed the app in the background, the screens it saved
   * cannot be restored (react-native-screens), and the app would crash when it is opened again.
   */
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
    current = this
    readAnsweredCall(intent)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    readAnsweredCall(intent)
  }

  override fun onResume() {
    super.onResume()
    isOnScreen = true
  }

  override fun onPause() {
    isOnScreen = false
    super.onPause()
  }

  override fun onDestroy() {
    if (current === this) current = null
    super.onDestroy()
  }

  /** A call accepted on the call page or in its notification. CallContext.jsx connects it. */
  private fun readAnsweredCall(intent: Intent) {
    if (intent.action != ACTION_ANSWER) return
    // Android repeats an old intent when it brings a closed app back
    if (System.currentTimeMillis() - intent.getLongExtra(EXTRA_SHOWN_AT, 0) > ANSWER_MS) return
    val call = Call.from(intent) ?: return
    IncomingCall.stop(this, call.id)
    showOverLockScreen(true) // Until the call ends
    CallSupportModule.setAnsweredCall(call)
  }

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "maveshisehatapp"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)

  companion object {
    const val ACTION_ANSWER = "com.maveshisehatapp.ANSWER_CALL"
    const val EXTRA_SHOWN_AT = "shownAt"
    private const val ANSWER_MS = 60_000L

    var current: MainActivity? = null
      private set

    /** The app rings by itself while it is on screen (CallContext.jsx). */
    var isOnScreen = false
      private set
  }
}
