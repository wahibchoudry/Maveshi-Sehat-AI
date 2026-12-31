package com.maveshisehatapp

import android.app.Activity
import android.os.Build
import android.view.WindowManager

/** Lets this page be seen and used on a locked phone, and turns the screen on for it. */
@Suppress("DEPRECATION")
fun Activity.showOverLockScreen(show: Boolean) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
        setShowWhenLocked(show)
        setTurnScreenOn(show)
        return
    }
    val flags = WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
    if (show) window.addFlags(flags) else window.clearFlags(flags)
}
