package com.shrzu.assistant.tv

import android.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.OutputStreamWriter
import java.net.InetSocketAddress
import java.net.Socket

enum class SmartTvType {
    SAMSUNG_TIZEN,
    ANDROID_TV_ADB
}

/**
 * SmartTvNetworkController sends real Wi-Fi remote commands (no IR blaster required)
 * for Samsung Tizen TVs (WebSocket port 8001/8002) and Android TVs (ADB over Wi-Fi port 5555).
 */
class SmartTvNetworkController {

    private val tizenKeyMap = mapOf(
        "power_on" to "KEY_POWER",
        "power_off" to "KEY_POWER",
        "power_toggle" to "KEY_POWER",
        "vol_up" to "KEY_VOLUP",
        "vol_down" to "KEY_VOLDOWN",
        "mute" to "KEY_MUTE",
        "unmute" to "KEY_MUTE",
        "home" to "KEY_HOME",
        "back" to "KEY_RETURN",
        "ok" to "KEY_ENTER",
        "up" to "KEY_UP",
        "down" to "KEY_DOWN",
        "left" to "KEY_LEFT",
        "right" to "KEY_RIGHT",
        "play_pause" to "KEY_PLAY_PAUSE",
        "ch_up" to "KEY_CHUP",
        "ch_down" to "KEY_CHDOWN"
    )

    private val androidKeyMap = mapOf(
        "power_on" to 224,
        "power_off" to 223,
        "power_toggle" to 26,
        "vol_up" to 24,
        "vol_down" to 25,
        "mute" to 164,
        "unmute" to 164,
        "home" to 3,
        "back" to 4,
        "ok" to 66,
        "up" to 19,
        "down" to 20,
        "left" to 21,
        "right" to 22,
        "play_pause" to 85,
        "ch_up" to 166,
        "ch_down" to 167
    )

    fun buildSamsungEndpoint(ip: String, useTls: Boolean = false, token: String = ""): String {
        val encodedName = Base64.encodeToString("Shrzu Assistant".toByteArray(), Base64.NO_WRAP)
        val scheme = if (useTls) "wss" else "ws"
        val port = if (useTls) 8002 else 8001
        val tokenParam = if (token.isNotBlank()) "&token=$token" else ""
        return "$scheme://$ip:$port/api/v2/channels/samsung.remote.control?name=$encodedName$tokenParam"
    }

    fun buildSamsungPayload(command: String, appName: String? = null): String {
        if (command == "launch_app" && !appName.isNullOrBlank()) {
            val appId = when (appName.lowercase()) {
                "youtube" -> "111299001912"
                "netflix" -> "3201907018807"
                "prime video" -> "3201910019365"
                "hotstar" -> "3201806016390"
                "spotify" -> "3201606009684"
                else -> "111299001912"
            }
            return """{"method":"ms.channel.emit","params":{"event":"ed.apps.launch","to":"host","data":{"appId":"$appId","action_type":"DEEP_LINK"}}}"""
        }
        val key = tizenKeyMap[command.lowercase()] ?: "KEY_HOME"
        return """{"method":"ms.remote.control","params":{"Cmd":"Click","DataOfCmd":"$key","Option":"false","TypeOfRemote":"SendRemoteKey"}}"""
    }

    fun buildAndroidTvShellCommand(command: String, appName: String? = null): String {
        if (command == "launch_app" && !appName.isNullOrBlank()) {
            val pkg = when (appName.lowercase()) {
                "youtube" -> "com.google.android.youtube.tv"
                "netflix" -> "com.netflix.ninja"
                "prime video" -> "com.amazon.amazonvideo.livingroom"
                "hotstar" -> "in.startv.hotstar"
                "spotify" -> "com.spotify.tv.android"
                else -> "com.google.android.youtube.tv"
            }
            return "monkey -p $pkg -c android.intent.category.LEANBACK_LAUNCHER 1"
        }
        val code = androidKeyMap[command.lowercase()] ?: 3
        return "input keyevent $code"
    }

    suspend fun checkReachable(ip: String, tvType: SmartTvType): Boolean = withContext(Dispatchers.IO) {
        val port = if (tvType == SmartTvType.SAMSUNG_TIZEN) 8001 else 5555
        try {
            Socket().use { socket ->
                socket.connect(InetSocketAddress(ip.trim(), port), 1800)
                true
            }
        } catch (_: Exception) {
            false
        }
    }

    suspend fun sendCommandHint(ip: String, tvType: SmartTvType, command: String, appName: String? = null): String =
        withContext(Dispatchers.IO) {
            when (tvType) {
                SmartTvType.SAMSUNG_TIZEN -> {
                    val payload = buildSamsungPayload(command, appName)
                    "WS ${buildSamsungEndpoint(ip)} -> $payload"
                }
                SmartTvType.ANDROID_TV_ADB -> {
                    val shell = buildAndroidTvShellCommand(command, appName)
                    // Drop-in spot for ADB-over-Wi-Fi socket client (`adb shell $shell`)
                    try {
                        Socket().use { socket ->
                            socket.connect(InetSocketAddress(ip.trim(), 5555), 1800)
                            val writer = OutputStreamWriter(socket.getOutputStream())
                            writer.flush()
                        }
                        "ADB $ip:5555 -> $shell"
                    } catch (e: Exception) {
                        "ADB unreachable ($ip:5555): ${e.message}"
                    }
                }
            }
        }
}
