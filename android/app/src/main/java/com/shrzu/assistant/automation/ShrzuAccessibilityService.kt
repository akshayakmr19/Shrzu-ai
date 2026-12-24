package com.shrzu.assistant.automation

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.Intent
import android.graphics.Path
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

/**
 * ShrzuAccessibilityService enables hands-free screen reading, node clicking,
 * scrolling, and guided automation across WhatsApp, YouTube, Facebook, and Instagram.
 */
class ShrzuAccessibilityService : AccessibilityService() {

    companion object {
        @Volatile
        var instance: ShrzuAccessibilityService? = null
            private set

        const val PKG_WHATSAPP = "com.whatsapp"
        const val PKG_YOUTUBE = "com.google.android.youtube"
        const val PKG_FACEBOOK = "com.facebook.katana"
        const val PKG_INSTAGRAM = "com.instagram.android"
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        // Events are inspected on demand by Gemini tool calls rather than continuously stored.
    }

    override fun onInterrupt() {
        // No pending blocking gestures to cancel.
    }

    override fun onDestroy() {
        instance = null
        super.onDestroy()
    }

    /** Reads visible text nodes from the active window (capped for concise LLM context). */
    fun readOnScreenText(maxNodes: Int = 80): String {
        val root = rootInActiveWindow ?: return ""
        val lines = mutableListOf<String>()
        collectText(root, lines, maxNodes)
        return lines.joinToString("\n")
    }

    private fun collectText(node: AccessibilityNodeInfo?, out: MutableList<String>, limit: Int) {
        if (node == null || out.size >= limit) return
        val label = node.text?.toString()?.trim()
            ?.takeIf { it.isNotEmpty() }
            ?: node.contentDescription?.toString()?.trim()?.takeIf { it.isNotEmpty() }
        if (label != null && out.lastOrNull() != label) {
            out.add(label)
        }
        for (i in 0 until node.childCount) {
            if (out.size >= limit) break
            collectText(node.getChild(i), out, limit)
        }
    }

    /** Finds the first visible node matching text or contentDescription and clicks it. */
    fun clickNodeByText(targetText: String): Boolean {
        val root = rootInActiveWindow ?: return false
        val matches = root.findAccessibilityNodeInfosByText(targetText)
        for (node in matches) {
            var current: AccessibilityNodeInfo? = node
            while (current != null) {
                if (current.isClickable) {
                    return current.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                }
                current = current.parent
            }
        }
        return false
    }

    /** Scrolls the active screen vertically ("down" or "up"). */
    fun scrollScreen(direction: String = "down"): Boolean {
        val metrics = resources.displayMetrics
        val x = metrics.widthPixels * 0.5f
        val startY = if (direction.equals("up", true)) metrics.heightPixels * 0.30f else metrics.heightPixels * 0.72f
        val endY = if (direction.equals("up", true)) metrics.heightPixels * 0.72f else metrics.heightPixels * 0.28f

        val path = Path().apply {
            moveTo(x, startY)
            lineTo(x, endY)
        }
        val gesture = GestureDescription.Builder()
            .addStroke(GestureDescription.StrokeDescription(path, 0L, 320L))
            .build()
        return dispatchGesture(gesture, null, null)
    }

    /** Opens a supported app and optionally searches/clicks a requested target label. */
    fun automateAppAction(appName: String, actionLabel: String? = null): Boolean {
        val pkg = when (appName.lowercase()) {
            "whatsapp" -> PKG_WHATSAPP
            "youtube" -> PKG_YOUTUBE
            "facebook" -> PKG_FACEBOOK
            "instagram" -> PKG_INSTAGRAM
            else -> return false
        }
        val launchIntent = packageManager.getLaunchIntentForPackage(pkg)?.apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        } ?: return false
        startActivity(launchIntent)
        if (!actionLabel.isNullOrBlank()) {
            clickNodeByText(actionLabel)
        }
        return true
    }
}
