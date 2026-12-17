package com.truesee.push

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener

/** Sees the intent of a tapped notification before JavaScript has started. */
class TrueSeePushPackage : Package {
  override fun createReactActivityLifecycleListeners(
    activityContext: Context
  ): List<ReactActivityLifecycleListener> = listOf(
    object : ReactActivityLifecycleListener {
      override fun onCreate(activity: Activity, savedInstanceState: Bundle?) {
        PushState.attach(activity)
        PushState.handleIntent(activity, activity.intent)
      }

      override fun onResume(activity: Activity) {
        PushState.appVisible = true
        PushState.activeConversationId?.let { PushNotifier.clearConversation(activity, it) }
      }

      override fun onPause(activity: Activity) {
        PushState.appVisible = false
      }

      override fun onNewIntent(intent: Intent): Boolean {
        PushState.handleIntent(activityContext, intent)
        return false
      }
    }
  )
}
