package com.truesee.push

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.media.AudioAttributes
import android.media.RingtoneManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.Person
import java.util.UUID

private const val CHANNEL_CALLS = "calls"
private const val CHANNEL_MISSED = "missed_calls"
private const val CHANNEL_MESSAGES = "messages"
private const val CHANNEL_ACTIVITY = "activity"

private const val TAG_CALL = "call"
private const val TAG_MISSED = "missed"
private const val TAG_CHAT = "chat"
private const val TAG_ACTIVITY = "activity"

private const val EXTRA_COUNT = "truesee.count"

/** The server gives up after 40 s; this is only for a lost "missed" push. */
private const val RING_TIMEOUT_MS = 45_000L

private val RING_VIBRATION = longArrayOf(0, 800, 1200)

/** Draws the notifications. Needs no JavaScript, so the app can be closed. */
@SuppressLint("MissingPermission") // Without the permission Android shows nothing.
internal object PushNotifier {
  private fun manager(context: Context) = NotificationManagerCompat.from(context)

  private fun createChannels(context: Context) {
    val calls = NotificationChannel(CHANNEL_CALLS, "Incoming calls", NotificationManager.IMPORTANCE_HIGH)
    calls.setSound(
      RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
      AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build()
    )
    calls.enableVibration(true)
    calls.vibrationPattern = RING_VIBRATION
    calls.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    manager(context).createNotificationChannels(
      listOf(
        calls,
        NotificationChannel(CHANNEL_MESSAGES, "Messages", NotificationManager.IMPORTANCE_HIGH),
        NotificationChannel(CHANNEL_MISSED, "Missed calls", NotificationManager.IMPORTANCE_HIGH),
        NotificationChannel(CHANNEL_ACTIVITY, "Likes and comments", NotificationManager.IMPORTANCE_DEFAULT)
      )
    )
  }

  private fun builder(context: Context, channel: String): NotificationCompat.Builder {
    createChannels(context)
    return NotificationCompat.Builder(context, channel)
      .setSmallIcon(R.drawable.ic_truesee_push)
      .setColor(Color.rgb(11, 31, 42))
      .setAutoCancel(true)
  }

  /** Opens the app and hands `data` to JavaScript. */
  private fun openApp(context: Context, requestKey: String, data: Map<String, String>): PendingIntent {
    val intent = requireNotNull(context.packageManager.getLaunchIntentForPackage(context.packageName))
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    intent.putExtra(EXTRA_ACTION_ID, UUID.randomUUID().toString())
    data.forEach { (key, value) -> intent.putExtra(EXTRA_DATA_PREFIX + key, value) }
    return PendingIntent.getActivity(
      context,
      requestKey.hashCode(),
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }

  fun showCall(context: Context, data: Map<String, String>) {
    val callId = data["callId"] ?: return
    val video = data["mediaType"] == "VIDEO"
    val caller = Person.Builder()
      .setName(data["callerName"].orEmpty().ifEmpty { "TrueSee" })
      .setImportant(true)
      .build()
    val open = openApp(context, "open:$callId", data + ("action" to "open"))
    val answer = openApp(context, "accept:$callId", data + ("action" to "accept"))
    val decline = PendingIntent.getBroadcast(
      context,
      callId.hashCode(),
      Intent(context, DeclineCallReceiver::class.java)
        .putExtra("callId", callId)
        .putExtra("token", data["declineToken"]),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    val notification = builder(context, CHANNEL_CALLS)
      .setContentTitle(data["callerName"])
      .setContentText(if (video) "Incoming video call" else "Incoming voice call")
      .setStyle(
        NotificationCompat.CallStyle.forIncomingCall(caller, decline, answer).setIsVideo(video)
      )
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setFullScreenIntent(open, true)
      .setContentIntent(open)
      .setOngoing(true)
      .setAutoCancel(false)
      .setTimeoutAfter(RING_TIMEOUT_MS)
      .build()
    // Ring until it is answered, not once.
    notification.flags = notification.flags or Notification.FLAG_INSISTENT
    PushState.ringingCall = data
    manager(context).notify(TAG_CALL, callId.hashCode(), notification)
  }

  fun cancelCall(context: Context, callId: String) {
    if (PushState.ringingCall?.get("callId") == callId) PushState.ringingCall = null
    manager(context).cancel(TAG_CALL, callId.hashCode())
  }

  /** The ringing call, unless its notification is already gone. */
  fun ringingCall(context: Context): Map<String, String>? {
    val call = PushState.ringingCall ?: return null
    val id = call["callId"].hashCode()
    return call.takeIf {
      manager(context).activeNotifications.any { it.tag == TAG_CALL && it.id == id }
    }
  }

  fun showMissedCall(context: Context, data: Map<String, String>) {
    val callId = data["callId"] ?: return
    val notification = builder(context, CHANNEL_MISSED)
      .setContentTitle(data["callerName"])
      .setContentText(
        if (data["mediaType"] == "VIDEO") "Missed video call" else "Missed voice call"
      )
      .setCategory(NotificationCompat.CATEGORY_MISSED_CALL)
      .setContentIntent(openApp(context, "missed:$callId", data))
      .build()
    manager(context).notify(TAG_MISSED, callId.hashCode(), notification)
  }

  /** One notification per chat; more messages raise its count. */
  fun showMessage(context: Context, data: Map<String, String>) {
    val conversationId = data["conversationId"] ?: return
    val id = conversationId.hashCode()
    val before = manager(context).activeNotifications
      .firstOrNull { it.tag == TAG_CHAT && it.id == id }
      ?.notification?.extras?.getInt(EXTRA_COUNT, 0) ?: 0
    val count = before + 1
    val notification = builder(context, CHANNEL_MESSAGES)
      .setContentTitle(data["title"])
      .setContentText(if (count == 1) data["body"] else "$count new messages")
      .setNumber(count)
      .setCategory(NotificationCompat.CATEGORY_MESSAGE)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setContentIntent(openApp(context, "chat:$conversationId", data))
      .build()
    notification.extras.putInt(EXTRA_COUNT, count)
    manager(context).notify(TAG_CHAT, id, notification)
  }

  /** The chat is being read: its messages and missed calls are seen. */
  fun clearConversation(context: Context, conversationId: String) {
    manager(context).cancel(TAG_CHAT, conversationId.hashCode())
  }

  fun showActivity(context: Context, data: Map<String, String>) {
    val postId = data["postId"] ?: return
    val notification = builder(context, CHANNEL_ACTIVITY)
      .setContentTitle(data["title"])
      .setContentText(data["body"])
      .setContentIntent(openApp(context, "post:$postId", data))
      .build()
    manager(context).notify(TAG_ACTIVITY, (data["kind"] + postId).hashCode(), notification)
  }

  fun clearAll(context: Context) {
    PushState.ringingCall = null
    manager(context).cancelAll()
  }
}
