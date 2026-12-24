package com.shrzu.assistant.voice

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import com.shrzu.assistant.wallpaper.ShrzuLiveWallpaperService
import java.util.Locale
import java.util.UUID

/**
 * Native Android TextToSpeech (sweet female hi-IN / en-IN voice) + SpeechRecognizer
 * manager wired to animate Shrzu's audio waveform and live wallpaper aura while speaking.
 */
class ShrzuSpeechManager(
    context: Context,
    private val onTranscript: (String, Boolean) -> Unit,
    private val onSpeakingChanged: (Boolean) -> Unit,
    private val onError: (String) -> Unit
) : TextToSpeech.OnInitListener {

    private val appContext = context.applicationContext
    private var tts: TextToSpeech? = TextToSpeech(appContext, this)
    private var ttsReady = false
    private var speechRecognizer: SpeechRecognizer? = null

    override fun onInit(status: Int) {
        if (status != TextToSpeech.SUCCESS) {
            onError("Android TextToSpeech failed to initialize (status $status).")
            return
        }
        val engine = tts ?: return
        val hindiLocale = Locale("hi", "IN")
        val langResult = engine.setLanguage(hindiLocale)
        if (langResult == TextToSpeech.LANG_MISSING_DATA || langResult == TextToSpeech.LANG_NOT_SUPPORTED) {
            engine.setLanguage(Locale("en", "IN"))
        }

        // Warm, sweet female tuning
        engine.setPitch(1.1f)
        engine.setSpeechRate(0.95f)

        val femaleVoice = engine.voices?.firstOrNull { voice ->
            val name = voice.name.lowercase()
            (voice.locale.language == "hi" || voice.locale.country == "IN") &&
                (name.contains("female") || name.contains("hia") || name.contains("hie") || name.contains("ene"))
        }
        if (femaleVoice != null) {
            engine.voice = femaleVoice
        }

        engine.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(utteranceId: String?) {
                ShrzuLiveWallpaperService.currentAudioAmplitude = 0.65f
                onSpeakingChanged(true)
            }

            override fun onDone(utteranceId: String?) {
                ShrzuLiveWallpaperService.currentAudioAmplitude = 0f
                onSpeakingChanged(false)
            }

            @Deprecated("Deprecated in Java")
            override fun onError(utteranceId: String?) {
                ShrzuLiveWallpaperService.currentAudioAmplitude = 0f
                onSpeakingChanged(false)
                onError("TTS playback error occurred.")
            }
        })
        ttsReady = true
    }

    fun speak(text: String) {
        val clean = text.trim()
        if (clean.isEmpty()) return
        if (!ttsReady) {
            onError("Voice engine is still starting. Please try again.")
            return
        }
        val utteranceId = UUID.randomUUID().toString()
        tts?.speak(clean, TextToSpeech.QUEUE_FLUSH, null, utteranceId)
    }

    fun testVoice() {
        speak("Ji, main sun rahi hoon, bataiye kya help karun?")
    }

    fun stopSpeaking() {
        tts?.stop()
        ShrzuLiveWallpaperService.currentAudioAmplitude = 0f
        onSpeakingChanged(false)
    }

    fun startListening(languageTag: String = "en-IN") {
        if (!SpeechRecognizer.isRecognitionAvailable(appContext)) {
            onError("Speech recognition service is not available on this device.")
            return
        }
        stopSpeaking()
        if (speechRecognizer == null) {
            speechRecognizer = SpeechRecognizer.createSpeechRecognizer(appContext).apply {
                setRecognitionListener(object : RecognitionListener {
                    override fun onReadyForSpeech(params: Bundle?) {}
                    override fun onBeginningOfSpeech() {}
                    override fun onRmsChanged(rmsdB: Float) {
                        ShrzuLiveWallpaperService.currentAudioAmplitude =
                            ((rmsdB + 2f) / 12f).coerceIn(0f, 1f)
                    }
                    override fun onBufferReceived(buffer: ByteArray?) {}
                    override fun onEndOfSpeech() {
                        ShrzuLiveWallpaperService.currentAudioAmplitude = 0f
                    }
                    override fun onError(error: Int) {
                        ShrzuLiveWallpaperService.currentAudioAmplitude = 0f
                        onError("SpeechRecognizer error code: $error")
                    }
                    override fun onResults(results: Bundle?) {
                        val text = results
                            ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                            ?.firstOrNull()
                            .orEmpty()
                        if (text.isNotBlank()) onTranscript(text, true)
                    }
                    override fun onPartialResults(partialResults: Bundle?) {
                        val text = partialResults
                            ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                            ?.firstOrNull()
                            .orEmpty()
                        if (text.isNotBlank()) onTranscript(text, false)
                    }
                    override fun onEvent(eventType: Int, params: Bundle?) {}
                })
            }
        }

        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, languageTag)
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        }
        speechRecognizer?.startListening(intent)
    }

    fun stopListening() {
        speechRecognizer?.stopListening()
        ShrzuLiveWallpaperService.currentAudioAmplitude = 0f
    }

    fun release() {
        stopSpeaking()
        tts?.shutdown()
        tts = null
        speechRecognizer?.destroy()
        speechRecognizer = null
    }
}
