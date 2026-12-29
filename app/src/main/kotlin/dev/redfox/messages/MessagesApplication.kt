package dev.redfox.messages

import android.app.Application
import dagger.hilt.android.HiltAndroidApp
import dev.redfox.messages.core.common.ApplicationScope
import dev.redfox.messages.core.common.Dispatcher
import dev.redfox.messages.core.common.MessagesDispatcher
import dev.redfox.messages.core.data.scheduled.ScheduledRearm
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltAndroidApp
class MessagesApplication : Application() {

    @Inject lateinit var rearm: ScheduledRearm
    @Inject @ApplicationScope lateinit var scope: CoroutineScope
    @Inject @Dispatcher(MessagesDispatcher.IO) lateinit var io: CoroutineDispatcher

    override fun onCreate() {
        super.onCreate()
        scope.launch(io) { runCatching { rearm() } }
    }
}
