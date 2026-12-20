package com.barksoft.stitch

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.geometry.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.barksoft.stitch.StitchDesign as D
import kotlin.math.*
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

private data class Track(val color: Color, val points: List<Point>)

private fun tracks(activities: List<Recording>): List<Track> {
    val anchor =
        activities.firstOrNull { it.coordinates.size > 1 }?.coordinates?.first()?.get(1)
            ?: return emptyList()
    return activities.mapIndexedNotNull { i, part ->
        if (part.coordinates.size < 2) null
        else
            Track(
                D.routes[i],
                part.coordinates.map { (lat, lon) ->
                    Point.fromLngLat(
                        lon + round((anchor - lon) / 360) * 360,
                        lat.coerceIn(-85.0, 85.0),
                    )
                },
            )
    }
}

private fun Style.addTrack(index: Int, track: Track) {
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

// The native vector renderer requests the same first-party PMTiles archive as the website.
// No routes or identifiers enter its style JSON or the network.
@Composable
private fun StreetMap(
    paths: List<Track>,
    ready: (MapLibreMap, () -> Unit) -> Unit,
    failed: () -> Unit,
) {
    val context = LocalContext.current
    val resources = androidx.compose.ui.platform.LocalResources.current
    val lifecycle = LocalLifecycleOwner.current.lifecycle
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
            val padding = (55 * resources.displayMetrics.density).roundToInt()
            map.setStyle(Style.Builder().fromJson(style)) { loaded ->
                if (!alive) return@setStyle
                paths.forEachIndexed(loaded::addTrack)
                val reset: () -> Unit = {
                    if (alive && view.width > 0 && view.height > 0) {
                        map.setMaxZoomPreference(15.0)
                        map.moveCamera(CameraUpdateFactory.newLatLngBounds(bounds, padding))
                        map.setMaxZoomPreference(18.0)
                    }
                }
                view.post {
                    if (alive) {
                        reset()
                        ready(map, reset)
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
private fun GridMap(paths: List<Track>, zoom: Float) {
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
fun RouteMap(activities: List<Recording>, review: Boolean = false) {
    val paths = remember(activities) { tracks(activities) }
    val context = LocalContext.current
    val shape = RoundedCornerShape(D.panelRadius)
    val chip =
        Modifier.background(D.white.copy(alpha = .93f), RoundedCornerShape(4.dp))
            .padding(horizontal = 8.dp, vertical = 5.dp)
    key(paths) {
        var map by remember { mutableStateOf<MapLibreMap?>(null) }
        var reset by remember { mutableStateOf<() -> Unit>({}) }
        var failed by remember { mutableStateOf(false) }
        var scale by remember { mutableFloatStateOf(1f) }
        Box(
            Modifier.fillMaxWidth()
                .height(if (review) D.reviewMapHeight else D.mapHeight)
                .clip(shape)
                .background(D.map)
                .border(1.dp, D.mapBorder, shape)
                .semantics { contentDescription = "Selected routes. Gaps are not connected." }
        ) {
            if (paths.isEmpty() || failed || map == null) GridMap(paths, scale)
            if (paths.isNotEmpty() && !failed)
                StreetMap(
                    paths,
                    { value, action ->
                        map = value
                        reset = action
                    },
                ) {
                    failed = true
                    map = null
                }
            Row(
                Modifier.padding(start = 15.dp, top = 18.dp).then(chip),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(Modifier.size(5.dp).background(D.dot, CircleShape))
                Spacer(Modifier.width(7.dp))
                Copy("Route preview", 9, D.ink, 500, 12f, .3f)
            }
            Column(
                Modifier.align(Alignment.TopEnd).padding(end = 22.dp, top = 17.dp).then(chip),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Copy("N", 9, D.ink)
                Copy("↑", 21, D.ink, 500, 24f)
            }
            if (paths.isEmpty()) {
                Column(
                    Modifier.align(Alignment.Center).padding(horizontal = 36.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Copy("↗", 28, D.green)
                    Heading(
                        if (activities.isEmpty()) "Every part takes shape here."
                        else "No GPS route to preview.",
                        16,
                    )
                    Space(8)
                    Copy(
                        if (activities.isEmpty()) "Select activities to see their routes together."
                        else
                            "Indoor activities can still be stitched when Strava has recorded timestamps.",
                        12,
                        align = TextAlign.Center,
                    )
                }
            } else {
                if (failed || paths.size < activities.size)
                    Copy(
                        if (failed) "Street map unavailable. Your routes are still shown."
                        else "Some selected activities have no route to preview.",
                        10,
                        D.body,
                        modifier =
                            Modifier.align(Alignment.BottomStart)
                                .padding(start = 14.dp, bottom = 90.dp, end = 14.dp)
                                .then(chip),
                    )
                Row(
                    Modifier.align(Alignment.BottomEnd)
                        .padding(end = 16.dp, bottom = 38.dp)
                        .clip(RoundedCornerShape(5.dp))
                        .background(D.line),
                    horizontalArrangement = Arrangement.spacedBy(1.dp),
                ) {
                    listOf("+" to "Zoom in", "−" to "Zoom out", "↺" to "Reset map")
                        .forEachIndexed { i, (sign, label) ->
                            Box(
                                Modifier.size(44.dp)
                                    .background(D.paper)
                                    .semantics { contentDescription = label }
                                    .clickable(role = Role.Button) {
                                        when (i) {
                                            0 -> {
                                                map?.easeCamera(CameraUpdateFactory.zoomIn(), 180)
                                                scale = (scale * 1.33f).coerceAtMost(10f)
                                            }
                                            1 -> {
                                                map?.easeCamera(CameraUpdateFactory.zoomOut(), 180)
                                                scale = (scale / 1.33f).coerceAtLeast(.3f)
                                            }
                                            else -> {
                                                reset()
                                                scale = 1f
                                            }
                                        }
                                    },
                                contentAlignment = Alignment.Center,
                            ) {
                                Copy(sign, 21, D.label, 500)
                            }
                        }
                }
                if (!failed)
                    Row(
                        Modifier.align(Alignment.BottomEnd)
                            .background(D.white.copy(alpha = .93f))
                            .padding(5.dp)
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
