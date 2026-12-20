@file:OptIn(
    androidx.compose.foundation.layout.ExperimentalLayoutApi::class,
    androidx.compose.material3.ExperimentalMaterial3Api::class,
)

package com.barksoft.stitch

import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.automirrored.rounded.DirectionsBike
import androidx.compose.material.icons.automirrored.rounded.DirectionsRun
import androidx.compose.material.icons.automirrored.rounded.DirectionsWalk
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*
import com.barksoft.stitch.StitchDesign as D
import kotlin.math.*
import kotlinx.coroutines.delay

fun sportIcon(sport: String): ImageVector =
    when {
        sport == "VirtualRide" -> Icons.Rounded.PedalBike
        sport.endsWith("Ride") || sport == "Handcycle" -> Icons.AutoMirrored.Rounded.DirectionsBike
        sport.endsWith("Run") -> Icons.AutoMirrored.Rounded.DirectionsRun
        sport == "Walk" -> Icons.AutoMirrored.Rounded.DirectionsWalk
        sport == "Swim" -> Icons.Rounded.Pool
        sport == "Hike" -> Icons.Rounded.Hiking
        sport == "WeightTraining" -> Icons.Rounded.FitnessCenter
        sport.endsWith("Ski") -> Icons.Rounded.DownhillSkiing
        sport == "Rowing" || sport == "VirtualRow" -> Icons.Rounded.Rowing
        else -> Icons.Rounded.MonitorHeart
    }

@Composable
fun Totals(distance: Double, moving: Double, elevation: Double? = null) {
    val large = LocalDensity.current.fontScale > 1.25f
    FlowRow(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        val values =
            listOfNotNull(
                km(distance) + " km" to "Distance",
                duration(moving) to "Moving time",
                elevation?.let { "${it.roundToInt()} m" to "Climbing" },
            )
        values.forEach { (value, label) ->
            Column(Modifier.semantics(mergeDescendants = true) {}) {
                Copy(value, if (large) 17 else 21, D.ink, 650, 26f, -.6f)
                Copy(label, 12, D.reason, 480, 17f)
            }
        }
    }
}

@Composable
fun SelectionDock(model: StitchModel) {
    val selected = model.selection
    val keyboard = WindowInsets.isImeVisible
    Dock {
        if (!keyboard) {
            FlowRow(
                Modifier.fillMaxWidth().padding(bottom = 11.dp).semantics {
                    liveRegion = LiveRegionMode.Polite
                },
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Copy("${selected.size} selected", 15, D.green, 650, 20f)
                if (selected.isNotEmpty())
                    Copy(
                        "${km(selected.sumOf { it.distance })} km  ·  ${shortTime(selected.sumOf { it.moving })}",
                        15,
                        D.green,
                        650,
                        20f,
                    )
            }
        }
        val enough = selected.size in 2..8
        Action(
            if (model.busy) "Preparing…" else "Review stitch",
            enabled = enough,
            loading = model.busy,
            icon = Icons.AutoMirrored.Rounded.ArrowForward,
        ) {
            model.showPreview()
        }
    }
}

