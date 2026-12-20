@file:OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)

package com.barksoft.stitch

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*
import com.barksoft.stitch.StitchDesign as D
import kotlin.math.*
import kotlinx.coroutines.launch

val sampleGreen = Color(0xffe4eee4)
val sampleAmber = Color(0xfffff0e4)
val surface = Color(0xfff3f7f1)

@Composable
fun Welcome(model: StitchModel) {
    val large = LocalDensity.current.fontScale > 1.18f
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 22.dp)
    ) {
        Space(4)
        Box(
            Modifier.fillMaxWidth()
                .aspectRatio(1.41f)
                .clip(RoundedCornerShape(34.dp, 12.dp, 34.dp, 12.dp))
                .background(sampleGreen)
        ) {
            Contours()
            RouteSketch(
                model.example.activities,
                Modifier.fillMaxSize().padding(vertical = 12.dp),
                hero = true,
            )
            if (!large) {
                model.example.activities.forEachIndexed { i, part ->
                    Surface(
                        Modifier.align(if (i == 0) Alignment.TopStart else Alignment.BottomEnd)
                            .padding(horizontal = 13.dp, vertical = 54.dp),
                        shape = RoundedCornerShape(12.dp),
                        color = D.paper.copy(alpha = .95f),
                        shadowElevation = 2.dp,
                    ) {
                        Row(
                            Modifier.padding(7.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            PartNumber(i)
                            Copy("${km(part.distance)} km", 13, D.ink, 650, 17f)
                        }
                    }
                }
            }
        }
        Space(if (large || compactHeight()) 20 else 44)
        Copy(
            "Two recordings.\nOne activity.",
            if (large || compactHeight()) 31 else 37,
            D.ink,
            650,
            if (large || compactHeight()) 36f else 41f,
            -1.25f,
            modifier = Modifier.semantics { heading() },
        )
        Space(15)
        Copy(
            "Pick your activities, check the route and send one merged activity to Strava.",
            16,
            D.reason,
            400,
            23f,
        )
        Space(14)
    }
}

// Draw the contour lines locally. This welcome illustration needs no map requests.
@Composable
private fun Contours() {
    Canvas(Modifier.fillMaxSize()) {
        val ink = D.accent.copy(alpha = .24f)
        val w = size.width
        val h = size.height
        listOf(Offset(-.07f, -.14f), Offset(1.12f, .15f), Offset(.05f, 1.08f), Offset(.93f, 1.12f))
            .forEachIndexed { index, centre ->
                repeat(12) { n ->
                    val f = .12f + n * .032f
                    val path = Path()
                    for (i in 0..190) {
                        val t = i * PI / 95
                        val r =
                            (1 + .11 * sin(5 * t + index + .08 * n) + .085 * cos(3 * t - index))
                                .toFloat() * f
                        val x = w * (centre.x + (cos(t) * r * .89).toFloat())
                        val y = h * (centre.y + (sin(t) * r * 1.19).toFloat())
                        if (i == 0) path.moveTo(x, y) else path.lineTo(x, y)
                    }
                    if (n < 4) drawPath(path, D.accent.copy(alpha = .028f))
                    drawPath(path, ink, style = Stroke(.75.dp.toPx()))
                }
            }
    }
}

@Composable
fun WelcomeDock(model: StitchModel) {
    Dock(paper = true) {
        Connect(model, "home")
        Space(6)
        TextButton({ model.navigate(Step.Choose) }, enabled = !model.busy) {
            Copy("Try with sample rides", 16, D.green, 650, 21f)
        }
        Copy("No account needed", 13, D.reason, 480, 18f)
        Space(6)
    }
}

