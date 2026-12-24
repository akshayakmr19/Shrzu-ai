package com.shrzu.assistant.automation

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.Settings
import android.telephony.SmsManager
import androidx.core.content.ContextCompat
import java.io.ByteArrayOutputStream
import java.io.File

/**
 * Device control helpers wired directly to Shrzu's control_phone_action tool:
 * - Direct Call (ACTION_CALL) & SMS (SmsManager)
 * - MANAGE_EXTERNAL_STORAGE file search & read
 * - MediaProjection screen capture frame hook for Gemini Vision
 * - Shizuku shell runner (`svc wifi`/`svc bluetooth`) with Settings panel fallback
 */
object ShrzuDeviceActions {

    @SuppressLint("MissingPermission")
    fun placeDirectCall(context: Context, phoneNumber: String): Boolean {
        val granted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.CALL_PHONE
        ) == PackageManager.PERMISSION_GRANTED
        val uri = Uri.parse("tel:${phoneNumber.trim()}")
        val intent = Intent(if (granted) Intent.ACTION_CALL else Intent.ACTION_DIAL, uri).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        return granted
    }

    fun sendSms(context: Context, phoneNumber: String, message: String): Boolean {
        val granted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.SEND_SMS
        ) == PackageManager.PERMISSION_GRANTED
        if (!granted) return false
        return try {
            val smsManager = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                context.getSystemService(SmsManager::class.java)
            } else {
                @Suppress("DEPRECATION")
                SmsManager.getDefault()
            }
            smsManager.sendTextMessage(phoneNumber.trim(), null, message, null, null)
            true
        } catch (_: Exception) {
            false
        }
    }

    fun hasAllFilesAccess(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Environment.isExternalStorageManager()
        } else {
            true
        }
    }

    fun requestAllFilesAccess(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && !Environment.isExternalStorageManager()) {
            val intent = Intent(
                Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                Uri.parse("package:${context.packageName}")
            ).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
            context.startActivity(intent)
        }
    }

    fun searchFiles(query: String, maxResults: Int = 20): List<File> {
        val root = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS)
        if (!root.exists()) return emptyList()
        val needle = query.lowercase()
        val found = mutableListOf<File>()
        root.walkTopDown().maxDepth(4).forEach { file ->
            if (found.size < maxResults && file.isFile && file.name.lowercase().contains(needle)) {
                found.add(file)
            }
        }
        return found
    }

    fun readFilePreview(file: File, maxChars: Int = 4000): String {
        if (!file.exists() || !file.isFile) return ""
        return file.readText(Charsets.UTF_8).take(maxChars)
    }

    /** Captures a single screenshot frame via an active MediaProjection for Gemini Vision analysis. */
    fun captureScreenJpeg(
        projection: MediaProjection,
        width: Int,
        height: Int,
        densityDpi: Int
    ): ByteArray? {
        val reader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2)
        val display = projection.createVirtualDisplay(
            "ShrzuVisionCapture",
            width,
            height,
            densityDpi,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
            reader.surface,
            null,
            null
        )
        return try {
            val image = reader.acquireLatestImage() ?: return null
            val plane = image.planes[0]
            val pixelStride = plane.pixelStride
            val rowStride = plane.rowStride
            val rowPadding = rowStride - pixelStride * width
            val bitmap = Bitmap.createBitmap(
                width + rowPadding / pixelStride,
                height,
                Bitmap.Config.ARGB_8888
            )
            bitmap.copyPixelsFromBuffer(plane.buffer)
            image.close()

            val cropped = Bitmap.createBitmap(bitmap, 0, 0, width, height)
            val stream = ByteArrayOutputStream()
            cropped.compress(Bitmap.CompressFormat.JPEG, 78, stream)
            bitmap.recycle()
            cropped.recycle()
            stream.toByteArray()
        } catch (_: Exception) {
            null
        } finally {
            display.release()
            reader.close()
        }
    }
}

/**
 * Shizuku shell command runner for privileged Wi-Fi / Bluetooth toggles
 * with graceful fallback to native Android Settings panels when Shizuku isn't active.
 */
object ShizukuCommandRunner {

    private fun runViaShizuku(command: String): Boolean {
        return try {
            // Reflection keeps compilation green when rikka.shizuku.Shizuku isn't bundled yet.
            val shizukuClass = Class.forName("rikka.shizuku.Shizuku")
            val pingBinder = shizukuClass.getMethod("pingBinder").invoke(null) as? Boolean ?: false
            if (!pingBinder) return false

            val newProcess = shizukuClass.getDeclaredMethod(
                "newProcess",
                Array<String>::class.java,
                Array<String>::class.java,
                String::class.java
            )
            newProcess.isAccessible = true
            val process = newProcess.invoke(null, arrayOf("sh", "-c", command), null, null) as Process
            process.waitFor() == 0
        } catch (_: Exception) {
            false
        }
    }

    fun setWifiEnabled(context: Context, enable: Boolean): String {
        val cmd = if (enable) "svc wifi enable" else "svc wifi disable"
        if (runViaShizuku(cmd)) return "shizuku"

        val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            Intent(Settings.Panel.ACTION_WIFI)
        } else {
            Intent(Settings.ACTION_WIFI_SETTINGS)
        }.apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
        context.startActivity(intent)
        return "settings_fallback"
    }

    fun setBluetoothEnabled(context: Context, enable: Boolean): String {
        val cmd = if (enable) "svc bluetooth enable" else "svc bluetooth disable"
        if (runViaShizuku(cmd)) return "shizuku"

        val intent = Intent(Settings.ACTION_BLUETOOTH_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        return "settings_fallback"
    }
}
