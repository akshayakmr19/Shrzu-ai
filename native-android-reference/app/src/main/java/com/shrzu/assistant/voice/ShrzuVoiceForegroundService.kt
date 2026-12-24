package com.shrzu.assistant.voice

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import com.shrzu.assistant.wallpaper.ShrzuLiveWallpaperService
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.sqrt

/**
 * Hands-free foreground microphone service enabling "Hey Shrzu" wake word
 * detection and Picovoice Eagle owner-only speaker verification even while
 * the screen is locked or dimmed.
 */
class ShrzuVoiceForegroundService : Service() {

    companion object {
        const val CHANNEL_ID = "shrzu_hands_free_channel"
        const val NOTIFICATION_ID = 1042
        const val ACTION_START = "com.shrzu.assistant.ACTION_START_LISTENING"
        const val ACTION_STOP = "com.shrzu.assistant.ACTION_STOP_LISTENING"
        const val EXTRA_PICOVOICE_KEY = "extra_picovoice_key"
        const val EXTRA_EAGLE_PROFILE = "extra_eagle_profile"
    }

    private val running = AtomicBoolean(false)
    private var captureThread: Thread? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private var wakeWordEngine: WakeWordEngine = StubPorcupineWakeWordEngine()
    private var speakerVerifier: SpeakerVerificationEngine = StubEagleSpeakerVerifier()

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopCapture()
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
            return START_NOT_STICKY
        }

        val accessKey = intent?.getStringExtra(EXTRA_PICOVOICE_KEY).orEmpty()
        val eagleProfile = intent?.getByteArrayExtra(EXTRA_EAGLE_PROFILE)

        if (accessKey.isNotBlank()) {
            wakeWordEngine.initialize(accessKey, keywordLabel = "Hey Shrzu")
            speakerVerifier.initialize(accessKey, eagleProfile)
        }

        val notification = buildNotification(
            if (accessKey.isNotBlank()) "Listening for 'Hey Shrzu' (Owner Verified)"
            else "Hands-free mic ready — enter Picovoice key in Settings"
        )

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }

        acquireWakeLock()
        startCaptureLoop()
        return START_STICKY
    }

    @SuppressLint("MissingPermission")
    private fun startCaptureLoop() {
        if (running.getAndSet(true)) return

        captureThread = Thread {
            val sampleRate = 16000
            val frameLength = 512
            val minBuf = AudioRecord.getMinBufferSize(
                sampleRate,
                AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT
            )
            val bufferSize = maxOf(minBuf, frameLength * 4)

            val recorder = try {
                AudioRecord(
                    MediaRecorder.AudioSource.VOICE_RECOGNITION,
                    sampleRate,
                    AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT,
                    bufferSize
                )
            } catch (_: Exception) {
                running.set(false)
                return@Thread
            }

            if (recorder.state != AudioRecord.STATE_INITIALIZED) {
                recorder.release()
                running.set(false)
                return@Thread
            }

            val pcmFrame = ShortArray(frameLength)
            recorder.startRecording()

            try {
                while (running.get()) {
                    val read = recorder.read(pcmFrame, 0, pcmFrame.size)
                    if (read > 0) {
                        // Drive Live Wallpaper ambient glow amplitude
                        var sum = 0.0
                        for (i in 0 until read) {
                            val norm = pcmFrame[i] / 32768.0
                            sum += norm * norm
                        }
                        val rms = sqrt(sum / read).toFloat()
                        ShrzuLiveWallpaperService.currentAudioAmplitude =
                            (rms * 4.5f).coerceIn(0f, 1f)

                        // Step 1: Check Picovoice Porcupine wake word ("Hey Shrzu")
                        val wakeHit = wakeWordEngine.processFrame(pcmFrame)
                        if (wakeHit) {
                            // Step 2: Gate command with Picovoice Eagle speaker verification
                            val ownerScore = speakerVerifier.scoreFrame(pcmFrame)
                            if (speakerVerifier.isOwnerMatch(ownerScore)) {
                                broadcastOwnerWakeDetected(ownerScore)
                            }
                        }
                    }
                }
            } finally {
                ShrzuLiveWallpaperService.currentAudioAmplitude = 0f
                recorder.stop()
                recorder.release()
            }
        }.apply {
            name = "ShrzuMicCapture"
            isDaemon = true
            start()
        }
    }

    private fun broadcastOwnerWakeDetected(score: Float) {
        val intent = Intent("com.shrzu.assistant.OWNER_WAKE_DETECTED").apply {
            setPackage(packageName)
            putExtra("speaker_score", score)
        }
        sendBroadcast(intent)
    }

    private fun stopCapture() {
        running.set(false)
        captureThread?.interrupt()
        captureThread = null
        wakeWordEngine.release()
        speakerVerifier.release()
        releaseWakeLock()
    }

    private fun acquireWakeLock() {
        val pm = getSystemService(POWER_SERVICE) as PowerManager
        if (wakeLock?.isHeld != true) {
            wakeLock = pm.newWakeLock(
                PowerManager.PARTIAL_WAKE_LOCK,
                "Shrzu::HandsFreeMicLock"
            ).apply { acquire(10 * 60 * 1000L) }
        }
    }

    private fun releaseWakeLock() {
        wakeLock?.let { if (it.isHeld) it.release() }
        wakeLock = null
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Shrzu Hands-Free Assistant",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Listens locally for 'Hey Shrzu' and verifies your voiceprint."
            }
            val nm = getSystemService(NotificationManager::class.java)
            nm.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(text: String): Notification {
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Shrzu Active")
            .setContentText(text)
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()
    }

    override fun onDestroy() {
        stopCapture()
        super.onDestroy()
    }
}