@Composable
fun SamplePicker(model: StitchModel, exit: () -> Unit) {
    val activities = model.example.activities
    val smallHeight =
        LocalWindowInfo.current.containerSize.height / LocalDensity.current.density < 510f
    val state =
        rememberStandardBottomSheetState(
            initialValue = if (smallHeight) SheetValue.PartiallyExpanded else SheetValue.Expanded
        )
    val scaffold = rememberBottomSheetScaffoldState(state)
    val scope = rememberCoroutineScope()
    val expanded = state.currentValue == SheetValue.Expanded
    val haptic = LocalHapticFeedback.current
    val density = LocalDensity.current
    val insets = WindowInsets.safeDrawing.asPaddingValues()
    val header = maxOf(62.dp, with(density) { 28.sp.toDp() } + 32.dp)
    val peek = header + insets.calculateBottomPadding()
    val toggle: () -> Unit = {
        scope.launch { if (expanded) state.partialExpand() else state.expand() }
    }
    BoxWithConstraints(Modifier.fillMaxSize()) {
        val minMap = if (smallHeight) 66.dp else 212.dp
        val sheetLimit = maxHeight - minMap - insets.calculateTopPadding()
        val fullHeight = constraints.maxHeight
        var covered by remember(fullHeight) { mutableIntStateOf(0) }
        BottomSheetScaffold(
            scaffoldState = scaffold,
            sheetPeekHeight = peek,
            sheetContainerColor = D.paper,
            sheetShadowElevation = 4.dp,
            sheetDragHandle = null,
            sheetShape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
            sheetContent = {
                Column(
                    Modifier.fillMaxWidth()
                        .heightIn(max = sheetLimit.coerceAtLeast(peek))
                        .onGloballyPositioned { coords ->
                            covered =
                                (fullHeight - coords.positionInRoot().y.roundToInt()).coerceAtLeast(
                                    0
                                )
                        }
                ) {
                    Column(
                        Modifier.fillMaxWidth()
                            .height(header)
                            .clickable(
                                role = Role.Button,
                                onClickLabel = if (expanded) "Collapse rides" else "Show rides",
                                onClick = toggle,
                            )
                            .windowInsetsPadding(
                                WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal)
                            )
                            .padding(horizontal = 20.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Space(9)
                        Box(
                            Modifier.width(36.dp)
                                .height(4.dp)
                                .background(D.accent.copy(alpha = .52f), RoundedCornerShape(4.dp))
                        )
                        Row(
                            Modifier.weight(1f).fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Copy(
                                "Select both rides",
                                22,
                                D.ink,
                                650,
                                28f,
                                -.6f,
                                modifier = Modifier.weight(1f).semantics { heading() },
                                lines = 1,
                            )
                            Icon(
                                if (expanded) Icons.Rounded.ExpandMore
                                else Icons.Rounded.ExpandLess,
                                if (expanded) "Collapse rides" else "Show rides",
                                tint = D.green,
                            )
                        }
                    }
                    val scroll = rememberScrollState()
                    Column(
                        Modifier.weight(1f, fill = false)
                            .graphicsLayer {
                                alpha = if (covered <= peek.roundToPx() + 1) 0f else 1f
                            }
                            .then(if (!expanded) Modifier.clearAndSetSemantics {} else Modifier)
                            .then(if (smallHeight) Modifier.verticalScroll(scroll) else Modifier)
                    ) {
                        Column(
                            Modifier.then(
                                    if (!smallHeight)
                                        Modifier.weight(1f, fill = false).verticalScroll(scroll)
                                    else Modifier
                                )
                                .windowInsetsPadding(
                                    WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal)
                                )
                                .padding(horizontal = 20.dp)
                        ) {
                            Copy("Tap a route or a ride below.", 14, D.reason, 480, 20f)
                            Space(10)
                            activities.reversed().forEach { item ->
                                ActivityRow(item, model)
                                Space(8)
                            }
                            Space(4)
                        }
                        SelectionDock(model)
                    }
                }
            },
        ) {
            if (covered > 0)
                RouteMap(activities, model.selection, with(density) { covered.toDp() }) { item ->
                    if (!model.busy) {
                        haptic.performHapticFeedback(
                            if (item in model.selection) HapticFeedbackType.ToggleOff
                            else HapticFeedbackType.ToggleOn
                        )
                        model.toggle(item)
                    }
                }
            Box(
                Modifier.fillMaxWidth()
                    .height(insets.calculateTopPadding() + 10.dp)
                    .background(
                        Brush.verticalGradient(
                            listOf(D.paper.copy(alpha = .88f), Color.Transparent)
                        )
                    )
            )
            Surface(
                onClick = exit,
                modifier =
                    Modifier.windowInsetsPadding(
                            WindowInsets.safeDrawing.only(
                                WindowInsetsSides.Top + WindowInsetsSides.Horizontal
                            )
                        )
                        .padding(horizontal = 16.dp, vertical = if (smallHeight) 5.dp else 12.dp),
                color = D.paper,
                shape = RoundedCornerShape(24.dp),
                shadowElevation = 2.dp,
            ) {
                Row(
                    Modifier.heightIn(min = 48.dp).padding(start = 13.dp, end = 17.dp),
                    horizontalArrangement = Arrangement.spacedBy(7.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(Icons.AutoMirrored.Rounded.ArrowBack, null, Modifier.size(21.dp), D.green)
                    Copy("Exit sample", 15, D.green, 650, 20f)
                }
            }
        }
    }
}

