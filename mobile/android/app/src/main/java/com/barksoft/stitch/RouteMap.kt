package com.barksoft.stitch

import android.animation.ValueAnimator
import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.geometry.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.barksoft.stitch.StitchDesign as D
import kotlin.math.*
import kotlinx.coroutines.delay
import org.maplibre.android.MapLibre
import org.maplibre.android.camera.CameraUpdateFactory
import org.maplibre.android.geometry.LatLng
import org.maplibre.android.geometry.LatLngBounds
import org.maplibre.android.maps.*
import org.maplibre.android.style.layers.CircleLayer
import org.maplibre.android.style.layers.LineLayer
import org.maplibre.android.style.layers.PropertyFactory.*
import org.maplibre.android.style.sources.GeoJsonSource
import org.maplibre.geojson.LineString
import org.maplibre.geojson.Point

private const val STACKED_MIN = 216
private const val STACKED_MAX = 405

private data class Track(val recording: Recording, val color: Color, val points: List<Point>)

private val pending = Color(0xff63776e)

private fun tracks(activities: List<Recording>): List<Track> {
    val anchor =
        activities.firstOrNull { it.route.size > 1 }?.route?.first()?.get(1) ?: return emptyList()
    return activities.mapIndexedNotNull { i, part ->
        if (part.route.size < 2) null
        else
            Track(
                part,
                D.routes[i],
                part.route.map { (lat, lon) ->
                    Point.fromLngLat(
                        lon + round((anchor - lon) / 360) * 360,
                        lat.coerceIn(-85.0, 85.0),
                    )
                },
            )
    }
}

private fun Style.addTrack(index: Int, track: Track, picker: Boolean) {
    val key = "route-$index"
    addSource(GeoJsonSource(key, LineString.fromLngLats(track.points)))
    val colour = track.color.toArgb()
    listOf(8f to D.white.toArgb(), 4f to colour).forEachIndexed { i, (width, tint) ->
        addLayer(
            LineLayer("$key-line-$i", key)
                .withProperties(
                    lineJoin("round"),
                    lineCap("round"),
                    lineColor(tint),
                    lineWidth(width),
                )
        )
    }
    if (picker) {
        addLayer(
            LineLayer("$key-dashes", key)
                .withProperties(
                    lineColor(pending.toArgb()),
                    lineWidth(3.5f),
                    lineCap("round"),
                    lineJoin("round"),
                    lineDasharray(arrayOf(1.4f, 2.4f)),
                )
        )
    }
    listOf(track.points.first(), track.points.last()).forEachIndexed { i, p ->
        val id = "$key-marker-$i"
        addSource(GeoJsonSource(id, p))
        addLayer(
            CircleLayer(id, id)
                .withProperties(
                    circleColor(if (i == 0) colour else D.white.toArgb()),
                    circleStrokeColor(if (i == 0) D.white.toArgb() else colour),
                    circleStrokeWidth(2.5f),
                    circleRadius(if (i == 0) 6f else 4f),
                )
        )
    }
}

// Keep sources, camera and gestures alive when a ride is toggled.
private fun Style.highlight(index: Int, selected: Boolean) {
    val key = "route-$index"
    getLayer("$key-line-1")?.setProperties(visibility(if (selected) "visible" else "none"))
    getLayer("$key-dashes")?.setProperties(visibility(if (selected) "none" else "visible"))
    (0..1).forEach {
        getLayer("$key-marker-$it")?.setProperties(visibility(if (selected) "visible" else "none"))
    }
}

