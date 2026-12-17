package com.truesee.push

import android.app.KeyguardManager
import android.content.Context
import android.media.AudioAttributes
import android.media.Ringtone
import android.media.RingtoneManager
import android.os.Build
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class TrueSeePushModule : Module() {
  private var ringtone: Ringtone? = null

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("TrueSeePush")

    Events("onAction", "onIncomingCall", "onCallEnded")

    OnCreate {
      PushState.emit = { name, data -> sendEvent(name, data) }
    }

    OnDestroy {
      PushState.emit = null
      stopRingtone()
    }

    Function("setAccount") { userId: String?, apiBaseUrl: String ->
      PushState.setAccount(context, userId, apiBaseUrl)
      if (userId == null) PushNotifier.clearAll(context)
    }

    Function("setActiveConversation") { conversationId: String? ->
      PushState.activeConversationId = conversationId
      if (conversationId != null) PushNotifier.clearConversation(context, conversationId)
    }

    Function("takeAction") { PushState.takeAction() }

    Function("getRingingCall") { PushNotifier.ringingCall(context) }

    Function("cancelCall") { callId: String -> PushNotifier.cancelCall(context, callId) }

    Function("startRingtone") { startRingtone() }

    Function("stopRingtone") { stopRingtone() }

    Function("isLocked") {
      context.getSystemService(KeyguardManager::class.java).isKeyguardLocked
    }

    Function("showOverLockScreen") { show: Boolean -> PushState.showOverLockScreen(show) }
  }

  @Synchronized
  private fun startRingtone() {
    if (ringtone != null) return
    ringtone = RingtoneManager.getRingtone(
      context,
      RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
    )?.apply {
      audioAttributes = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build()
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) isLooping = true
      play()
    }
  }

  @Synchronized
  private fun stopRingtone() {
    ringtone?.stop()
    ringtone = null
  }
}