@Composable
fun ColumnScope.RouteIllustration(
    items: List<Recording>,
    done: Boolean = false,
) {
    val compact = compactHeight()
    Box(Modifier.size(if (compact) 114.dp else 180.dp).align(Alignment.CenterHorizontally)) {
        Box(
            Modifier.fillMaxSize()
                .background(sampleGreen, RoundedCornerShape(if (compact) 30.dp else 50.dp))
                .padding(if (compact) 10.dp else 15.dp),
            contentAlignment = Alignment.Center,
        ) {
            if (items.any { it.route.size > 1 }) RouteSketch(items, Modifier.fillMaxSize())
            else Icon(sportIcon(items.first().sport), null, Modifier.size(64.dp), D.green)
        }
        if (done)
            Box(
                Modifier.size(if (compact) 36.dp else 47.dp)
                    .align(Alignment.BottomEnd)
                    .background(D.green, RoundedCornerShape(14.dp))
                    .border(3.dp, D.white, RoundedCornerShape(14.dp)),
                contentAlignment = Alignment.Center,
            ) {
                Icon(Icons.Rounded.Check, null, Modifier.size(25.dp), D.white)
            }
    }
}

@Composable
fun SummaryCard(preview: Preview, title: String) {
    Panel(color = surface, inset = if (compactHeight()) 13 else 18) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Copy(title, 18, D.ink, 650, 23f, -.3f, modifier = Modifier.weight(1f))
            Icon(sportIcon(preview.activities.first().sport), null, tint = D.ink)
        }
        Space(4)
        Copy("${preview.activities.first().dateLabel} · ${preview.activities.first().label}", 13)
        Space(if (compactHeight()) 8 else 15)
        Totals(preview.distance, preview.moving, preview.elevation)
    }
}