// The native vector renderer requests the same first-party PMTiles archive as the website.
// No routes or identifiers enter its style JSON or the network.
@Composable
private fun StreetMap(
    paths: List<Track>,
    selected: List<Boolean>?,
    covered: Dp,
    onSelect: (Recording) -> Unit,
    ready: (MapLibreMap, () -> Unit) -> Unit,
    failed: () -> Unit,
) {
    val context = LocalContext.current
    val resources = androidx.compose.ui.platform.LocalResources.current
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val picker = selected != null
    val choice by rememberUpdatedState(selected)
    val select by rememberUpdatedState(onSelect)
    val sheet by rememberUpdatedState(covered)
    val safeTop = WindowInsets.safeDrawing.getTop(LocalDensity.current)
    var current by remember { mutableStateOf<Style?>(null) }
    var fit by remember { mutableStateOf<(() -> Unit)?>(null) }
    var explored by remember { mutableStateOf(false) }
    LaunchedEffect(current, selected) {
        selected?.forEachIndexed { i, active -> current?.highlight(i, active) }
    }
    // Refit at rest only until the athlete moves or zooms the map.
    LaunchedEffect(covered) {
        if (picker) {
            delay(100)
            if (!explored) fit?.invoke()
        }
    }
    val view = remember {
        MapLibre.getInstance(context.applicationContext)
        MapView(
            context,
            MapLibreMapOptions.createFromAttributes(context)
                .textureMode(true)
                .logoEnabled(false)
                .compassEnabled(false)
                .attributionEnabled(false)
                .rotateGesturesEnabled(false)
                .tiltGesturesEnabled(false),
        )
    }
    DisposableEffect(view, lifecycle) {
        var alive = true
        view.onCreate(null)
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_START -> view.onStart()
                Lifecycle.Event.ON_RESUME -> view.onResume()
                Lifecycle.Event.ON_PAUSE -> view.onPause()
                Lifecycle.Event.ON_STOP -> view.onStop()
                else -> Unit
            }
        }
        lifecycle.addObserver(observer)
        view.addOnDidFailLoadingMapListener { if (alive) failed() }
        view.getMapAsync { map ->
            if (!alive) return@getMapAsync
            val style =
                resources.openRawResource(R.raw.basemap).bufferedReader().use { it.readText() }
            val coords = paths.flatMap { it.points }
            val bounds =
                LatLngBounds.Builder()
                    .includes(coords.map { LatLng(it.latitude(), it.longitude()) })
                    .build()
            val density = resources.displayMetrics.density
            map.setStyle(Style.Builder().fromJson(style)) { loaded ->
                if (!alive) return@setStyle
                paths.forEachIndexed { i, track -> loaded.addTrack(i, track, picker) }
                if (picker) {
                    current = loaded
                    choice?.forEachIndexed(loaded::highlight)
                    map.addOnCameraMoveStartedListener { reason ->
                        if (reason == MapLibreMap.OnCameraMoveStartedListener.REASON_API_GESTURE)
                            explored = true
                    }
                    map.addOnMapClickListener { location ->
                        if (!alive) return@addOnMapClickListener false
                        val at = map.projection.toScreenLocation(location)
                        // Test the casing, which also spans the gaps in an unselected line.
                        // At a join we prefer no hit over selecting an ambiguous recording.
                        for (dp in listOf(4f, 14f)) {
                            val r = dp * density
                            val area =
                                android.graphics.RectF(at.x - r, at.y - r, at.x + r, at.y + r)
                            val hits =
                                paths.indices.filter { i ->
                                    map.queryRenderedFeatures(area, "route-$i-line-0").isNotEmpty()
                                }
                            if (hits.size == 1) {
                                select(paths[hits.first()].recording)
                                return@addOnMapClickListener true
                            }
                        }
                        false
                    }
                }
                val reset: () -> Unit = {
                    if (alive && view.width > 0 && view.height > 0) {
                        val heightDp = (view.height / density).roundToInt()
                        val stacked = heightDp in STACKED_MIN..STACKED_MAX
                        fun padding(dp: Int) =
                            min((dp * density).roundToInt(), min(view.width, view.height) / 3)
                        val available =
                            (view.height - (sheet.value * density).roundToInt()).coerceAtLeast(1)
                        val margin = min((46 * density).roundToInt(), available / 4)
                        val top = min(safeTop + (70 * density).roundToInt(), available / 2)
                        map.setMaxZoomPreference(15.0)
                        map.moveCamera(
                            CameraUpdateFactory.newLatLngBounds(
                                bounds,
                                padding(if (picker) 28 else 35),
                                if (picker) top
                                else padding(if (heightDp < STACKED_MIN) 16 else 44),
                                padding(if (picker || stacked) 76 else 50),
                                if (picker) view.height - available + margin
                                else padding(if (stacked) 65 else 118),
                            )
                        )
                        map.setMaxZoomPreference(18.0)
                    }
                }
                view.post {
                    if (alive) {
                        reset()
                        fit = reset
                        ready(map) {
                            explored = false
                            reset()
                        }
                    }
                }
            }
        }
        onDispose {
            alive = false
            lifecycle.removeObserver(observer)
            if (lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)) view.onPause()
            if (lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)) view.onStop()
            view.onDestroy()
        }
    }
    AndroidView({ view }, Modifier.fillMaxSize())
}