@Composable
fun WorkspaceView(model: StitchModel, state: LazyListState) {
    val workspace = model.workspace
    val items = workspace?.activities.orEmpty()
    val groups = remember(model.search, items) { activityGroups(items, model.search) }
    var history by remember { mutableStateOf(false) }
    val focus = LocalFocusManager.current
    val keyboard = WindowInsets.isImeVisible
    val constrained = LocalDensity.current.fontScale > 1.4f
    LaunchedEffect(model.search, workspace?.page) {
        if (model.search.isNotEmpty() || state.firstVisibleItemIndex > items.size)
            state.scrollToItem(0)
        if (model.search.isNotBlank() && groups.isEmpty()) {
            delay(500)
            model.once("selection_empty_search")
        }
    }
    if (workspace == null) {
        Column(Modifier.padding(20.dp)) {
            if (model.busy) Loading("Reading your activities…")
            else Action("Load activities") { model.changePage(1) }
        }
        return
    }
    Column(Modifier.fillMaxSize()) {
        if (!keyboard)
            Row(
                Modifier.fillMaxWidth().padding(start = 20.dp, end = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(Modifier.weight(1f)) { Heading("Your activities", if (constrained) 21 else 28) }
                if (model.selection.isNotEmpty())
                    TextButton(onClick = model::deselect, enabled = !model.busy) {
                        Copy("Clear", 14, D.green, 650)
                    }
                else Spacer(Modifier.height(48.dp))
            }
        if (!keyboard && !constrained)
            Copy(
                "Choose 2–8 activities of the same sport.",
                14,
                D.reason,
                modifier = Modifier.padding(horizontal = 20.dp),
            )
        Space(12)
        TextField(
            model.search,
            { model.search = it },
            Modifier.fillMaxWidth().padding(horizontal = 16.dp).semantics {
                contentDescription = "Search activities"
            },
            placeholder = {
                Copy("Search by name, date or sport", 15, D.reason, 400, 21f, lines = 1)
            },
            leadingIcon = { Icon(Icons.Rounded.Search, null, tint = D.reason) },
            trailingIcon =
                if (model.search.isEmpty()) null
                else {
                    {
                        IconButton({ model.search = "" }) {
                            Icon(Icons.Rounded.Close, "Clear search")
                        }
                    }
                },
            textStyle = TextStyle(fontFamily = D.font, fontSize = 16.sp),
            singleLine = true,
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
            keyboardActions = KeyboardActions(onSearch = { focus.clearFocus() }),
            shape = CircleShape,
            colors =
                TextFieldDefaults.colors(
                    focusedContainerColor = D.soft,
                    unfocusedContainerColor = D.soft,
                    focusedIndicatorColor = Color.Transparent,
                    unfocusedIndicatorColor = Color.Transparent,
                ),
        )
        Space(4)
        LazyColumn(
            Modifier.fillMaxSize(),
            state = state,
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 18.dp),
        ) {
            if (model.search.isEmpty() && workspace.recent.isNotEmpty())
                item {
                    Space(10)
                    SummaryButton(
                        Icons.Rounded.History,
                        "Recent stitches",
                        recentSummary(workspace.recent),
                    ) {
                        history = true
                    }
                }
            if (groups.isEmpty())
                item {
                    Column(Modifier.padding(20.dp)) {
                        Heading(
                            if (items.isEmpty()) "No activities here yet"
                            else "No matching activities"
                        )
                        Space(4)
                        Copy(
                            if (items.isEmpty()) "Try another page or record an activity in Strava."
                            else "Check the name, date or sport. Your selection is still here."
                        )
                        if (model.search.isNotEmpty()) Link("Clear search") { model.search = "" }
                    }
                }
            for ((date, rows) in groups) {
                item(key = date) {
                    Copy(
                        rows.first().dateLabel +
                            if (
                                date.length == 10 && date.take(4) != java.time.Year.now().toString()
                            )
                                " ${date.take(4)}"
                            else "",
                        14,
                        D.green,
                        650,
                        20f,
                        modifier =
                            Modifier.padding(start = 4.dp, top = 17.dp, bottom = 9.dp).semantics {
                                heading()
                            },
                    )
                }
                items(rows, key = { it.id }) { item ->
                    ActivityRow(item, model)
                    Space(7)
                }
            }
            if (model.selection.size == 2 && model.search.isBlank())
                item {
                    SelectionSummary(model.selection)
                }
            if (workspace.page > 1 || workspace.hasMore)
                item {
                    Row(
                        Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        TextButton(
                            onClick = { model.changePage(workspace.page - 1) },
                            enabled = workspace.page > 1 && !model.busy,
                        ) {
                            Copy("Newer", 14, LocalContentColor.current, 650)
                        }
                        Copy("Page ${workspace.page}")
                        TextButton(
                            onClick = { model.changePage(workspace.page + 1) },
                            enabled = workspace.hasMore && !model.busy,
                        ) {
                            Copy("Older", 14, LocalContentColor.current, 650)
                        }
                    }
                }
        }
    }

    if (history)
        ModalBottomSheet(onDismissRequest = { history = false }, containerColor = D.paper) {
            Column(Modifier.verticalScroll(rememberScrollState()).padding(horizontal = 20.dp)) {
                Heading("Recent stitches", 23)
                Space(14)
                workspace.recent.forEach { job ->
                    SummaryButton(Icons.Rounded.History, job.title, recentLabel(job.state)) {
                        history = false
                        model.showPreview(job.id)
                    }
                    Space(10)
                }
                Space(20)
            }
        }
}

