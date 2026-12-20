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
import androidx.compose.animation.core.tween
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.barksoft.stitch.StitchDesign as D
import kotlin.math.roundToInt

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
    var licence by remember { mutableStateOf(false) }
    val resources = androidx.compose.ui.platform.LocalResources.current
    var disconnect by remember { mutableStateOf(false) }
    val scroll = rememberScrollState()
    var stepY by remember { mutableIntStateOf(0) }
    val density = androidx.compose.ui.platform.LocalDensity.current.density
    var initial by remember { mutableStateOf(true) }
    LaunchedEffect(model.page, model.workspace?.page, model.initialized) {
        model.pageView()
        scroll.scrollTo(0)
    }
    LaunchedEffect(model.step) {
        if (!initial && !model.signedIn && scroll.value > stepY)
            scroll.scrollTo((stepY - 24 * density).roundToInt().coerceAtLeast(0))
        if (model.signedIn) scroll.scrollTo(0)
        initial = false
    }
    LaunchedEffect(model.status.polling, model.preview?.id, model.busy, lifecycle) {
        if (model.status.polling && !model.busy)
            lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) { model.poll() }
    }
    LaunchedEffect(Unit) { model.recent() }
    LaunchedEffect(model.status.polling) { if (model.status.polling) scroll.scrollTo(0) }
    BackHandler(model.local || model.step != Step.Choose || model.busy) {
        if (!model.busy) {
            if (model.local) model.openFiles(false)
            else if (model.step == Step.Finish && model.status.canSubmit)
                model.navigate(Step.Review)
            else model.navigate(Step.Choose)
        }
    }
    MaterialTheme(
        colorScheme =
            lightColorScheme(
                primary = D.green,
                surface = D.paper,
                background = D.paper,
                onBackground = D.ink,
                onSurface = D.ink,
            )
    ) {
        Box(Modifier.fillMaxSize().background(D.paper).safeDrawingPadding()) {
            val showRibbon = !model.signedIn && !model.local && model.step == Step.Choose
            Column(Modifier.fillMaxWidth().verticalScroll(scroll)) {
                Header(model)
                Column(
                    Modifier.widthIn(max = 780.dp)
                        .fillMaxWidth()
                        .align(Alignment.CenterHorizontally)
                        .padding(horizontal = D.gutter)
                ) {
                    if (model.local) LocalFiles(model, save)
                    else {
                        if (model.signedIn && model.preview != null) {
                            Space(15)
                            Link("← Choose activities") { model.navigate(Step.Choose) }
                            Space(16)
                            Heading(
                                if (model.status.state == "complete") "Stitch complete."
                                else model.status.title ?: model.preview!!.title,
                                31,
                            )
                            Space(8)
                            Copy(
                                "${model.preview!!.activities.first().label} · ${model.preview!!.activities.size} activities · ${model.preview!!.activities.first().localDay}"
                            )
                            Space(22)
                        } else Intro()
                        Column(
                            Modifier.onGloballyPositioned {
                                stepY =
                                    it.positionInParent().y.roundToInt() +
                                        (D.headerHeight.value * density).roundToInt()
                            }
                        ) {
                            if (!model.signedIn || model.step == Step.Choose) Steps(model)
                            model.error?.let { Banner(it, true) }
                            model.message?.let { Banner(it) }
                            key(model.step) {
                                when (model.step) {
                                    Step.Choose -> {
                                        if (model.signedIn && model.workspace == null) {
                                            if (model.busy) Loading("Reading your activities…")
                                            else Action("Load activities") { model.changePage(1) }
                                        } else WorkspaceView(model)
                                    }
                                    Step.Review -> Review(model, save)
                                    Step.Finish -> Finish(model, save)
                                }
                            }
                        }
                        if (!model.signedIn && model.step != Step.Finish) ConnectSection(model)
                        if (model.step == Step.Choose) {
                            model.workspace
                                ?.recent
                                ?.takeIf { it.isNotEmpty() }
                                ?.let { jobs ->
                                    Space(28)
                                    Heading("Pick up where you left off")
                                    Space(10)
                                    jobs.forEach { job ->
                                        Rule()
                                        Link(
                                            job.title +
                                                "  ·  " +
                                                when (job.state) {
                                                    "complete" -> "Uploaded"
                                                    "ready" -> "Ready to review"
                                                    else -> "Continue"
                                                } +
                                                "  →"
                                        ) {
                                            model.showPreview(job.id)
                                        }
                                    }
                                }
                            Information(model)
                        }
                    }
                    Space(40)
                    Rule()
                    Space(20)
                    Image(
                        painterResource(R.drawable.strava_powered_by),
                        "Powered by Strava",
                        Modifier.width(132.dp).clickable {
                            context.browse("https://www.strava.com")
                        },
                    )
                    Space(16)
                    if (!model.local)
                        Link("Merge GPX files on this device") {
                            if (!model.busy) model.openFiles(true)
                        }
                    Link("How to merge activities") {
                        model.event("guide_click", "footer")
                        context.browse("$origin/guides/merge-strava-activities")
                    }
                    Link("Privacy & your data") { context.browse("$origin/privacy") }
                    Link("Terms of service") { context.browse("$origin/terms") }
                    Link("AI assistants") { context.browse("$origin/agents") }
                    Link("Support") { context.browse("$origin/privacy#support") }
                    Link("DM Sans font licence") { licence = true }
                    Check(
                        model.analytics,
                        "Allow anonymous interaction counts. No routes, activity names or athlete identifiers are sent to analytics.",
                    ) {
                        model.analytics(it)
                    }
                    if (model.signedIn) {
                        Link("Sign out") { model.logout(false) }
                        Link("Disconnect Strava and remove my data", color = D.danger) {
                            disconnect = true
                        }
                    }
                    Space(28)
                }
                if (showRibbon) Box(Modifier.align(Alignment.End)) { Ribbon() }
            }
            var age by remember { mutableStateOf("") }
            model.age?.let { age = it }
            AnimatedVisibility(
                model.age != null &&
                    model.page in setOf("home", "workspace") &&
                    model.step == Step.Choose,
                Modifier.align(Alignment.BottomCenter),
                enter =
                    slideInVertically(tween(D.toastInMillis, easing = D.toastIn)) { it } +
                        fadeIn(tween(D.toastInMillis)),
                exit =
                    slideOutVertically(tween(D.toastOutMillis, easing = D.toastOut)) { it } +
                        fadeOut(tween(D.toastOutMillis)),
            ) {
                NoticeCard(age) { model.age = null }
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
private fun Header(model: StitchModel) {
    Row(
        Modifier.fillMaxWidth()
            .heightIn(min = D.headerHeight - 1.dp)
            .padding(horizontal = D.gutter, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Row(
            Modifier.heightIn(min = 44.dp).clickable(
                enabled = !model.busy,
                role = Role.Button,
                onClickLabel = "Stitch home",
            ) {
                if (model.local) model.openFiles(false)
                if (model.step != Step.Choose) model.navigate(Step.Choose)
            },
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Image(
                painterResource(R.drawable.stitch_mark),
                null,
                Modifier.width(24.dp).height(32.dp),
            )
            Copy("stitch", 27, D.ink, 650, 32f, -1.8f)
        }
        Spacer(Modifier.width(12.dp))
        if (!model.signedIn) Connect(model, "header")
        else
            Row(
                Modifier.weight(1f),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.End),
            ) {
                model.workspace?.let {
                    Box(
                        Modifier.size(32.dp).background(D.note, CircleShape),
                        contentAlignment = Alignment.Center,
                    ) {
                        Copy(it.firstname.take(1), 12, D.green, 650)
                    }
                    Copy(
                        it.firstname,
                        12,
                        D.ink,
                        500,
                        modifier = Modifier.weight(1f, fill = false),
                        lines = 1,
                    )
                }
                Link("Sign out") { model.logout(false) }
            }
    }
    Rule()
}

@Composable
private fun Intro() {
    Space(40)
    Text(
        buildAnnotatedString {
            append("Combine your\n")
            withStyle(SpanStyle(color = D.accent)) { append("Strava activities in seconds") }
        },
        color = D.ink,
        fontSize = D.heroSize,
        fontWeight = FontWeight.Medium,
        fontFamily = D.font,
        letterSpacing = (-1.8).sp,
        lineHeight = 41.34.sp,
        modifier = Modifier.semantics { heading() },
    )
    Space(22)
    Text(
        buildAnnotatedString {
            append(
                "A split run. A paused ride. An accidental finish.\nStitch activities of the same sport into one merged Strava activity. "
            )
            withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append("Free to use, always.") }
            append(" Privacy first, from preview to upload.")
        },
        fontSize = D.introSize,
        color = D.intro,
        lineHeight = 20.4.sp,
        letterSpacing = 0.sp,
        fontFamily = D.font,
    )
    Space(36)
}

@Composable
private fun Steps(model: StitchModel) {
    val demo = !model.signedIn
    Row(
        Modifier.fillMaxWidth().height(IntrinsicSize.Max),
        horizontalArrangement = Arrangement.spacedBy(D.stepGap),
    ) {
        Step.entries.forEach { step ->
            val active = model.step == step
            val tint = if (active) D.green else D.step
            val background = if (active) D.stepBackground else Color.Transparent
            val bubble: @Composable () -> Unit = {
                Box(
                    Modifier.size(if (demo) D.stepSize else 20.dp)
                        .background(background, CircleShape)
                        .border(1.dp, if (active) background else D.stepBorder, CircleShape),
                    contentAlignment = Alignment.Center,
                ) {
                    Copy(
                        (step.ordinal + 1).toString(),
                        if (demo) 11 else 9,
                        tint,
                        if (active) 600 else 500,
                    )
                }
            }
            if (demo)
                Column(
                    Modifier.weight(1f)
                        .fillMaxHeight()
                        .semantics { selected = active }
                        .clickable(role = Role.Tab) { model.navigate(step) }
                ) {
                    Space(8)
                    bubble()
                    Space(8)
                    Copy(step.label, 12, tint, if (active) 600 else 500, 16.8f)
                    Spacer(Modifier.weight(1f))
                    Space(8)
                    Box(
                        Modifier.fillMaxWidth()
                            .height(2.dp)
                            .background(if (active) tint else Color.Transparent)
                    )
                }
            else
                Row(
                    Modifier.weight(1f),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    bubble()
                    Copy(step.label, 9, tint, if (active) 600 else 400)
                }
        }
    }
    if (demo) {
        Space(8)
        Copy("These are sample activities. No account is needed.", 11, D.step, 400, 18.7f)
        Space(24)
    } else Space(18)
}

@Composable
fun Loading(text: String) {
    Row(
        Modifier.padding(vertical = 18.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        CircularProgressIndicator(Modifier.size(18.dp), color = D.green, strokeWidth = 2.dp)
        Copy(text, 14, D.ink, 500)
    }
}

@Composable
private fun ConnectSection(model: StitchModel) {
    Space(28)
    Panel(color = D.soft, border = D.selectedBorder) {
        Heading("Ready for your own activities?", 22)
        Space(10)
        Copy(
            "Connect Strava to stitch your own runs, rides, swims and more. Choose activities of the same sport and preview the join."
        )
        Space(10)
        Copy(
            "Privacy first. Only you see your previews in Stitch, and nothing uploads until you confirm.",
            12,
        )
        Space(18)
        Connect(model, "home")
        Space(8)
        Copy("Free to use, always.", 12, D.green, 600)
    }
}

@Composable
private fun Information(model: StitchModel) {
    val context = LocalContext.current
    Space(40)
    Heading("How to combine\nStrava activities into one", 30)
    Space(12)
    Copy("From separate activities to one continuous story, with you in control of every step.")
    Link("Watch the video (1:02)") {
        model.event("video_click", "home")
        context.browse("$origin/videos/merge-strava-activities")
    }
    listOf(
            "Choose your activities" to
                "Select two to eight recorded activities of the same sport. We arrange them by start time.",
            "Give the join a look" to
                "Review the route, timing and gaps. Original times stay intact and missing movement is never invented.",
            "Take it all with you" to
                "Download GPX or FIT, or upload straight to Strava when you confirm. Stitch never deletes your originals.",
        )
        .forEachIndexed { i, (title, detail) ->
            Space(18)
            Row(horizontalArrangement = Arrangement.spacedBy(18.dp)) {
                Copy("0${i+1}", 14, D.label, 600)
                Column {
                    Heading(title, 16)
                    Space(6)
                    Copy(detail)
                }
            }
        }
    Space(36)
    Rule()
    Space(28)
    Heading("A few things to know.", 23)
    Space(10)
    listOf(
            "Read the guide to merging activities" to "merge-strava-activities",
            "Fix an accidentally stopped run" to "combine-strava-runs",
            "Combine a split ride" to "combine-strava-rides",
            "Resolve a Strava duplicate upload" to "strava-duplicate-upload",
        )
        .forEach { (label, path) ->
            Link("$label  ↗") {
                model.event("guide_click", "home")
                context.browse("$origin/guides/$path")
            }
        }
    listOf(
            "How does Stitch protect my privacy?" to
                "Only you can see your previews. Previews expire after 24 hours and uploads require your explicit confirmation.",
            "Does Stitch support all Strava activity types?" to
                "Choose two to eight timed recordings of the same sport. Manual activities aren’t supported. Run and Trail Run are separate sports.",
            "Can I combine activities inside Strava?" to
                "There’s no built-in merge feature. Stitch lets you preview and combine activities, then upload them to Strava.",
            "Will Stitch delete my original activities?" to
                "No. If you need to delete originals, you do that yourself in Strava.",
            "Can I join activities with a pause between them?" to
                "Yes. Original timestamps are preserved and gaps stay unconnected.",
            "Can an AI assistant help merge my Strava activities?" to
                "An assistant can prepare a preview. Only you can confirm your upload.",
            "Is it free?" to "Free to use, always.",
        )
        .forEach { (title, answer) ->
            var expanded by remember { mutableStateOf(false) }
            Rule()
            Row(
                Modifier.fillMaxWidth().clickable { expanded = !expanded }.padding(vertical = 15.dp)
            ) {
                Copy(title, 14, D.ink, 600, modifier = Modifier.weight(1f))
                Copy(if (expanded) "−" else "+", 16, D.green)
            }
            if (expanded) {
                Copy(answer)
                Space(15)
            }
        }
}
