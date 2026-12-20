package com.barksoft.stitch

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.*
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.text.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.*
import com.barksoft.stitch.StitchDesign as D
import kotlin.math.roundToInt
import kotlinx.coroutines.delay

@Composable
fun Stats(distance: Double, moving: Double, review: Preview? = null) {
    Column(Modifier.fillMaxWidth().padding(horizontal = 3.dp)) {
        Space(23)
        Row(horizontalArrangement = Arrangement.spacedBy(15.dp)) {
            Statistic(km(distance), " km", "Combined distance", review != null)
            Statistic(duration(moving), "", "Moving time", review != null)
        }
        if (review != null) {
            Space(20)
            Row(horizontalArrangement = Arrangement.spacedBy(15.dp)) {
                Statistic(duration(review.elapsed), "", "Elapsed time", true)
                Statistic(review.elevation.roundToInt().toString(), " m", "Climbing", true)
            }
        }
        Space(20)
    }
}

@Composable
private fun RowScope.Statistic(value: String, unit: String, label: String, review: Boolean) {
    Column(Modifier.weight(1f)) {
        Text(
            buildAnnotatedString {
                append(value)
                withStyle(
                    SpanStyle(
                        color = D.stats,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Normal,
                        letterSpacing = 0.sp,
                    )
                ) {
                    append(unit)
                }
            },
            fontSize = if (review) D.reviewStatisticSize else D.statisticSize,
            fontWeight = FontWeight.Medium,
            fontFamily = D.font,
            color = D.ink,
            letterSpacing = (-1).sp,
            lineHeight = 32.sp,
        )
        Space(4)
        Copy(label, 10)
    }
}

