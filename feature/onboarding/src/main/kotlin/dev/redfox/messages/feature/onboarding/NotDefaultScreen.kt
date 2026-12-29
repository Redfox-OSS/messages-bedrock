package dev.redfox.messages.feature.onboarding

import android.app.role.RoleManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import dev.redfox.bedrock.components.EmptyState
import dev.redfox.bedrock.theme.BedrockTheme
import dev.redfox.messages.core.ui.R

/**
 * Shown instead of everything else while another app is the default SMS app. Google Play allows SMS access only to
 * the default app, and only while it is, so nothing is read or shown until Messages has the role back.
 */
@Composable
fun NotDefaultScreen(onRefresh: () -> Unit) {
    val context = LocalContext.current
    val role = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { onRefresh() }
    Box(Modifier.fillMaxSize().background(BedrockTheme.colors.background), contentAlignment = Alignment.Center) {
        EmptyState(
            icon = painterResource(R.drawable.ic_sms),
            title = "Another app has your texts",
            message = "Messages can read and send texts only while it's your default SMS app. Your conversations are safe and come back when you switch.",
            actionLabel = "Make it the default",
            onAction = {
                role.launch(context.getSystemService(RoleManager::class.java).createRequestRoleIntent(RoleManager.ROLE_SMS))
            },
        )
    }
}
