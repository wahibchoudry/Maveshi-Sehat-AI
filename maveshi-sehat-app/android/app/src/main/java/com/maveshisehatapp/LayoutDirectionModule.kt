package com.maveshisehatapp

import android.content.Context
import android.content.Intent
import com.facebook.react.bridge.*
import com.facebook.react.modules.i18nmanager.I18nUtil

/** Remembers the app's language and turns the whole layout right-to-left for Urdu. */
class LayoutDirectionModule(private val reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    private val prefs = reactContext.getSharedPreferences("maveshi_language", Context.MODE_PRIVATE)

    override fun getName(): String = "LayoutDirection"

    /** As they were when the app started. */
    override fun getConstants(): Map<String, Any?> = mapOf(
        "isRtl" to I18nUtil.instance.isRTL(reactContext),
        "language" to prefs.getString("language", null),
        "chosenByUser" to prefs.getBoolean("chosen", false)
    )

    @ReactMethod
    fun saveLanguage(language: String, chosenByUser: Boolean) {
        prefs.edit().putString("language", language).putBoolean("chosen", chosenByUser).apply()
    }

    /** React Native reads the direction only when it starts, so the app is started again. */
    @ReactMethod
    fun restart(rtl: Boolean) {
        val launch = reactContext.packageManager.getLaunchIntentForPackage(reactContext.packageName)?.component ?: return
        val i18n = I18nUtil.instance
        i18n.allowRTL(reactContext, false) // Follow the app's language, not the phone's
        i18n.forceRTL(reactContext, rtl)
        // Waits until what was saved just before is on disk
        listOf("com.facebook.react.modules.i18nmanager.I18nUtil", "maveshi_language", "maveshi_session_storage").forEach {
            reactContext.getSharedPreferences(it, Context.MODE_PRIVATE).edit().commit()
        }
        reactContext.startActivity(Intent.makeRestartActivityTask(launch))
        Runtime.getRuntime().exit(0)
    }
}