@Composable
fun WorkspaceView(model: StitchModel) {
    val workspace = model.workspace
    val items = workspace?.activities ?: model.example.activities
    val selected = model.selection
    var query by remember(workspace) { mutableStateOf("") }
    val filtered =
        remember(query, items) {
            if (query.isBlank()) items
            else
                items.filter {
                    "${it.name} ${it.localDay} ${it.label}"
                        .contains(query.trim(), ignoreCase = true)
                }
        }
    LaunchedEffect(query, filtered.size) {
        if (query.isNotBlank() && filtered.isEmpty()) {
            delay(500)
            model.once("selection_empty_search")
        }
    }
    RouteMap(selected)
    Stats(selected.sumOf { it.distance }, selected.sumOf { it.moving })
    Rule()
    Column(Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 14.dp)) {
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(15.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            selected.forEachIndexed { i, _ ->
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Box(Modifier.size(6.dp).background(D.routes[i], CircleShape))
                    Copy("Part ${i+1}", 9)
                }
            }
        }
        Space(12)
        Copy(
            if (workspace == null) "Illustrative sample · no account needed"
            else "Preview uses Strava’s route summaries.",
            10,
        )
    }
    Space(22)
    Panel(inset = 0) {
        Column(Modifier.padding(horizontal = 22.dp, vertical = 21.dp)) {
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Heading(
                    if (workspace == null) "Try it with a sample ride" else "Your activities",
                    16,
                )
                Box(
                    Modifier.size(22.dp).background(D.badge, RoundedCornerShape(4.dp)),
                    contentAlignment = Alignment.Center,
                ) {
                    Copy("${items.size}", 10)
                }
            }
            Space(9)
            val sport = selected.firstOrNull()
            Copy(
                if (
                    sport != null && items.any { it.unavailable == null && it.sport != sport.sport }
                )
                    "Only ${sport.label} activities can be added. Clear your selection to switch sports."
                else "Choose two to eight activities of the same sport. We’ll put them in order.",
                12,
                line = 20.4f,
            )
            Space(20)
            if (workspace != null)
                Input(query, "Search activities", "Search by name, date, or sport…") { query = it }
            else
                Row(
                    Modifier.fillMaxWidth()
                        .background(D.demoBackground)
                        .border(1.dp, D.demoBorder)
                        .padding(12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Copy("EXAMPLE ACTIVITIES", 10, D.label, 650, tracking = 1.1f)
                    Copy("Peak District, UK", 11)
                }
        }
        key(workspace?.page, query) {
            Column(
                Modifier.padding(horizontal = 8.dp)
                    .heightIn(max = 390.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                filtered.forEach { item ->
                    ActivityRow(item, selected, model)
                }
                if (filtered.isEmpty())
                    Column(Modifier.padding(24.dp)) {
                        Heading(
                            if (items.isEmpty()) "No activities here yet"
                            else "No matching activities",
                            15,
                        )
                        Space(5)
                        Copy(
                            if (items.isEmpty()) "Try another page or record an activity in Strava."
                            else "Try a different name, date, or sport.",
                            12,
                        )
                    }
            }
        }
        Space(13)
        Rule()
        Column(Modifier.padding(horizontal = 20.dp, vertical = 12.dp)) {
            if (workspace != null && (workspace.page > 1 || workspace.hasMore)) {
                Row(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (workspace.page > 1) Link("← Newer") { model.changePage(workspace.page - 1) }
                    else Spacer(Modifier.width(55.dp))
                    Copy("Page ${workspace.page}", 11)
                    if (workspace.hasMore) Link("Older →") { model.changePage(workspace.page + 1) }
                    else Spacer(Modifier.width(55.dp))
                }
            }
            Row(
                Modifier.fillMaxWidth().heightIn(min = 45.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Copy(
                    if (selected.size == 1) "1 activity selected"
                    else "${selected.size} activities selected",
                    11,
                )
                if (selected.isNotEmpty()) Link("Clear selection") { model.deselect() }
            }
            Space(5)
            Action(
                if (model.busy) "Reading your activities…"
                else if (workspace == null) "Review this join     →"
                else "Preview stitched activity     →",
                enabled = selected.size in 2..8,
                loading = model.busy,
            ) {
                model.showPreview()
            }
            Space(8)
        }
    }
}

@Composable
private fun ActivityRow(item: Recording, selected: List<Recording>, model: StitchModel) {
    val part = selected.indexOf(item)
    val active = part >= 0
    val blocker = item.blocker(selected)
    val shape = RoundedCornerShape(D.rowRadius)
    val tint = if (blocker != null) D.unavailable else D.caption
    Row(
        Modifier.fillMaxWidth()
            .background(if (active) D.selected else D.paper, shape)
            .border(1.dp, if (active) D.selectedBorder else Color.Transparent, shape)
            .clickable(enabled = !model.busy, role = Role.Checkbox) { model.toggle(item) }
            .semantics(mergeDescendants = true) {
                toggleableState = ToggleableState(active)
                if (blocker != null) disabled()
            }
            .padding(D.rowPadding),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(Modifier.padding(top = 22.dp)) { Tick(active, blocker != null) }
        Column(Modifier.weight(1f)) {
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Copy("${item.localDay} · ${item.clock}", 10, tint)
                Copy(
                    if (active) "PART ${part+1}" else item.label,
                    9,
                    if (active) D.labels[part] else tint,
                    650,
                    tracking = .6f,
                )
            }
            Space(7)
            Copy(
                item.name,
                15,
                if (blocker != null) tint else D.ink,
                if (blocker != null) 500 else 600,
                19.5f,
                -.2f,
            )
            Space(9)
            if (active) {
                Copy(item.label, 12, D.reason)
                Space(6)
            }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(18.dp)) {
                listOf(
                        km(item.distance) + " km",
                        duration(item.moving),
                        "${item.elevation.roundToInt()} m ↗",
                    )
                    .forEach {
                        Copy(it, 12, if (blocker != null) tint else D.stats)
                    }
            }
            if (blocker != null && blocker.event != "selection_sport") {
                Space(8)
                Copy(blocker.reason, 12, D.reason)
            }
        }
    }
}
