package com.truesee.push

import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

/** Receives every push, also when the app is closed. */
class PushMessagingService : FirebaseMessagingService() {
  // The app sends its current token to the server each time it starts.
  override fun onNewToken(token: String) = Unit

  override fun onMessageReceived(message: RemoteMessage) {
    val data = message.data
    if (data["recipientId"] == null || data["recipientId"] != PushState.userId(this)) return
    when (data["kind"]) {
      "CALL" -> onCall(data)
      "CALL_MISSED" -> onCallMissed(data)
      "CALL_TAKEN" -> stopRinging(data)
      "MESSAGE" -> if (!isOnScreen(data)) PushNotifier.showMessage(this, data)
      "LIKE", "COMMENT" -> PushNotifier.showActivity(this, data)
    }
  }

  private fun isOnScreen(data: Map<String, String>): Boolean =
    PushState.appVisible && PushState.activeConversationId == data["conversationId"]

  private fun onCall(data: Map<String, String>) {
    if (data["callId"] == PushState.lastEndedCallId) return
    val emit = PushState.emit
    // The open app has its own incoming call screen.
    if (PushState.appVisible && emit != null) {
      emit("onIncomingCall", data)
    } else {
      PushNotifier.showCall(this, data)
    }
  }

  private fun onCallMissed(data: Map<String, String>) {
    if (data["callId"] == null) return
    stopRinging(data)
    if (!isOnScreen(data)) PushNotifier.showMissedCall(this, data)
  }

  /** The call is over, or was answered in the browser. */
  private fun stopRinging(data: Map<String, String>) {
    val callId = data["callId"] ?: return
    PushState.lastEndedCallId = callId
    PushNotifier.cancelCall(this, callId)
    PushState.emit?.invoke("onCallEnded", data)
  }
}
