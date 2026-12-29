package dev.redfox.messages.core.data.scheduled

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import dagger.hilt.android.AndroidEntryPoint
import dagger.hilt.android.qualifiers.ApplicationContext
import dev.redfox.messages.core.common.ApplicationScope
import dev.redfox.messages.core.common.Dispatcher
import dev.redfox.messages.core.common.MessagesDispatcher
import dev.redfox.messages.core.data.RecipientCodec
import dev.redfox.messages.core.database.ScheduledDao
import dev.redfox.messages.core.telephony.IncomingMessageNotifier
import dev.redfox.messages.core.telephony.send.SmsSender
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Alarms for scheduled messages: exact when the user has allowed "Alarms & reminders", otherwise
 * within ten minutes (the shortest window Android gives), or later still if the phone is in deep sleep.
 */
@Singleton
class ScheduledAlarms @Inject constructor(
    @param:ApplicationContext private val context: Context,
) {
    private val alarmManager get() = context.getSystemService(AlarmManager::class.java)

    fun set(id: Long, sendAt: Long) {
        val alarms = alarmManager
        if (alarms.canScheduleExactAlarms()) {
            alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, sendAt, pendingIntent(id))
        } else {
            // Not setAndAllowWhileIdle: Android gives itself up to an hour for those.
            alarms.setWindow(AlarmManager.RTC_WAKEUP, sendAt, INEXACT_WINDOW_MS, pendingIntent(id))
        }
    }

    fun cancel(id: Long) = alarmManager.cancel(pendingIntent(id))

    private fun pendingIntent(id: Long): PendingIntent = PendingIntent.getBroadcast(
        context,
        id.toInt(),
        Intent(context, ScheduledSendReceiver::class.java).setAction(ACTION_SEND).putExtra(EXTRA_ID, id),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    internal companion object {
        const val ACTION_SEND = "dev.redfox.messages.SEND_SCHEDULED"
        const val EXTRA_ID = "id"
        const val INEXACT_WINDOW_MS = 10 * 60_000L
    }
}

/**
 * Taking the exact alarm permission away makes Android drop the app's exact alarms without telling it, so
 * every app start puts them back. Setting an alarm again replaces it. A message that is already overdue goes
 * through its alarm too, never straight to the radio, so it can't be sent twice; one due this very minute is
 * left alone, because its alarm may be what started the app.
 */
@Singleton
class ScheduledRearm @Inject constructor(
    private val dao: ScheduledDao,
    private val alarms: ScheduledAlarms,
) {
    suspend operator fun invoke(now: Long = System.currentTimeMillis()) {
        dao.pending().forEach { message -> rearmAt(message.sendAt, now)?.let { alarms.set(message.id, it) } }
    }
}

/** When to set a pending message's alarm at app start, or null to leave it to the alarm it already has. */
internal fun rearmAt(sendAt: Long, now: Long): Long? = when {
    sendAt > now -> sendAt
    sendAt < now - OVERDUE_GRACE_MS -> now + 1_000
    else -> null
}

private const val OVERDUE_GRACE_MS = 60_000L

/** Sends a stored scheduled message now: hands it to the radio and removes it from the schedule. */
@Singleton
class ScheduledSender @Inject constructor(
    private val dao: ScheduledDao,
    private val sms: SmsSender,
    private val notifier: IncomingMessageNotifier,
) {
    /** Blocking (the radio hand-off); call from an IO dispatcher. */
    suspend fun send(id: Long) {
        val message = dao.get(id) ?: return
        try {
            RecipientCodec.decode(message.recipients).forEach { sms.send(it, message.body, message.subscriptionId) }
            // It's an ordinary outgoing SMS now, with its own Sending / Sent / Failed status.
            dao.delete(id)
        } catch (e: RuntimeException) {
            Log.e(TAG, "Scheduled send failed", e)
            dao.markFailed(id)
            notifier.notifySendFailed(message.title)
        }
    }

    private companion object {
        const val TAG = "ScheduledSender"
    }
}

/** Fires at a scheduled message's time. */
@AndroidEntryPoint
class ScheduledSendReceiver : BroadcastReceiver() {

    @Inject lateinit var sender: ScheduledSender
    @Inject @ApplicationScope lateinit var scope: CoroutineScope
    @Inject @Dispatcher(MessagesDispatcher.IO) lateinit var io: CoroutineDispatcher

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != ScheduledAlarms.ACTION_SEND) return
        val id = intent.getLongExtra(ScheduledAlarms.EXTRA_ID, -1).takeIf { it > 0 } ?: return
        val pending = goAsync()
        scope.launch(io) {
            try {
                sender.send(id)
            } finally {
                pending.finish()
            }
        }
    }
}

/**
 * Alarms don't survive a reboot (or an app update). Re-arms every pending message; any whose
 * time passed while the phone was off is sent straight away, as Google Messages does.
 */
@AndroidEntryPoint
class ScheduledRestoreReceiver : BroadcastReceiver() {

    @Inject lateinit var dao: ScheduledDao
    @Inject lateinit var alarms: ScheduledAlarms
    @Inject lateinit var sender: ScheduledSender
    @Inject @ApplicationScope lateinit var scope: CoroutineScope
    @Inject @Dispatcher(MessagesDispatcher.IO) lateinit var io: CoroutineDispatcher

    override fun onReceive(context: Context, intent: Intent) {
        // The last one means exact alarms were just allowed: set again, the pending ones become exact.
        val rearms = setOf(
            Intent.ACTION_BOOT_COMPLETED,
            Intent.ACTION_MY_PACKAGE_REPLACED,
            AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED,
        )
        if (intent.action !in rearms) return
        val pending = goAsync()
        scope.launch(io) {
            try {
                val now = System.currentTimeMillis()
                dao.pending().forEach { message ->
                    if (message.sendAt <= now) sender.send(message.id) else alarms.set(message.id, message.sendAt)
                }
            } finally {
                pending.finish()
            }
        }
    }
}