@Composable
private fun GridMap(paths: List<Track>, zoom: Float, selected: List<Boolean>?) {
    Canvas(Modifier.fillMaxSize()) {
        val gap = 40.dp.toPx()
        for (i in 0..(size.width / gap).toInt()) drawLine(
            D.line,
            Offset(i * gap, 0f),
            Offset(i * gap, size.height),
        )
        for (i in 0..(size.height / gap).toInt()) drawLine(
            D.line,
            Offset(0f, i * gap),
            Offset(size.width, i * gap),
        )
        val projected = paths.map {
            it.points.map { p ->
                p.longitude() * PI / 180 to ln(tan(PI / 4 + p.latitude() * PI / 360))
            }
        }
        val all = projected.flatten()
        if (all.size < 2) return@Canvas
        val left = all.minOf { it.first }
        val right = all.maxOf { it.first }
        val top = all.maxOf { it.second }
        val bottom = all.minOf { it.second }
        val scale =
            zoom *
                min(
                    size.width * .72 / max(right - left, 1e-9),
                    size.height * .64 / max(top - bottom, 1e-9),
                )
        projected.forEachIndexed { i, coords ->
            val points = coords.map { (x, y) ->
                Offset(
                    center.x + ((x - (left + right) / 2) * scale).toFloat(),
                    center.y + (((top + bottom) / 2 - y) * scale).toFloat(),
                )
            }
            val path =
                Path().apply {
                    moveTo(points.first().x, points.first().y)
                    points.drop(1).forEach { lineTo(it.x, it.y) }
                }
            drawPath(
                path,
                D.white,
                style = Stroke(8.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round),
            )
            if (selected?.get(i) == false) {
                drawPath(
                    path,
                    pending,
                    style =
                        Stroke(
                            width = 3.5.dp.toPx(),
                            cap = StrokeCap.Round,
                            pathEffect =
                                PathEffect.dashPathEffect(floatArrayOf(5.dp.toPx(), 8.dp.toPx())),
                        ),
                )
                return@forEachIndexed
            }
            drawPath(
                path,
                paths[i].color,
                style = Stroke(4.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round),
            )
            drawCircle(D.white, 8.dp.toPx(), points.first())
            drawCircle(paths[i].color, 6.dp.toPx(), points.first())
            drawCircle(paths[i].color, 6.dp.toPx(), points.last())
            drawCircle(D.white, 4.dp.toPx(), points.last())
        }
    }
}

