package com.truesee.push

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.os.Build
import android.view.WindowManager
import androidx.core.content.edit
import java.lang.ref.WeakReference

/** Extras of the intents that notifications open the app with. */
internal const val EXTRA_ACTION_ID = "truesee.actionId"
internal const val EXTRA_DATA_PREFIX = "truesee.data."

/**
 * What the notification code and the React side share. The process may be
 * started by a push alone, so anything needed then is in preferences.
 */
internal object PushState {
  /** True while the user looks at the app. */
  @Volatile var appVisible = false

  /** Chat on screen: its messages need no notification. */
  @Volatile var activeConversationId: String? = null

  /** The call a notification is ringing for, if any. */
  @Volatile var ringingCall: Map<String, String>? = null

  /** A call can be over before its (slower) ring push arrives. */
  @Volatile var lastEndedCallId: String? = null

  /** Set by the module while JavaScript listens. */
  @Volatile var emit: ((name: String, data: Map<String, String>) -> Unit)? = null

  private var pendingAction: Map<String, String>? = null
  private var activity = WeakReference<Activity>(null)

  private fun prefs(context: Context): SharedPreferences =
    context.getSharedPreferences("truesee.push", Context.MODE_PRIVATE)

  fun setAccount(context: Context, userId: String?, apiBaseUrl: String) {
    prefs(context).edit {
      putString("userId", userId)
      putString("apiBaseUrl", apiBaseUrl)
    }
  }

  /** The signed-in user; pushes for anyone else are dropped. */
  fun userId(context: Context): String? = prefs(context).getString("userId", null)

  fun apiBaseUrl(context: Context): String? = prefs(context).getString("apiBaseUrl", null)

  fun attach(activity: Activity) {
    this.activity = WeakReference(activity)
  }

  /** Keeps what a tapped notification asks for until JavaScript takes it. */
  fun handleIntent(context: Context, intent: Intent?) {
    val id = intent?.getStringExtra(EXTRA_ACTION_ID) ?: return
    // Android can deliver the same intent again, e.g. from the recent apps.
    val handled = prefs(context)
    if (handled.getString("handledAction", null) == id) return
    handled.edit { putString("handledAction", id) }
    if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return

    val data = intent.extras?.keySet().orEmpty()
      .filter { it.startsWith(EXTRA_DATA_PREFIX) }
      .associate { it.removePrefix(EXTRA_DATA_PREFIX) to intent.getStringExtra(it).orEmpty() }
    if (data["kind"] == "CALL") showOverLockScreen(true)
    synchronized(this) { pendingAction = data }
    emit?.invoke("onAction", emptyMap())
  }

  @Synchronized
  fun takeAction(): Map<String, String>? = pendingAction.also { pendingAction = null }

  /** Only for the duration of a call: the rest of the app stays locked. */
  fun showOverLockScreen(show: Boolean) {
    val current = activity.get() ?: return
    current.runOnUiThread {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
        current.setShowWhenLocked(show)
        current.setTurnScreenOn(show)
      } else {
        @Suppress("DEPRECATION")
        val flags = WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
          WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
        if (show) current.window.addFlags(flags) else current.window.clearFlags(flags)
      }
    }
  }
}