@Composable
fun SampleResult(
    model: StitchModel,
    save: (Save) -> Unit,
    edit: Boolean,
    editDetails: (Boolean) -> Unit,
) {
    val compact = compactHeight()
    val haptic = LocalHapticFeedback.current
    LaunchedEffect(Unit) { haptic.performHapticFeedback(HapticFeedbackType.Confirm) }
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 22.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Space(if (compact) 4 else 14)
        RouteIllustration(model.example.activities, done = true)
        Space(if (compact) 12 else 24)
        Copy(
            "Sample rides merged",
            if (compact) 24 else 29,
            D.ink,
            650,
            35f,
            -.8f,
            modifier =
                Modifier.semantics {
                    heading()
                    liveRegion = LiveRegionMode.Polite
                },
            align = TextAlign.Center,
        )
        Space(8)
        Copy("Nothing was uploaded to Strava.", 16, align = TextAlign.Center)
        Space(if (compact) 10 else 20)
        Surface(
            onClick = { editDetails(true) },
            shape = RoundedCornerShape(22.dp),
            modifier =
                Modifier.semantics { contentDescription = "Edit sample details and download GPX" },
        ) {
            SummaryCard(model.example, model.title.ifBlank { "Sunday in the Peaks" })
        }
    }
    if (edit)
        AlertDialog(
            onDismissRequest = { editDetails(false) },
            title = { Heading("Sample details", 22) },
            text = {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    Space(6)
                    Editor(model)
                    Link("Reset sample details") { model.resetTitle() }
                    Space(8)
                    Copy(
                        "The download uses the original sample data. Your edits stay on this device.",
                        13,
                    )
                    Space(12)
                    Action(
                        "Save sample GPX",
                        enabled = !model.busy,
                        outline = true,
                        icon = Icons.Rounded.Download,
                    ) {
                        editDetails(false)
                        save(Save.Sample)
                    }
                }
            },
            confirmButton = { Link("Done") { editDetails(false) } },
        )
}

@Composable
fun SampleResultDock(model: StitchModel) {
    Dock(paper = true) {
        Copy("Ready to merge your own?", 20, D.ink, 600, 26f, -.45f, align = TextAlign.Center)
        Space(if (compactHeight()) 8 else 16)
        Connect(model, "example")
        Space(4)
        TextButton({ model.navigate(Step.Choose) }, enabled = !model.busy) {
            Copy("Try again", 16, D.green, 650, 21f)
        }
    }
}

@Composable
fun RouteSketch(
    items: List<Recording>,
    modifier: Modifier,
    tint: Color? = null,
    hero: Boolean = false,
) {
    val tracks =
        remember(items) {
            val first = items.firstNotNullOfOrNull { it.route.firstOrNull() }
            val cosLat = cos((first?.firstOrNull() ?: 0.0) * PI / 180)
            items.map { item -> item.route.map { (lat, lon) -> lon * cosLat to lat } }
        }
    Canvas(modifier) {
        val all = tracks.flatten()
        if (all.size < 2) return@Canvas
        val left = all.minOf { it.first }
        val right = all.maxOf { it.first }
        val bottom = all.minOf { it.second }
        val top = all.maxOf { it.second }
        val ratio =
            .88 * min(size.width / max(right - left, 1e-9), size.height / max(top - bottom, 1e-9))
        fun point(raw: Pair<Double, Double>) =
            Offset(
                center.x + ((raw.first - (left + right) / 2) * ratio).toFloat(),
                center.y - ((raw.second - (bottom + top) / 2) * ratio).toFloat(),
            )
        val width = if (hero) 6.5.dp.toPx() else if (tint != null) 2.15.dp.toPx() else 4.4.dp.toPx()
        tracks.forEachIndexed { i, points ->
            if (points.size < 2) return@forEachIndexed
            val path =
                Path().apply {
                    points.forEachIndexed { n, p ->
                        val at = point(p)
                        if (n == 0) moveTo(at.x, at.y) else lineTo(at.x, at.y)
                    }
                }
            drawPath(
                path,
                tint ?: D.routes[i],
                style = Stroke(width, cap = StrokeCap.Round, join = StrokeJoin.Round),
            )
        }
        if (tint == null && tracks.size == 2 && tracks.all { it.isNotEmpty() }) {
            val end = point(tracks[1].first())
            val start = point(tracks[0].first())
            drawCircle(D.green, width * 1.43f, start)
            drawCircle(D.white, width * .76f, start)
            drawCircle(D.white, width * 1.2f, end)
            drawCircle(D.routes[1], width * .87f, end)
        }
    }
}
