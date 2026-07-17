package org.gofit.app

import android.app.AlarmManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class GoFitReminderReliabilityModule(
  private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {
  override fun getName(): String = "GoFitReminderReliability"

  @ReactMethod
  fun canScheduleExactAlarms(promise: Promise) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
      promise.resolve(true)
      return
    }

    val alarmManager = reactContext.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    promise.resolve(alarmManager.canScheduleExactAlarms())
  }

  @ReactMethod
  fun openExactAlarmSettings(promise: Promise) {
    val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      Intent(
        Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
        Uri.parse("package:${reactContext.packageName}")
      )
    } else {
      buildApplicationDetailsIntent()
    }

    openSettingsIntent(intent, promise)
  }

  @ReactMethod
  fun isBatteryOptimizationEnabled(promise: Promise) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
      promise.resolve(false)
      return
    }

    val powerManager = reactContext.getSystemService(Context.POWER_SERVICE) as PowerManager
    promise.resolve(!powerManager.isIgnoringBatteryOptimizations(reactContext.packageName))
  }

  @ReactMethod
  fun openAppBatterySettings(promise: Promise) {
    openSettingsIntent(buildApplicationDetailsIntent(), promise)
  }

  private fun buildApplicationDetailsIntent(): Intent =
    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
      data = Uri.parse("package:${reactContext.packageName}")
    }

  private fun openSettingsIntent(intent: Intent, promise: Promise) {
    try {
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      reactContext.startActivity(intent)
      promise.resolve(null)
    } catch (error: Exception) {
      promise.reject("ERR_OPEN_SETTINGS", error)
    }
  }
}
