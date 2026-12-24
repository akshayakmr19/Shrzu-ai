package com.shrzu.assistant.automation

import android.app.Notification
import android.app.RemoteInput
import android.content.Intent
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import java.util.concurrent.CopyOnWriteArrayList

data class CapturedNotification(
    val key: String,
    val packageName: String,
    val title: String,
    val text: String,
    val timestamp: Long,
    val replyAction: Notification.Action?
)

/**
 * ShrzuNotificationService captures incoming messages and alerts so Shrzu can
 * read them aloud in Hinglish/Hindi/English and dispatch quick inline replies.
 */
class ShrzuNotificationService : NotificationListenerService() {

    companion object {
        private val recentItems = CopyOnWriteArrayList<CapturedNotification>()
        var onNewNotification: ((CapturedNotification) -> Unit)? = null

        fun getRecent(limit: Int = 10): List<CapturedNotification> =
            recentItems.take(limit)

        fun sendQuickReply(context: android.content.Context, notifKey: String, replyText: String): Boolean {
            val item = recentItems.firstOrNull { it.key == notifKey } ?: return false
            val action = item.replyAction ?: return false
            val remoteInputs = action.remoteInputs ?: return false
            if (remoteInputs.isEmpty()) return false

            val intent = Intent()
            val bundle = Bundle()
            for (input in remoteInputs) {
                bundle.putCharSequence(input.resultKey, replyText)
            }
            RemoteInput.addResultsToIntent(remoteInputs, intent, bundle)
            return try {
                action.actionIntent.send(context, 0, intent)
                true
            } catch (_: Exception) {
                false
            }
        }
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        val notification = sbn?.notification ?: return
        val extras = notification.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString().orEmpty()
        if (title.isBlank() && text.isBlank()) return

        val replyAction = notification.actions?.firstOrNull { action ->
            action.remoteInputs?.isNotEmpty() == true
        }

        val captured = CapturedNotification(
            key = sbn.key,
            packageName = sbn.packageName,
            title = title,
            text = text,
            timestamp = sbn.postTime,
            replyAction = replyAction
        )
        recentItems.add(0, captured)
        while (recentItems.size > 25) {
            recentItems.removeAt(recentItems.lastIndex)
        }
        onNewNotification?.invoke(captured)
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification?) {
        if (sbn == null) return
        recentItems.removeAll { it.key == sbn.key }
    }
}
