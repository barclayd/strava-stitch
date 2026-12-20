@file:OptIn(
    androidx.compose.material3.ExperimentalMaterial3Api::class,
    androidx.compose.foundation.layout.ExperimentalLayoutApi::class,
)

package com.barksoft.stitch

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.*
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.automirrored.rounded.HelpOutline
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.*
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.barksoft.stitch.StitchDesign as D

class MainActivity : ComponentActivity() {
    private val model by viewModels<StitchModel>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val light =
            SystemBarStyle.light(android.graphics.Color.TRANSPARENT, android.graphics.Color.WHITE)
        enableEdgeToEdge(light, light)
        setContent { StitchApp(model) }
        if (savedInstanceState == null) handle(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handle(intent)
    }

    private fun handle(incoming: Intent) {
        if (incoming.action == Intent.ACTION_VIEW) {
            val url = incoming.dataString ?: return
            incoming.data = null
            model.callback(url)
        }
    }
}

@Composable
fun StitchApp(model: StitchModel) {
    val context = LocalContext.current
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val launcher =
        rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) {
            model.save(
                it.data?.data?.takeIf { _ -> it.resultCode == android.app.Activity.RESULT_OK }
            )
        }
    val save: (Save) -> Unit = { file ->
        if (!model.busy && model.output == null) {
            model.output = file
            val filename =
                if (file == Save.Photos && model.galleryFailed) "stitch-photos-incomplete.zip"
                else file.filename
            try {
                launcher.launch(
                    Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = file.type
                        putExtra(Intent.EXTRA_TITLE, filename)
                    }
                )
            } catch (_: Exception) {
                model.output = null
                model.error = "Open a file manager to save your copy."
            }
        }
    }

    var editSample by remember(model.step) { mutableStateOf(false) }
    var menu by remember { mutableStateOf(false) }
    var licence by remember { mutableStateOf(false) }
    val resources = LocalResources.current
    var disconnect by remember { mutableStateOf(false) }
    val state = rememberLazyListState()
    val demo = !model.signedIn
    val welcome = !model.local && model.step == Step.Welcome
    val home = !model.local && (welcome || model.signedIn && model.step == Step.Choose)
    val branded = home || !model.local && model.step in setOf(Step.Upload, Step.SampleResult)
    val navigation = LocalFocusManager.current
    val stage = model.status.stage()
    val back: () -> Unit = {
        if (!model.busy) {
            navigation.clearFocus()
            when {
                model.local -> model.openFiles(false)
                model.step == Step.Finish -> model.navigate(Step.Review)
                model.step == Step.Choose || model.step == Step.SampleResult ->
                    model.navigate(Step.Welcome)
                else -> model.navigate(Step.Choose)
            }
        }
    }
    LaunchedEffect(model.page, model.workspace?.page, model.initialized) { model.pageView() }
    LaunchedEffect(model.workspace?.page, model.signedIn) { state.scrollToItem(0) }
    LaunchedEffect(model.step, model.local) { navigation.clearFocus() }
    LaunchedEffect(model.status.polling, model.preview?.id, model.busy, lifecycle) {
        if (model.status.polling && !model.busy && model.preview != null)
            lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) { model.poll() }
    }
    LaunchedEffect(Unit) { model.recent() }
    BackHandler(!home || model.busy, onBack = back)
    BackHandler(home && model.search.isNotBlank()) {
        navigation.clearFocus()
        model.search = ""
    }
    MaterialTheme(
        colorScheme =
            lightColorScheme(
                primary = D.green,
                onPrimary = D.paper,
                primaryContainer = D.note,
                secondary = D.green,
                onSurface = D.ink,
                onSurfaceVariant = D.reason,
                surfaceContainer = D.soft,
                surface = D.paper,
                background = D.paper,
                onBackground = D.ink,
                outline = D.accent,
            )
    ) {
        if (demo && !model.local && model.step == Step.Choose) {
            SamplePicker(model, back)
            return@MaterialTheme
        }
        Scaffold(
            contentWindowInsets =
                WindowInsets.safeDrawing.only(WindowInsetsSides.Top + WindowInsetsSides.Horizontal),
            topBar = {
                if (home && WindowInsets.isImeVisible) return@Scaffold
                TopAppBar(
                    title = {
                        if (branded)
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(7.dp),
                            ) {
                                Image(
                                    painterResource(R.drawable.stitch_mark),
                                    null,
                                    Modifier.size(24.dp, 32.dp),
                                )
                                Copy("stitch", 27, D.green, 650, 32f, -1.8f, lines = 1)
                            }
                        else
                            Copy(
                                when {
                                    model.local -> "Merge GPX files"
                                    model.step == Step.Finish -> "Activity details"
                                    model.step == Step.Review -> "Review stitch"
                                    else -> "Choose activities"
                                },
                                21,
                                D.ink,
                                600,
                                26f,
                                -.5f,
                                modifier = Modifier.semantics { heading() },
                                lines = 1,
                            )
                    },
                    navigationIcon = {
                        if (!branded)
                            IconButton(back, enabled = !model.busy) {
                                Icon(Icons.AutoMirrored.Rounded.ArrowBack, "Back")
                            }
                    },
                    actions = {
                        if (home) {
                            IconButton({ menu = true }, enabled = !model.busy) {
                                Icon(Icons.Rounded.MoreVert, "Menu")
                            }
                        } else if (model.step == Step.SampleResult && !model.local) {
                            TextButton(
                                { editSample = true },
                                Modifier.padding(end = 12.dp).semantics {
                                    contentDescription = "Sample details and GPX"
                                },
                                colors =
                                    ButtonDefaults.textButtonColors(containerColor = sampleGreen),
                                shape = RoundedCornerShape(9.dp),
                            ) {
                                Copy("Sample", 13, D.green, 650, 18f)
                                Icon(Icons.Rounded.ExpandMore, null, Modifier.size(17.dp))
                            }
                        } else if (demo && !model.local)
                            Box(Modifier.padding(end = 18.dp)) { DemoBadge() }
                    },
                )
            },
            bottomBar = {
                when {
                    model.local -> FileDock(model, save)
                    welcome -> WelcomeDock(model)
                    model.step == Step.SampleResult -> SampleResultDock(model)
                    model.step == Step.Choose -> if (model.workspace != null) SelectionDock(model)
                    model.step == Step.Review ->
                        Dock {
                            if (demo)
                                Action("Merge sample rides", enabled = !model.busy) {
                                    model.navigate(Step.SampleResult)
                                }
                            else
                                Action(
                                    "Continue",
                                    enabled = !model.busy,
                                    icon = Icons.AutoMirrored.Rounded.ArrowForward,
                                ) {
                                    model.navigate(Step.Finish)
                                }
                        }
                    model.step == Step.Finish -> FinishDock(model)
                    else -> UploadDock(model, stage)
                }
            },
        ) { insets ->
            Box(
                Modifier.fillMaxSize().padding(insets).consumeWindowInsets(insets),
                contentAlignment = Alignment.TopCenter,
            ) {
                val width =
                    if (model.step == Step.Review && !model.local) Modifier
                    else Modifier.widthIn(max = 720.dp)
                Column(width.fillMaxSize()) {
                    if (
                        !model.local &&
                            model.status.preparation == null &&
                            (model.error != null || model.message != null)
                    ) {
                        Column(Modifier.padding(horizontal = 16.dp)) {
                            model.error?.let { Banner(it, true) }
                            model.message?.let { Banner(it) }
                        }
                    }
                    val destination = if (model.local) "files" else model.step.name
                    key(destination) {
                        val show = remember { Animatable(0f) }
                        LaunchedEffect(Unit) { show.animateTo(1f, tween(245, easing = D.ease)) }
                        Box(
                            Modifier.fillMaxSize().graphicsLayer {
                                alpha = show.value
                                translationY = (1 - show.value) * 14.dp.toPx()
                            }
                        ) {
                            when {
                                model.local ->
                                    Column(
                                        Modifier.fillMaxSize()
                                            .verticalScroll(rememberScrollState())
                                            .padding(horizontal = 20.dp)
                                    ) {
                                        LocalFiles(model)
                                    }
                                welcome -> Welcome(model)
                                model.step == Step.SampleResult ->
                                    SampleResult(model, save, editSample) { editSample = it }
                                model.step == Step.Choose -> WorkspaceView(model, state)
                                model.step == Step.Review -> Review(model, save)
                                model.step == Step.Finish -> Finish(model, save)
                                else -> UploadView(model, stage, save)
                            }
                        }
                    }
                }
                var age by remember { mutableStateOf("") }
                model.age?.let { age = it }
                AnimatedVisibility(
                    model.age != null && home && !WindowInsets.isImeVisible,
                    Modifier.align(Alignment.BottomCenter),
                    enter =
                        slideInVertically(tween(D.toastInMillis, easing = D.toastIn)) { it } +
                            fadeIn(),
                    exit =
                        slideOutVertically(tween(D.toastOutMillis, easing = D.toastOut)) { it } +
                            fadeOut(),
                ) {
                    NoticeCard(age) { model.age = null }
                }
            }
        }
        if (menu)
            ModalBottomSheet(
                onDismissRequest = { menu = false },
                containerColor = D.paper,
                sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            ) {
                Column(Modifier.verticalScroll(rememberScrollState()).padding(horizontal = 20.dp)) {
                    Heading(model.workspace?.let { "Hi, ${it.firstname}" } ?: "Stitch", 24)
                    Space(12)
                    MenuEntry(Icons.Rounded.FolderOpen, "Merge GPX files on this device") {
                        menu = false
                        model.openFiles(true)
                    }
                    MenuEntry(Icons.Rounded.PlayCircleOutline, "Watch the walkthrough") {
                        model.event("video_click", "home")
                        context.browse("$origin/videos/merge-strava-activities")
                    }
                    MenuEntry(
                        Icons.AutoMirrored.Rounded.HelpOutline,
                        "Guides and frequently asked questions",
                    ) {
                        model.event("guide_click", "footer")
                        context.browse("$origin/guides/merge-strava-activities")
                    }
                    MenuEntry(Icons.Rounded.AutoAwesome, "AI assistants") {
                        context.browse("$origin/agents")
                    }
                    Rule()
                    Row(
                        Modifier.fillMaxWidth().padding(vertical = 14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Column(Modifier.weight(1f)) {
                            Heading("Anonymous analytics", 16)
                            Copy(
                                "No athlete identifiers, routes or activity names are sent to analytics.",
                                13,
                            )
                        }
                        Switch(
                            model.analytics,
                            model::analytics,
                            Modifier.semantics { contentDescription = "Anonymous analytics" },
                        )
                    }
                    MenuEntry(Icons.Rounded.PrivacyTip, "Privacy and support") {
                        context.browse("$origin/privacy")
                    }
                    MenuEntry(Icons.Rounded.Description, "Terms of service") {
                        context.browse("$origin/terms")
                    }
                    MenuEntry(Icons.Rounded.TextFields, "DM Sans font licence") {
                        menu = false
                        licence = true
                    }
                    if (!demo) {
                        Rule()
                        Link("Sign out") {
                            menu = false
                            model.logout(false)
                        }
                        Link("Disconnect Strava and remove my data", color = D.danger) {
                            menu = false
                            disconnect = true
                        }
                    }
                    Space(12)
                    Image(
                        painterResource(R.drawable.strava_powered_by),
                        "Powered by Strava",
                        Modifier.width(132.dp).clickable {
                            context.browse("https://www.strava.com")
                        },
                    )
                    Space(24)
                }
            }
        if (licence)
            AlertDialog(
                onDismissRequest = { licence = false },
                title = { Heading("DM Sans font licence") },
                text = {
                    Copy(
                        remember(resources) {
                            resources.openRawResource(R.raw.license_dm_sans).bufferedReader().use {
                                it.readText()
                            }
                        },
                        modifier = Modifier.verticalScroll(rememberScrollState()),
                    )
                },
                confirmButton = { Link("Close") { licence = false } },
            )
        if (disconnect)
            AlertDialog(
                onDismissRequest = { disconnect = false },
                title = { Heading("Disconnect Strava?") },
                text = {
                    Copy(
                        "This removes your Stitch connection and all private previews. Your Strava activities stay in place."
                    )
                },
                confirmButton = {
                    Link("Disconnect and remove", color = D.danger) {
                        disconnect = false
                        model.logout(true)
                    }
                },
                dismissButton = { Link("Cancel") { disconnect = false } },
            )
        if (model.status.preparation != null && model.preview != null) Originals(model, save)
    }
}

@Composable
private fun MenuEntry(icon: ImageVector, title: String, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth()
            .heightIn(min = 52.dp)
            .clickable(role = Role.Button, onClick = onClick)
            .padding(vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icon, null, tint = D.green)
        Copy(title, 16, D.ink, 500)
    }
}
