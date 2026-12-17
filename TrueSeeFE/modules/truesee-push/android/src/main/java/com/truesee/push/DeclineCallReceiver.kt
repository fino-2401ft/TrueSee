package com.truesee.push

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread
import org.json.JSONObject

/** Decline button: tells the server without opening the app. */
class DeclineCallReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val callId = intent.getStringExtra("callId") ?: return
    PushState.lastEndedCallId = callId
    PushNotifier.cancelCall(context, callId)
    PushState.emit?.invoke("onCallEnded", mapOf("callId" to callId))
    val token = intent.getStringExtra("token") ?: return
    val apiBaseUrl = PushState.apiBaseUrl(context) ?: return
    val pending = goAsync()
    thread {
      try {
        decline("$apiBaseUrl/calls/$callId/decline", token)
      } catch (e: Exception) {
        // The caller then sees "No answer" when the ring time is up.
        Log.w("TrueSeePush", "Could not decline the call", e)
      } finally {
        pending.finish()
      }
    }
  }

  private fun decline(url: String, token: String) {
    val connection = URL(url).openConnection() as HttpURLConnection
    try {
      connection.requestMethod = "POST"
      connection.connectTimeout = 4_000
      connection.readTimeout = 4_000
      connection.doOutput = true
      connection.setRequestProperty("Content-Type", "application/json")
      connection.outputStream.use {
        it.write(JSONObject(mapOf("token" to token)).toString().toByteArray())
      }
      connection.responseCode
    } finally {
      connection.disconnect()
    }
  }
}