@Composable
private fun SelectionSummary(selected: List<Recording>) {
    val (a, b) = selected
    val gap = gapTime((b.timestamp - a.end) / 1000.0)
    val from = a.route.lastOrNull()
    val to = b.route.firstOrNull()
    Space(10)
    Panel(sampleGreen) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(15.dp),
        ) {
            if (from != null && to != null) RouteSketch(selected, Modifier.size(55.dp))
            Column {
                Copy(
                    "Two ${if(a.sport=="Ride")"rides" else "activities"}, $gap apart",
                    15,
                    D.green,
                    600,
                )
                Copy(
                    if (from != null && to != null) {
                        val gapMetres =
                            Sample(from[0], from[1], 0, null)
                                .metres(Sample(to[0], to[1], 0, null))
                                .roundToInt()
                        "${b.name} starts about $gapMetres m from the end of ${a.name}."
                    } else "The gap remains in elapsed time.",
                    13,
                )
            }
        }
    }
}

@Composable
fun ActivityRow(item: Recording, model: StitchModel) {
    val selected = model.selection
    val sample = !model.signedIn
    val part = selected.indexOfFirst { it.id == item.id }
    val active = part >= 0
    val blocker = item.pickerBlocker(selected, sample)
    val routeIndex =
        if (sample) model.example.activities.indexOfFirst { it.id == item.id } else part
    val tone = if (active) D.labels[routeIndex] else D.green
    val tint = if (blocker != null) D.unavailable else D.ink
    val background by
        animateColorAsState(
            when {
                blocker != null -> D.search
                !active -> D.paper
                routeIndex == 0 -> sampleGreen
                routeIndex == 1 -> sampleAmber
                else -> tone.copy(alpha = .09f).compositeOver(D.white)
            },
            tween(175),
        )
    val haptic = LocalHapticFeedback.current
    val focus = LocalFocusManager.current
    val shape = RoundedCornerShape(18.dp)
    val wideType = LocalDensity.current.fontScale > 1.25f
    Row(
        Modifier.fillMaxWidth()
            .clip(shape)
            .background(background)
            .then(
                if (!active && blocker == null) Modifier.border(1.dp, D.border, shape) else Modifier
            )
            .semantics(mergeDescendants = true) {
                toggleableState = ToggleableState(active)
                if (active && selected.size > 1) stateDescription = "Selected, part ${part+1}"
                if (blocker != null) disabled()
            }
            .clickable(
                enabled = !model.busy,
                role = Role.Checkbox,
                interactionSource = null,
                indication = if (blocker == null) ripple() else null,
            ) {
                if (blocker == null) {
                    haptic.performHapticFeedback(
                        if (active) HapticFeedbackType.ToggleOff else HapticFeedbackType.ToggleOn
                    )
                    focus.clearFocus()
                }
                model.toggle(item)
            }
            .heightIn(min = if (sample && !compactHeight()) 82.dp else 68.dp)
            .padding(horizontal = 15.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(13.dp),
    ) {
        if (!wideType)
            Icon(
                sportIcon(item.sport),
                null,
                Modifier.size(23.dp),
                if (blocker == null) tone else D.unavailable,
            )
        Column(Modifier.weight(1f)) {
            Copy(item.name, 16, tint, if (blocker == null) 600 else 500, 21f, -.2f, lines = 2)
            Space(4)
            Copy(
                when (blocker?.event) {
                    "selection_sport" -> "${item.label} · Different sport"
                    "selection_overlap" -> "${item.clock} · ${blocker.reason}"
                    else ->
                        blocker?.reason ?: "${item.clock} · ${item.label} · ${km(item.distance)} km"
                },
                13,
                D.reason,
                480,
                18f,
            )
        }
        if ((sample || active) && !wideType && item.route.size > 1)
            RouteSketch(listOf(item), Modifier.size(30.dp, 45.dp), D.routes[routeIndex])
        when {
            blocker != null -> Icon(Icons.Rounded.Lock, null, Modifier.size(20.dp), D.unavailable)
            active && selected.size > 1 -> PartNumber(part)
            active ->
                Box(
                    Modifier.size(26.dp).background(tone, RoundedCornerShape(7.dp)),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(Icons.Rounded.Check, null, Modifier.size(18.dp), D.paper)
                }
            else ->
                Box(
                    Modifier.size(23.dp)
                        .border(1.2.dp, D.accent.copy(alpha = .65f), RoundedCornerShape(6.dp))
                )
        }
    }
}
