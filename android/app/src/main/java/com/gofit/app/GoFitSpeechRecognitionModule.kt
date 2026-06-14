package com.gofit.app

import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.speech.RecognitionSupport
import android.speech.RecognitionSupportCallback
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableArray
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.util.Locale
import java.util.concurrent.Executor

class GoFitSpeechRecognitionModule(
  private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext), RecognitionListener {
  private val mainHandler = Handler(Looper.getMainLooper())
  private var speechRecognizer: SpeechRecognizer? = null

  override fun getName(): String = "GoFitSpeechRecognition"

  @ReactMethod
  fun isRecognitionAvailable(promise: Promise) {
    mainHandler.post {
      promise.resolve(SpeechRecognizer.isRecognitionAvailable(reactContext))
    }
  }

  @ReactMethod
  fun isOnDeviceRecognitionAvailable(promise: Promise) {
    mainHandler.post {
      val available = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
        SpeechRecognizer.isOnDeviceRecognitionAvailable(reactContext)
      promise.resolve(available)
    }
  }

  @ReactMethod
  fun startListening(languageTag: String?, preferOnDevice: Boolean, promise: Promise) {
    mainHandler.post {
      if (!SpeechRecognizer.isRecognitionAvailable(reactContext)) {
        promise.reject("ERR_SPEECH_UNAVAILABLE", "Speech recognition is not available.")
        return@post
      }

      destroyRecognizer()

      val useOnDevice = preferOnDevice &&
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
        SpeechRecognizer.isOnDeviceRecognitionAvailable(reactContext)

      try {
        speechRecognizer = if (useOnDevice) {
          SpeechRecognizer.createOnDeviceSpeechRecognizer(reactContext)
        } else {
          SpeechRecognizer.createSpeechRecognizer(reactContext)
        }.also { recognizer ->
          recognizer.setRecognitionListener(this)
          recognizer.startListening(buildRecognizerIntent(languageTag, useOnDevice))
        }
      } catch (error: RuntimeException) {
        destroyRecognizer()
        promise.reject("ERR_SPEECH_START_FAILED", error.message ?: "Speech recognition failed to start.")
        return@post
      }

      val result = Arguments.createMap().apply {
        putBoolean("onDevice", useOnDevice)
      }
      promise.resolve(result)
    }
  }

  @ReactMethod
  fun checkRecognitionSupport(languageTag: String?, preferOnDevice: Boolean, promise: Promise) {
    mainHandler.post {
      if (!SpeechRecognizer.isRecognitionAvailable(reactContext)) {
        promise.resolve(
          buildSupportResult(
            available = false,
            onDevice = false,
            languageStatus = "unsupported",
            reason = "speech_unavailable",
          )
        )
        return@post
      }

      val useOnDevice = preferOnDevice &&
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
        SpeechRecognizer.isOnDeviceRecognitionAvailable(reactContext)

      if (preferOnDevice && !useOnDevice) {
        promise.resolve(
          buildSupportResult(
            available = false,
            onDevice = true,
            languageStatus = "unsupported",
            reason = "on_device_unavailable",
          )
        )
        return@post
      }

      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
        promise.resolve(
          buildSupportResult(
            available = true,
            onDevice = useOnDevice,
            languageStatus = "unknown",
          )
        )
        return@post
      }

      val supportRecognizer = try {
        if (useOnDevice) {
          SpeechRecognizer.createOnDeviceSpeechRecognizer(reactContext)
        } else {
          SpeechRecognizer.createSpeechRecognizer(reactContext)
        }
      } catch (error: RuntimeException) {
        promise.resolve(
          buildSupportResult(
            available = false,
            onDevice = useOnDevice,
            languageStatus = "unknown",
            reason = "client",
          )
        )
        return@post
      }

      supportRecognizer.checkRecognitionSupport(
        buildRecognizerIntent(languageTag, useOnDevice),
        mainExecutor,
        object : RecognitionSupportCallback {
          override fun onSupportResult(recognitionSupport: RecognitionSupport) {
            supportRecognizer.destroy()
            promise.resolve(buildSupportResult(languageTag, useOnDevice, recognitionSupport))
          }

          override fun onError(error: Int) {
            supportRecognizer.destroy()
            promise.resolve(
              buildSupportResult(
                available = false,
                onDevice = useOnDevice,
                languageStatus = "unknown",
                reason = speechErrorCode(error),
              )
            )
          }
        }
      )
    }
  }

  @ReactMethod
  fun requestModelDownload(languageTag: String?, promise: Promise) {
    mainHandler.post {
      if (
        Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
        !SpeechRecognizer.isRecognitionAvailable(reactContext)
      ) {
        promise.resolve(false)
        return@post
      }

      val recognizer = try {
        if (
          Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
          SpeechRecognizer.isOnDeviceRecognitionAvailable(reactContext)
        ) {
          SpeechRecognizer.createOnDeviceSpeechRecognizer(reactContext)
        } else {
          SpeechRecognizer.createSpeechRecognizer(reactContext)
        }
      } catch (error: RuntimeException) {
        promise.resolve(false)
        return@post
      }

      try {
        recognizer.triggerModelDownload(buildRecognizerIntent(languageTag, true))
        promise.resolve(true)
      } catch (error: RuntimeException) {
        promise.resolve(false)
      } finally {
        recognizer.destroy()
      }
    }
  }

  @ReactMethod
  fun openSpeechSettings(promise: Promise) {
    mainHandler.post {
      val settingsIntent = Intent(Settings.ACTION_VOICE_INPUT_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }

      try {
        reactContext.startActivity(settingsIntent)
        promise.resolve(null)
      } catch (error: RuntimeException) {
        try {
          reactContext.startActivity(
            Intent(Settings.ACTION_SETTINGS).apply {
              addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
          )
          promise.resolve(null)
        } catch (fallbackError: RuntimeException) {
          promise.reject("ERR_SPEECH_SETTINGS_UNAVAILABLE", "Speech settings are unavailable.")
        }
      }
    }
  }

  @ReactMethod
  fun stopListening(promise: Promise) {
    mainHandler.post {
      speechRecognizer?.stopListening()
      promise.resolve(null)
    }
  }

  @ReactMethod
  fun cancelListening(promise: Promise) {
    mainHandler.post {
      speechRecognizer?.cancel()
      destroyRecognizer()
      promise.resolve(null)
    }
  }

  @ReactMethod
  fun addListener(eventName: String) {
    // Required by React Native's NativeEventEmitter.
  }

  @ReactMethod
  fun removeListeners(count: Int) {
    // Required by React Native's NativeEventEmitter.
  }

  override fun onReadyForSpeech(params: Bundle?) = Unit

  override fun onBeginningOfSpeech() = Unit

  override fun onRmsChanged(rmsdB: Float) = Unit

  override fun onBufferReceived(buffer: ByteArray?) = Unit

  override fun onEndOfSpeech() = Unit

  override fun onError(error: Int) {
    emitError(error)
    destroyRecognizer()
  }

  override fun onResults(results: Bundle?) {
    emitTextEvent(FINAL_EVENT, bestResults(results))
    destroyRecognizer()
  }

  override fun onPartialResults(partialResults: Bundle?) {
    emitTextEvent(PARTIAL_EVENT, bestResults(partialResults))
  }

  override fun onEvent(eventType: Int, params: Bundle?) = Unit

  override fun invalidate() {
    super.invalidate()
    mainHandler.post {
      destroyRecognizer()
    }
  }

  private fun buildRecognizerIntent(languageTag: String?, preferOffline: Boolean): Intent =
    Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
      putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
      putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
      putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5)
      putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, reactContext.packageName)
      putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, preferOffline)

      if (!languageTag.isNullOrBlank()) {
        putExtra(RecognizerIntent.EXTRA_LANGUAGE, languageTag)
      }
    }

  private fun bestResults(results: Bundle?): List<String> {
    val values = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
    return values?.filter { it.isNotBlank() }.orEmpty()
  }

  private fun destroyRecognizer() {
    speechRecognizer?.destroy()
    speechRecognizer = null
  }

  private fun emitTextEvent(eventName: String, alternatives: List<String>) {
    val payload = Arguments.createMap().apply {
      putString("text", alternatives.firstOrNull().orEmpty())
      putArray("alternatives", alternatives.toWritableArray())
    }
    reactContext
      .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit(eventName, payload)
  }

  private fun emitError(error: Int) {
    val payload = Arguments.createMap().apply {
      putString("code", speechErrorCode(error))
      putString("message", speechErrorMessage(error))
    }
    reactContext
      .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit(ERROR_EVENT, payload)
  }

  private fun speechErrorCode(error: Int): String =
    when (error) {
      SpeechRecognizer.ERROR_AUDIO -> "audio"
      SpeechRecognizer.ERROR_CLIENT -> "client"
      SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "permission"
      SpeechRecognizer.ERROR_NETWORK -> "network"
      SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "network_timeout"
      SpeechRecognizer.ERROR_NO_MATCH -> "no_match"
      SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "busy"
      SpeechRecognizer.ERROR_SERVER -> "server"
      SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "speech_timeout"
      SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED -> "language_not_supported"
      SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE -> "language_unavailable"
      else -> "unknown"
    }

  private fun speechErrorMessage(error: Int): String =
    when (error) {
      SpeechRecognizer.ERROR_NO_MATCH -> "No speech match was recognized."
      SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "No speech was heard."
      SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Microphone permission is required."
      SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "Speech recognition is busy."
      SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED -> "The requested speech language is not supported."
      SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE -> "The requested offline speech language is not installed."
      SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT ->
        "Speech recognition needs a working network connection."
      else -> "Speech recognition failed."
    }

  private val mainExecutor = Executor { command ->
    mainHandler.post(command)
  }

  private fun buildSupportResult(
    languageTag: String?,
    onDevice: Boolean,
    recognitionSupport: RecognitionSupport
  ) =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      if (onDevice) {
        val installed = recognitionSupport.installedOnDeviceLanguages
        val supported = recognitionSupport.supportedOnDeviceLanguages
        val pending = recognitionSupport.pendingOnDeviceLanguages

        when {
          languageMatches(installed, languageTag) ->
            buildSupportResult(true, true, "installed", null, installed, supported, pending)
          languageMatches(pending, languageTag) ->
            buildSupportResult(false, true, "pending", "language_unavailable", installed, supported, pending)
          languageMatches(supported, languageTag) ->
            buildSupportResult(false, true, "downloadable", "language_unavailable", installed, supported, pending)
          else ->
            buildSupportResult(false, true, "unsupported", "language_not_supported", installed, supported, pending)
        }
      } else {
        val online = recognitionSupport.onlineLanguages

        if (languageMatches(online, languageTag)) {
          buildSupportResult(true, false, "online", null, supportedLanguages = online)
        } else {
          buildSupportResult(
            false,
            false,
            "unsupported",
            "language_not_supported",
            supportedLanguages = online,
          )
        }
      }
    } else {
      buildSupportResult(true, onDevice, "unknown")
    }

  private fun buildSupportResult(
    available: Boolean,
    onDevice: Boolean,
    languageStatus: String,
    reason: String? = null,
    installedLanguages: List<String> = emptyList(),
    supportedLanguages: List<String> = emptyList(),
    pendingLanguages: List<String> = emptyList(),
  ) =
    Arguments.createMap().apply {
      putBoolean("available", available)
      putBoolean("onDevice", onDevice)
      putString("languageStatus", languageStatus)
      if (reason != null) {
        putString("reason", reason)
      }
      putArray("installedLanguages", installedLanguages.toWritableArray())
      putArray("supportedLanguages", supportedLanguages.toWritableArray())
      putArray("pendingLanguages", pendingLanguages.toWritableArray())
    }

  private fun languageMatches(languages: List<String>, languageTag: String?): Boolean {
    if (languageTag.isNullOrBlank()) {
      return languages.isNotEmpty()
    }

    val requested = languageTag.lowercase(Locale.ROOT)
    val requestedBase = requested.substringBefore('-')

    return languages.any { language ->
      val normalized = language.lowercase(Locale.ROOT)
      normalized == requested || normalized.substringBefore('-') == requestedBase
    }
  }

  private fun List<String>.toWritableArray(): WritableArray =
    Arguments.createArray().also { array ->
      forEach { value -> array.pushString(value) }
    }

  private companion object {
    const val PARTIAL_EVENT = "GoFitSpeechRecognitionPartial"
    const val FINAL_EVENT = "GoFitSpeechRecognitionFinal"
    const val ERROR_EVENT = "GoFitSpeechRecognitionError"
  }
}
