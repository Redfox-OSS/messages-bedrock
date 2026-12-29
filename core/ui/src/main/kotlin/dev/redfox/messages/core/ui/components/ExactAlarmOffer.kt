package dev.redfox.messages.core.ui.components

import android.app.AlarmManager
import android.content.Intent
import android.provider.Settings
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.core.net.toUri
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import dev.redfox.bedrock.components.IconTile
import dev.redfox.bedrock.components.ListGroup
import dev.redfox.bedrock.components.ListRow
import dev.redfox.messages.core.ui.R

/**
 * Offers Android's "Alarms & reminders" permission, which scheduled messages need to go out on the minute. Shows
 * nothing once it's allowed.
 */
@Composable
fun ExactAlarmOffer(modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val alarms = remember { context.getSystemService(AlarmManager::class.java) }
    var exact by remember { mutableStateOf(alarms.canScheduleExactAlarms()) }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { exact = alarms.canScheduleExactAlarms() }
    if (exact) return
    ListGroup(modifier) {
        ListRow(
            title = "Send on the exact minute",
            subtitle = "Allow alarms for Messages. Without it, texts can go out 10 minutes late or more",
            leading = { IconTile(painterResource(R.drawable.ic_schedule)) },
            chevron = true,
            onClick = {
                val page = Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, "package:${context.packageName}".toUri())
                runCatching { context.startActivity(page) }
            },
        )
    }
}
