package com.shrzu.assistant.wallpaper

import android.graphics.*
import android.os.Handler
import android.os.Looper
import android.service.wallpaper.WallpaperService
import android.view.SurfaceHolder
import kotlin.math.*

/**
 * ShrzuLiveWallpaperService renders Shrzu's dark glowing midnight backdrop,
 * animated avatar aura ring, dynamic rose-pink/cyan ambient light waves,
 * and floating stardust across both the Home and Lock Screen.
 */
class ShrzuLiveWallpaperService : WallpaperService() {

    override fun onCreateEngine(): Engine = ShrzuWallpaperEngine()

    companion object {
        @Volatile
        var currentAudioAmplitude: Float = 0.0f
    }

    private inner class ShrzuWallpaperEngine : Engine() {

        private val handler = Handler(Looper.getMainLooper())
        private val frameDelayMs = 33L // ~30 FPS battery-conscious loop
        private var visible = false
        private var phase = 0f

        private val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG)
        private val auraPaint = Paint(Paint.ANTI_ALIAS_FLAG)
        private val wavePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeCap = Paint.Cap.ROUND
        }
        private val avatarRingPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
        }
        private val corePaint = Paint(Paint.ANTI_ALIAS_FLAG)
        private val particlePaint = Paint(Paint.ANTI_ALIAS_FLAG)
        private val wavePath = Path()

        private val particles = List(22) { idx ->
            Particle(
                xRatio = ((idx * 37) % 100) / 100f,
                yRatio = ((idx * 59) % 100) / 100f,
                radius = 1.6f + (idx % 4) * 1.1f,
                speed = 0.002f + (idx % 5) * 0.0008f,
                isPink = idx % 2 == 0
            )
        }

        private val drawRunnable = object : Runnable {
            override fun run() {
                drawFrame()
                if (visible) {
                    handler.postDelayed(this, frameDelayMs)
                }
            }
        }

        override fun onVisibilityChanged(visible: Boolean) {
            this.visible = visible
            handler.removeCallbacks(drawRunnable)
            if (visible) {
                handler.post(drawRunnable)
            }
        }

        override fun onSurfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {
            super.onSurfaceChanged(holder, format, width, height)
            bgPaint.shader = LinearGradient(
                0f, 0f, width.toFloat(), height.toFloat(),
                intArrayOf(
                    Color.parseColor("#151124"),
                    Color.parseColor("#0F0B1C"),
                    Color.parseColor("#0B0813")
                ),
                floatArrayOf(0f, 0.55f, 1f),
                Shader.TileMode.CLAMP
            )
        }

        override fun onSurfaceDestroyed(holder: SurfaceHolder) {
            super.onSurfaceDestroyed(holder)
            visible = false
            handler.removeCallbacks(drawRunnable)
        }

        override fun onDestroy() {
            super.onDestroy()
            visible = false
            handler.removeCallbacks(drawRunnable)
        }

        private fun drawFrame() {
            val holder = surfaceHolder
            var canvas: Canvas? = null
            try {
                canvas = holder.lockCanvas() ?: return
                val w = canvas.width.toFloat()
                val h = canvas.height.toFloat()
                val cx = w * 0.5f
                val cy = h * 0.44f
                val amp = currentAudioAmplitude.coerceIn(0f, 1f)

                phase += 0.045f + amp * 0.05f

                // 1. Deep midnight gradient backdrop
                canvas.drawRect(0f, 0f, w, h, bgPaint)

                // 2. Dynamic rose-pink & cyan ambient aura behind avatar center
                val auraRadius = min(w, h) * (0.42f + 0.03f * sin(phase) + amp * 0.08f)
                auraPaint.shader = RadialGradient(
                    cx, cy, auraRadius,
                    intArrayOf(
                        Color.argb((115 + amp * 55).toInt(), 244, 114, 182),
                        Color.argb((65 + amp * 30).toInt(), 34, 211, 238),
                        Color.TRANSPARENT
                    ),
                    floatArrayOf(0f, 0.52f, 1f),
                    Shader.TileMode.CLAMP
                )
                canvas.drawCircle(cx, cy, auraRadius, auraPaint)

                // 3. Flowing ambient silk light waves
                drawLightWave(canvas, w, h, yRatio = 0.62f, ampPx = 38f + amp * 44f, freq = 1.6f, speed = 1.0f,
                    color = Color.argb(120, 244, 114, 182), stroke = 4.5f)
                drawLightWave(canvas, w, h, yRatio = 0.67f, ampPx = 28f + amp * 36f, freq = 2.1f, speed = -0.78f,
                    color = Color.argb(105, 34, 211, 238), stroke = 3.5f)
                drawLightWave(canvas, w, h, yRatio = 0.72f, ampPx = 22f + amp * 28f, freq = 1.3f, speed = 0.55f,
                    color = Color.argb(72, 168, 85, 247), stroke = 2.8f)

                // 4. Breathing avatar halo canvas
                val baseRadius = min(w, h) * (0.16f + 0.008f * sin(phase * 0.9f) + amp * 0.03f)
                corePaint.shader = RadialGradient(
                    cx, cy, baseRadius,
                    intArrayOf(
                        Color.argb(230, 251, 207, 232),
                        Color.argb(190, 236, 72, 153),
                        Color.argb(140, 34, 211, 238)
                    ),
                    floatArrayOf(0f, 0.58f, 1f),
                    Shader.TileMode.CLAMP
                )
                canvas.drawCircle(cx, cy, baseRadius, corePaint)

                avatarRingPaint.strokeWidth = 3f + amp * 4f
                avatarRingPaint.color = Color.argb(150, 255, 255, 255)
                canvas.drawCircle(cx, cy, baseRadius + 16f + 6f * cos(phase), avatarRingPaint)

                // 5. Floating stardust particles
                for (p in particles) {
                    val py = ((p.yRatio - phase * p.speed) % 1f + 1f) % 1f * h
                    val px = p.xRatio * w + sin(phase * 0.6f + p.yRatio * 10f) * 18f
                    val alpha = (90 + 90 * abs(sin(phase + p.xRatio * 6f))).toInt()
                    particlePaint.color = if (p.isPink) {
                        Color.argb(alpha, 244, 114, 182)
                    } else {
                        Color.argb(alpha, 34, 211, 238)
                    }
                    canvas.drawCircle(px, py, p.radius, particlePaint)
                }
            } finally {
                if (canvas != null) {
                    holder.unlockCanvasAndPost(canvas)
                }
            }
        }

        private fun drawLightWave(
            canvas: Canvas,
            w: Float,
            h: Float,
            yRatio: Float,
            ampPx: Float,
            freq: Float,
            speed: Float,
            color: Int,
            stroke: Float
        ) {
            wavePath.reset()
            val baseY = h * yRatio
            val steps = 40
            for (i in 0..steps) {
                val t = i.toFloat() / steps
                val x = t * w
                val envelope = sin(t * PI).toFloat()
                val y = baseY + sin(t * PI * 2f * freq + phase * speed).toFloat() * ampPx * (0.35f + 0.65f * envelope)
                if (i == 0) wavePath.moveTo(x, y) else wavePath.lineTo(x, y)
            }
            wavePaint.color = color
            wavePaint.strokeWidth = stroke
            canvas.drawPath(wavePath, wavePaint)
        }
    }

    private data class Particle(
        val xRatio: Float,
        val yRatio: Float,
        val radius: Float,
        val speed: Float,
        val isPink: Boolean
    )
}
