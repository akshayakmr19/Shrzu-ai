package com.shrzu.assistant

import android.Manifest
import android.app.KeyguardManager
import android.app.WallpaperManager
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import com.shrzu.assistant.voice.ShrzuVoiceForegroundService
import com.shrzu.assistant.wallpaper.ShrzuLiveWallpaperService

/**
 * MainActivity configured for hands-free lock screen wake-up,
 * direct Live Wallpaper activation, and microphone foreground service control.
 */
class MainActivity : ComponentActivity() {

    private val micPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        val micGranted = grants[Manifest.permission.RECORD_AUDIO] == true
        if (micGranted) {
            startHandsFreeVoiceService(picovoiceAccessKey = "")
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        configureLockScreenBehavior()

        setContent {
            // Host ShrzuHomeScreen / VoiceprintSetupScreen composables here
        }
    }

    private fun configureLockScreenBehavior() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
            val keyguardManager = getSystemService(KeyguardManager::class.java)
            keyguardManager?.requestDismissKeyguard(this, null)
        } else {
            @Suppress("DEPRECATION")
            window.addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
                    WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD
            )
        }
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }

    /**
     * Triggered by "Activate Live Wallpaper Engine" button on the dashboard.
     * Opens the system live wallpaper picker pre-targeted at ShrzuLiveWallpaperService.
     */
    fun activateLiveWallpaper() {
        val intent = Intent(WallpaperManager.ACTION_CHANGE_LIVE_WALLPAPER).apply {
            putExtra(
                WallpaperManager.EXTRA_LIVE_WALLPAPER_COMPONENT,
                ComponentName(this@MainActivity, ShrzuLiveWallpaperService::class.java)
            )
        }
        startActivity(intent)
    }

    fun requestMicAndStartService(picovoiceAccessKey: String) {
        val hasMic = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED

        if (hasMic) {
            startHandsFreeVoiceService(picovoiceAccessKey)
        } else {
            val perms = buildList {
                add(Manifest.permission.RECORD_AUDIO)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    add(Manifest.permission.POST_NOTIFICATIONS)
                }
            }.toTypedArray()
            micPermissionLauncher.launch(perms)
        }
    }

    private fun startHandsFreeVoiceService(picovoiceAccessKey: String) {
        val serviceIntent = Intent(this, ShrzuVoiceForegroundService::class.java).apply {
            action = ShrzuVoiceForegroundService.ACTION_START
            putExtra(ShrzuVoiceForegroundService.EXTRA_PICOVOICE_KEY, picovoiceAccessKey)
        }
        ContextCompat.startForegroundService(this, serviceIntent)
    }

    fun stopHandsFreeVoiceService() {
        val serviceIntent = Intent(this, ShrzuVoiceForegroundService::class.java).apply {
            action = ShrzuVoiceForegroundService.ACTION_STOP
        }
        startService(serviceIntent)
    }
}
