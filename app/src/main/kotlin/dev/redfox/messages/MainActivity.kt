package dev.redfox.messages

import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.unit.IntOffset
import androidx.compose.animation.core.VisibilityThreshold
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dagger.hilt.android.AndroidEntryPoint
import dev.chrisbanes.haze.rememberHazeState
import dev.redfox.messages.core.model.AppAccent
import dev.redfox.messages.core.model.AppSettings
import dev.redfox.messages.core.telephony.MessageLaunchExtras
import dev.redfox.messages.core.ui.mvi.CollectEffects
import dev.redfox.messages.core.ui.theme.MessagesTheme
import dev.redfox.messages.feature.conversations.ConversationsKey
import dev.redfox.messages.feature.onboarding.NotDefaultScreen
import dev.redfox.messages.feature.onboarding.OnboardingKey
import dev.redfox.messages.feature.search.SearchOverlay
import dev.redfox.messages.feature.thread.ThreadKey
import dev.redfox.messages.feature.thread.newchat.NewConversationKey
import dev.redfox.messages.navigation.MessagesNavHost
import dev.redfox.messages.navigation.SearchItem
import dev.redfox.messages.navigation.BarItems
import dev.redfox.messages.navigation.Tabs
import dev.redfox.messages.navigation.rememberNavigator
import dev.redfox.bedrock.effects.LocalHazeState
import dev.redfox.bedrock.motion.BrDurations
import dev.redfox.bedrock.motion.BrMotion
import dev.redfox.bedrock.navigation.BrNavBar
import dev.redfox.bedrock.navigation.rememberCompactNavState
import dev.redfox.bedrock.theme.BedrockTheme
import kotlinx.coroutines.flow.Flow

@AndroidEntryPoint
class MainActivity : ComponentActivity() {

    private val viewModel: MainViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        // Bedrock is always dark: light system-bar icons regardless of the system theme.
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
        )
        super.onCreate(savedInstanceState)
        // Only a fresh launch: after a configuration change the stack already shows it.
        if (savedInstanceState == null) handleExternal(intent)
        setContent {
            val state by viewModel.state.collectAsStateWithLifecycle()
            val settings = state.settings
            MessagesTheme(accent = settings?.accent ?: AppAccent.Default) {
                val hazeState = rememberHazeState()
                CompositionLocalProvider(LocalHazeState provides hazeState) {
                    Box(Modifier.fillMaxSize().background(BedrockTheme.colors.background)) {
                        // Wait for the first settings read so the start destination is right.
                        LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { viewModel.dispatch(MainIntent.Refresh) }
                        if (settings != null && settings.onboardingCompleted && !state.isDefaultSmsApp) {
                            NotDefaultScreen(onRefresh = { viewModel.dispatch(MainIntent.Refresh) })
                        } else if (settings != null) {
                            MessagesShell(
                                settings = settings,
                                effects = viewModel.effects,
                                onExit = ::finish,
                            )
                        }
                    }
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleExternal(intent)
    }

    private fun handleExternal(intent: Intent?) {
        intent?.toExternalOpen()?.let(viewModel::dispatch)
    }
}

/**
 * Reads where an incoming intent wants to go: a conversation from one of our notifications,
 * or another app's `sms:` / `smsto:` link or text share (`sms_body`, `EXTRA_TEXT`).
 */
private fun Intent.toExternalOpen(): MainIntent.OpenExternal? {
    val threadId = getLongExtra(MessageLaunchExtras.THREAD_ID, -1)
    val notificationAddress = getStringExtra(MessageLaunchExtras.ADDRESS)
    if (threadId > 0 || notificationAddress != null) {
        return MainIntent.OpenExternal(threadId, listOfNotNull(notificationAddress), body = null)
    }
    if (action != Intent.ACTION_SENDTO && action != Intent.ACTION_SEND && action != Intent.ACTION_VIEW) return null
    val uri = data
    val addresses = if (uri?.scheme in SmsSchemes) {
        Uri.decode(uri?.schemeSpecificPart.orEmpty()).substringBefore('?')
            .split(',', ';')
            .map { it.trim() }
            .filter { it.isNotEmpty() }
    } else emptyList()
    val body = getStringExtra("sms_body")
        ?: getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()
        ?: uri?.takeIf { it.isHierarchical }?.getQueryParameter("body")
        ?: Uri.decode(uri?.schemeSpecificPart.orEmpty()).substringAfter("?body=", "").ifEmpty { null }
    if (addresses.isEmpty() && body.isNullOrBlank()) return null
    return MainIntent.OpenExternal(threadId = -1, addresses = addresses, body = body)
}

private val SmsSchemes = setOf("sms", "smsto", "mms", "mmsto")

@Composable
private fun MessagesShell(
    settings: AppSettings,
    effects: Flow<MainEffect>,
    onExit: () -> Unit,
) {
    val navigator = rememberNavigator(if (settings.onboardingCompleted) ConversationsKey else OnboardingKey)
    val selectedTab = Tabs.indexOfFirst { it.key == navigator.current }
    // Compacts the nav while lists scroll toward their end; expands on reverse, top, or destination change.
    val compactNav = rememberCompactNavState(resetKey = navigator.current)
    // Search opens in place over the current tab, growing out of the nav bar's search pill.
    var searchOpen by rememberSaveable { mutableStateOf(false) }
    CollectEffects(effects) { effect ->
        // Before onboarding finishes there's no inbox to open into.
        if (!settings.onboardingCompleted) return@CollectEffects
        when (effect) {
            is MainEffect.OpenThread -> navigator.openFromOutside(
                ThreadKey(effect.threadId, addresses = effect.addresses, draft = effect.draft)
            )
            is MainEffect.PickRecipient -> navigator.openFromOutside(NewConversationKey(effect.draft))
        }
    }

    Box(Modifier.fillMaxSize().nestedScroll(compactNav.connection)) {
        MessagesNavHost(
            navigator = navigator,
            versionLabel = "${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})",
            onExit = onExit,
        )
        // The floating nav belongs to tab destinations only; pushed screens get the full height.
        AnimatedVisibility(
            visible = selectedTab >= 0 && !searchOpen,
            modifier = Modifier.align(Alignment.BottomCenter),
            // Rises calmly when returning from a pushed screen; sinks away when leaving.
            enter = slideInVertically(BrMotion.glide(IntOffset.VisibilityThreshold)) { it / 2 } +
                fadeIn(tween(BrDurations.Enter, easing = BrMotion.Calm)),
            exit = slideOutVertically(BrMotion.settle(IntOffset.VisibilityThreshold)) { it / 2 } +
                fadeOut(tween(BrDurations.Fade, easing = BrMotion.Calm)),
        ) {
            BrNavBar(
                items = BarItems,
                selectedIndex = selectedTab,
                onSelect = { index ->
                    // Past the tabs is New message: open the composer; the pill settles back.
                    val tab = Tabs.getOrNull(index)
                    if (tab != null) navigator.selectTab(tab.key) else navigator.navigate(NewConversationKey())
                },
                accessory = SearchItem,
                onAccessory = { searchOpen = true },
                compact = compactNav.compact,
            )
        }
        SearchOverlay(
            open = searchOpen,
            onClose = { searchOpen = false },
            onOpenThread = { navigator.navigate(ThreadKey(it)) },
        )
    }
}
