package com.shrzu.assistant.voice

/**
 * Clean interfaces + immediate-compile stubs for Picovoice Porcupine ("Hey Shrzu")
 * and Picovoice Eagle speaker verification.
 *
 * To activate real on-device owner-only voice filtering in Android Studio:
 * 1. Add dependencies to app/build.gradle.kts:
 *    implementation("ai.picovoice:porcupine-android:3.0.3")
 *    implementation("ai.picovoice:eagle-android:1.0.2")
 * 2. Place your custom "hey_shrzu_android.ppn" in src/main/assets/
 * 3. Provide your Picovoice AccessKey from Shrzu Settings -> Voiceprint Setup.
 */

interface WakeWordEngine {
    val isReady: Boolean
    fun initialize(accessKey: String, keywordLabel: String = "Hey Shrzu"): Boolean
    fun processFrame(pcm16k: ShortArray): Boolean
    fun release()
}

interface SpeakerVerificationEngine {
    val isEnrolled: Boolean
    var matchThreshold: Float
    fun initialize(accessKey: String, serializedProfile: ByteArray?): Boolean
    fun enrollChunk(pcm16k: ShortArray): EnrollmentProgress
    fun finalizeProfile(): ByteArray?
    fun scoreFrame(pcm16k: ShortArray): Float
    fun isOwnerMatch(score: Float): Boolean = score >= matchThreshold
    fun release()
}

data class EnrollmentProgress(
    val percentage: Float,
    val feedback: String,
    val complete: Boolean
)

/**
 * Default Porcupine adapter stub so the project compiles immediately before
 * Picovoice SDK artifacts and custom .ppn keyword models are bundled.
 */
class StubPorcupineWakeWordEngine : WakeWordEngine {
    override var isReady: Boolean = false
        private set

    override fun initialize(accessKey: String, keywordLabel: String): Boolean {
        isReady = accessKey.isNotBlank()
        // Real implementation:
        // porcupine = Porcupine.Builder()
        //     .setAccessKey(accessKey)
        //     .setKeywordPath("hey_shrzu_android.ppn")
        //     .setSensitivity(0.65f)
        //     .build(context)
        return isReady
    }

    override fun processFrame(pcm16k: ShortArray): Boolean {
        if (!isReady) return false
        // Real implementation: return porcupine.process(pcm16k) >= 0
        return false
    }

    override fun release() {
        isReady = false
    }
}

/**
 * Default Eagle speaker-verification adapter stub so 15-second voice enrollment
 * and threshold gating work cleanly as a drop-in contract.
 */
class StubEagleSpeakerVerifier(
    override var matchThreshold: Float = 0.72f
) : SpeakerVerificationEngine {

    override var isEnrolled: Boolean = false
        private set

    private var enrolledSamples = 0
    private val targetSamples = 16000 * 15 // 15 seconds at 16 kHz

    override fun initialize(accessKey: String, serializedProfile: ByteArray?): Boolean {
        isEnrolled = serializedProfile != null && serializedProfile.isNotEmpty()
        // Real implementation:
        // eagle = Eagle.Builder()
        //     .setAccessKey(accessKey)
        //     .setSpeakerProfile(EagleProfile(serializedProfile))
        //     .build(context)
        return accessKey.isNotBlank()
    }

    override fun enrollChunk(pcm16k: ShortArray): EnrollmentProgress {
        enrolledSamples += pcm16k.size
        val pct = (enrolledSamples.toFloat() / targetSamples).coerceIn(0f, 1f) * 100f
        val done = pct >= 100f
        if (done) isEnrolled = true
        return EnrollmentProgress(
            percentage = pct,
            feedback = if (done) "Voiceprint ready" else "Keep speaking naturally...",
            complete = done
        )
    }

    override fun finalizeProfile(): ByteArray? {
        return if (isEnrolled) ByteArray(0) else null
    }

    override fun scoreFrame(pcm16k: ShortArray): Float {
        if (!isEnrolled) return 0f
        // Real implementation: return eagle.process(pcm16k).firstOrNull() ?: 0f
        return 0f
    }

    override fun release() {
        // Real implementation: eagle?.delete()
    }
}