@Composable
fun RouteMap(
    activities: List<Recording>,
    selection: List<Recording>? = null,
    covered: Dp = 0.dp,
    onSelect: (Recording) -> Unit = {},
) {
    val picker = selection != null
    val paths = remember(activities) { tracks(activities) }
    val selected = selection?.let { chosen -> paths.map { it.recording in chosen } }
    val context = LocalContext.current
    var map by remember { mutableStateOf<MapLibreMap?>(null) }
    var reset by remember { mutableStateOf<() -> Unit>({}) }
    var failed by remember { mutableStateOf(false) }
    var scale by remember { mutableFloatStateOf(1f) }
    var pan by remember { mutableStateOf(Offset.Zero) }
    BoxWithConstraints(
        Modifier.fillMaxSize().clipToBounds().background(D.map).semantics {
            contentDescription =
                if (picker) "Sample routes. Tap a route or a ride to select it."
                else "Selected routes. Gaps stay unconnected."
        }
    ) {
        val available = (maxHeight - covered).coerceAtLeast(0.dp)
        if (paths.isEmpty()) {
            Column(
                Modifier.align(Alignment.Center).padding(24.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Icon(Icons.Rounded.LocationOff, null, Modifier.size(44.dp), D.accent)
                Space(12)
                Heading("No GPS route to preview")
                Space(6)
                Copy("The recorded times and gaps are still included.", align = TextAlign.Center)
            }
            return@BoxWithConstraints
        }
        if (!failed)
            StreetMap(
                paths,
                selected,
                covered,
                onSelect,
                { value, action ->
                    map = value
                    reset = action
                },
            ) {
                failed = true
                map = null
            }
        BoxWithConstraints(
            Modifier.fillMaxWidth()
                .height(available)
                .windowInsetsPadding(
                    if (picker)
                        WindowInsets.safeDrawing.only(
                            WindowInsetsSides.Horizontal + WindowInsetsSides.Top
                        )
                    else WindowInsets(0)
                )
        ) {
            if (failed || map == null)
                Box(
                    Modifier.fillMaxSize()
                        .background(D.map)
                        .then(
                            if (failed)
                                Modifier.pointerInput(Unit) {
                                    detectTransformGestures { _, offset, zoom, _ ->
                                        pan += offset
                                        scale = (scale * zoom).coerceIn(.5f, 10f)
                                    }
                                }
                            else Modifier
                        )
                ) {
                    Box(
                        Modifier.fillMaxSize().graphicsLayer {
                            translationX = pan.x
                            translationY = pan.y
                        }
                    ) {
                        GridMap(paths, scale, selected)
                    }
                }
            val compact = maxHeight < STACKED_MIN.dp
            val stacked = picker || maxHeight.value.roundToInt() in STACKED_MIN..STACKED_MAX
            if (!compact && !picker) {
                Surface(
                    Modifier.padding(16.dp),
                    shape = RoundedCornerShape(5.dp),
                    color = D.paper,
                ) {
                    Row(
                        Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Box(Modifier.size(5.dp).background(D.dot, CircleShape))
                        Copy("Route preview", 10, D.ink, 600, 13f)
                    }
                }
                if (maxHeight >= 292.dp)
                    Surface(
                        Modifier.align(Alignment.TopEnd).padding(16.dp),
                        shape = RoundedCornerShape(5.dp),
                        color = D.paper,
                    ) {
                        Column(
                            Modifier.padding(horizontal = 9.dp, vertical = 6.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                        ) {
                            Copy("N", 10, D.ink, 600, 12f)
                            Icon(Icons.Rounded.ArrowUpward, "North", Modifier.size(18.dp), D.ink)
                        }
                    }
            }
            if (failed || paths.size < activities.size)
                Copy(
                    if (failed) "Street map unavailable" else "Some activities have no GPS",
                    12,
                    D.reason,
                    modifier =
                        Modifier.align(Alignment.BottomStart)
                            .padding(start = 12.dp, bottom = if (compact) 35.dp else 123.dp)
                            .background(D.paper, CircleShape)
                            .padding(8.dp),
                )
            if (!picker || maxHeight > 126.dp)
                Surface(
                    Modifier.align(Alignment.BottomEnd)
                        .padding(
                            end = 12.dp,
                            bottom = if (picker) 40.dp else if (compact) 48.dp else 61.dp,
                        ),
                    shape = RoundedCornerShape(7.dp),
                    color = D.paper,
                    shadowElevation = 2.dp,
                ) {
                    val actions: @Composable () -> Unit = {
                        listOf(
                                Icons.Rounded.Add to "Zoom in",
                                Icons.Rounded.Remove to "Zoom out",
                                Icons.Rounded.Refresh to "Fit route",
                            )
                            .forEachIndexed { i, (icon, label) ->
                                val resetOnly = picker && maxHeight < 208.dp
                                if (resetOnly && i < 2) return@forEachIndexed
                                if (i > 0 && !resetOnly) {
                                    if (stacked)
                                        HorizontalDivider(Modifier.width(46.dp), color = D.line)
                                    else VerticalDivider(Modifier.height(46.dp), color = D.line)
                                }
                                IconButton({
                                    if (i == 2) {
                                        reset()
                                        scale = 1f
                                        pan = Offset.Zero
                                    } else {
                                        val update =
                                            if (picker)
                                                CameraUpdateFactory.zoomBy(
                                                    if (i == 0) 1.0 else -1.0,
                                                    android.graphics.Point(
                                                        constraints.maxWidth / 2,
                                                        constraints.maxHeight / 2,
                                                    ),
                                                )
                                            else if (i == 0) CameraUpdateFactory.zoomIn()
                                            else CameraUpdateFactory.zoomOut()
                                        if (ValueAnimator.areAnimatorsEnabled())
                                            map?.easeCamera(update, 180)
                                        else map?.moveCamera(update)
                                        scale =
                                            (scale * (if (i == 0) 1.33f else 1f / 1.33f)).coerceIn(
                                                .5f,
                                                10f,
                                            )
                                    }
                                }) {
                                    Icon(icon, label, tint = D.green)
                                }
                            }
                    }
                    if (stacked)
                        Column(horizontalAlignment = Alignment.CenterHorizontally) { actions() }
                    else Row(verticalAlignment = Alignment.CenterVertically) { actions() }
                }
            if (!failed) {
                val compactCredits =
                    LocalDensity.current.fontScale * 224f > maxWidth.value ||
                        (picker && maxHeight < 124.dp)
                if (compactCredits) {
                    var open by remember { mutableStateOf(false) }
                    Surface(
                        onClick = { open = true },
                        modifier =
                            Modifier.align(
                                    if (picker && maxHeight < 124.dp) Alignment.BottomEnd
                                    else Alignment.BottomStart
                                )
                                .padding(horizontal = 10.dp)
                                .padding(bottom = if (picker) 8.dp else 28.dp)
                                .size(48.dp),
                        color = D.paper,
                        shape = CircleShape,
                    ) {
                        Icon(
                            Icons.Rounded.Copyright,
                            "Map attribution",
                            Modifier.padding(12.dp),
                            D.green,
                        )
                    }
                    if (open)
                        AlertDialog(
                            onDismissRequest = { open = false },
                            title = { Heading("Map attribution", 19) },
                            text = {
                                Column(Modifier.verticalScroll(rememberScrollState())) {
                                    Link("© OpenStreetMap contributors") {
                                        context.browse("https://www.openstreetmap.org/copyright")
                                    }
                                    Link("Protomaps") { context.browse("https://protomaps.com") }
                                }
                            },
                            confirmButton = { Link("Close") { open = false } },
                        )
                } else
                    Row(
                        Modifier.align(Alignment.BottomEnd)
                            .padding(
                                end = if (picker) 10.dp else 8.dp,
                                bottom = if (picker) 8.dp else 30.dp,
                            )
                            .background(D.white.copy(alpha = .94f), CircleShape)
                            .padding(horizontal = 8.dp, vertical = 4.dp)
                    ) {
                        Copy(
                            "© OpenStreetMap contributors",
                            10,
                            D.ink,
                            modifier =
                                Modifier.clickable {
                                    context.browse("https://www.openstreetmap.org/copyright")
                                },
                        )
                        Copy(
                            " · Protomaps",
                            10,
                            D.ink,
                            modifier =
                                Modifier.clickable { context.browse("https://protomaps.com") },
                        )
                    }
            }
        }
    }
}
