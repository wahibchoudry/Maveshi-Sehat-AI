package com.maveshisehatapp

import android.content.Context
import android.print.PrintAttributes
import android.print.PrintManager
import android.webkit.WebView
import android.webkit.WebViewClient
import com.facebook.react.bridge.*

/** Opens Android's print screen for an HTML page, where it can be saved as a PDF or sent to a printer. */
class DocumentPrinterModule(private val reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    // Android reads the page while printing, so it must not be garbage collected
    private var printingView: WebView? = null

    override fun getName(): String = "DocumentPrinter"

    @ReactMethod
    fun printHtml(html: String, jobName: String, promise: Promise) {
        val activity = reactContext.currentActivity
        if (activity == null) {
            promise.reject("E_NO_ACTIVITY", "The app is not open")
            return
        }
        activity.runOnUiThread {
            try {
                val view = WebView(activity)
                var started = false
                view.webViewClient = object : WebViewClient() {
                    override fun onPageFinished(page: WebView, url: String?) {
                        if (started) return
                        started = true
                        try {
                            val printManager = activity.getSystemService(Context.PRINT_SERVICE) as PrintManager
                            printManager.print(jobName, page.createPrintDocumentAdapter(jobName), PrintAttributes.Builder().build())
                            promise.resolve(true)
                        } catch (e: Exception) {
                            promise.reject("E_PRINT_FAILED", e.message, e)
                        }
                    }
                }
                printingView = view
                view.loadDataWithBaseURL("file:///android_asset/", html, "text/html", "UTF-8", null)
            } catch (e: Exception) {
                promise.reject("E_PRINT_FAILED", e.message, e)
            }
        }
    }
}
