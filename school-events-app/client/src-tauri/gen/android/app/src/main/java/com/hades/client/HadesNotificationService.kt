package com.hades.events.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.os.Build
import android.os.IBinder

class HadesNotificationService : Service() {
  override fun onCreate() {
    super.onCreate()
    ensureChannel()
    startForeground(NotificationId, buildStatusNotification())
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    startForeground(NotificationId, buildStatusNotification())
    return START_STICKY
  }

  override fun onBind(intent: Intent?): IBinder? = null

  private fun buildStatusNotification(): Notification {
    val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
    val pendingIntent = PendingIntent.getActivity(
      this,
      0,
      launchIntent,
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )

    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(this, ChannelId)
    } else {
      Notification.Builder(this)
    }

    return builder
      .setContentTitle("Hades Sync")
      .setContentText("Connected to server")
      .setSmallIcon(android.R.drawable.stat_notify_sync)
      .setContentIntent(pendingIntent)
      .setOngoing(true)
      .build()
  }

  private fun ensureChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return

    val channel = NotificationChannel(
      ChannelId,
      "Hades Sync",
      NotificationManager.IMPORTANCE_LOW
    )
    val manager = getSystemService(NotificationManager::class.java)
    manager.createNotificationChannel(channel)
  }

  companion object {
    private const val ChannelId = "hades_notification_sync"
    private const val NotificationId = 2026
  }
}
