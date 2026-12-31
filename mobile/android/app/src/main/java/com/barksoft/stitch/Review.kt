@file:OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)

package com.barksoft.stitch

import android.graphics.BitmapFactory
import androidx.activity.compose.BackHandler
import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.barksoft.stitch.StitchDesign as D
import kotlin.math.roundToInt
import kotlinx.coroutines.launch

@Composable
fun Review(model: StitchModel, save: (Save) -> Unit) {
    val preview = model.preview ?: model.example
    val context = LocalContext.current
    val sheet = rememberBottomSheetScaffoldState()
    val scope = rememberCoroutineScope()
    val open = sheet.bottomSheetState.currentValue == SheetValue.Expanded
    val detailsScroll = rememberScrollState()
    val toggle: () -> Unit = {
        scope.launch {
            if (open) {
                sheet.bottomSheetState.partialExpand()
                detailsScroll.scrollTo(0)
            } else sheet.bottomSheetState.expand()
        }
    }
    BackHandler(open, onBack = toggle)
    BoxWithConstraints(Modifier.fillMaxSize()) {
        val peek =
            minOf(maxHeight * .50f, (268 * LocalDensity.current.fontScale.coerceIn(1f, 1.3f)).dp)
        val mapHeight = maxHeight - peek + 24.dp
        BottomSheetScaffold(
            scaffoldState = sheet,
            sheetPeekHeight = peek,
            sheetContainerColor = surface,
            sheetShadowElevation = 1.dp,
            sheetDragHandle = null,
            sheetContent = {
                Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp)) {
                    Row(
                        Modifier.fillMaxWidth()
                            .clickable(
                                role = Role.Button,
                                onClickLabel = if (open) "Collapse details" else "Expand details",
                                onClick = toggle,
                            )
                            .padding(vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(Modifier.weight(1f)) {
                            Box(
                                Modifier.width(36.dp)
                                    .height(4.dp)
                                    .align(Alignment.CenterHorizontally)
                                    .background(D.border, CircleShape)
                            )
                            Space(12)
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Icon(
                                    sportIcon(preview.activities.first().sport),
                                    null,
                                    tint = D.green,
                                )
                                Heading(
                                    if (
                                        preview.activities.size == 2 &&
                                            preview.activities.first().sport == "Ride" &&
                                            preview.activities.all { it.route.size > 1 }
                                    )
                                        "Two rides, one route"
                                    else "${preview.activities.size} activities",
                                    21,
                                )
                            }
                        }
                        Icon(
                            if (open) Icons.Rounded.ExpandMore else Icons.Rounded.ExpandLess,
                            if (open) "Collapse details" else "Expand details",
                            tint = D.green,
                        )
                    }
                    Column(Modifier.verticalScroll(detailsScroll)) {
                        Space(4)
                        Totals(preview.distance, preview.moving, preview.elevation)
                        Space(12)
                        Space(7)
                        preview.activities.forEachIndexed { i, item ->
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(11.dp),
                            ) {
                                PartNumber(i)
                                Copy(item.name, 15, D.ink, 600, 20f, modifier = Modifier.weight(1f))
                                Copy("${km(item.distance)} km", 13)
                            }
                            preview.joins.getOrNull(i)?.let { gap ->
                                Copy(
                                    "${gapTime(gap.seconds)} gap · " +
                                        (gap.metres?.let { "${it.roundToInt()} m" } ?: "No GPS"),
                                    14,
                                    if ((gap.metres ?: 0.0) > 1000) D.danger else D.reason,
                                    500,
                                    modifier =
                                        Modifier.padding(start = 37.dp, top = 7.dp, bottom = 7.dp),
                                )
                            }
                        }
                        Space(if (open) 20 else 74)
                        Rule()
                        Space(16)
                        if (preview.joins.any { (it.metres ?: 0.0) > 1000 })
                            Banner(
                                "The activities restart over a kilometre apart. Check that they belong together.",
                                true,
                            )
                        Copy("Elapsed time  ·  ${duration(preview.elapsed)}", 14, D.reason, 600)
                        Copy(
                            "Original times and gaps are preserved. No connecting points are added.",
                            14,
                        )
                        Space(12)
                        preview.activities.forEachIndexed { i, item ->
                            Copy(
                                "Part ${i+1}  ·  ${item.clock}  ·  ${duration(item.moving)} moving",
                                14,
                                D.labels[i],
                                600,
                            )
                            if (model.signedIn)
                                Link("View on Strava", color = D.green) {
                                    context.browse("https://www.strava.com/activities/${item.id}")
                                }
                        }
                        Space(10)
                        Copy("Strava may recalculate totals after import.", 13)
                        Space(12)
                        var info by remember { mutableStateOf(false) }
                        Link(if (info) "Hide export details" else "What comes along?") {
                            info = !info
                        }
                        if (info) {
                            Copy(
                                "${preview.pointCount} samples and original timestamps. Available GPS, elevation, temperature, heart rate and cadence go into the ${preview.format.uppercase()} file at the precision it supports."
                            )
                            Space(8)
                            Copy(
                                "Photos, kudos, comments, original laps, pool lengths, workout sets, measured power and device metadata don’t transfer. Check the sport when importing manually."
                            )
                            Space(14)
                        }
                        if (model.signedIn) {
                            Download(preview, model, save)
                            Space(12)
                            Backups(model, save)
                        }
                        Space(24)
                    }
                }
            },
        ) {
            Box(Modifier.fillMaxWidth().height(mapHeight)) {
                RouteMap(preview.activities)
            }
        }
    }
}

@Composable
private fun Download(preview: Preview, model: StitchModel, save: (Save) -> Unit) {
    Action("Download ${preview.format.uppercase()}    ↓", outline = true, enabled = !model.busy) {
        save(if (preview.format == "fit") Save.Fit else Save.Gpx)
    }
}

@Composable
fun Editor(model: StitchModel) {
    Input(model.title, "Activity name", enabled = !model.busy) {
        if (it.length <= 100 || it.length < model.title.length) model.title = it
    }
    Space(16)
    Input(model.description, "Description", multiline = true, enabled = !model.busy) {
        model.description = it
    }
    if (compactHeight()) return
    Space(6)
    Copy(
        "Existing descriptions are combined in activity order, one per line. Edit, add to them, or leave this blank.",
        12,
    )
}

@Composable
fun FinishDock(model: StitchModel) {
    Dock {
        when {
            model.preview?.canUpload != true -> Connect(model, "preview")
            else ->
                Action(
                    when {
                        model.busy -> "Please wait…"
                        !model.status.removalConfirmed -> "Continue to upload"
                        model.status.state == "failed" -> "Retry upload"
                        else -> "Upload to Strava"
                    },
                    enabled =
                        model.confirmed && model.gaps && model.title.isNotBlank() &&
                            model.title.length <= 100,
                    loading = model.busy,
                    icon = Icons.Rounded.CloudUpload,
                ) {
                    model.upload(false)
                }
        }
    }
}

@Composable
fun Finish(model: StitchModel, save: (Save) -> Unit) {
    val preview = model.preview ?: return
    var backup by remember { mutableStateOf(false) }
    val rides = preview.activities.all { it.sport == "Ride" }
    val compact = compactHeight()
    Column(
        Modifier.fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp, vertical = if (compact) 6.dp else 20.dp)
    ) {
        model.status.error?.takeIf { it.isNotBlank() }?.let { Banner(it, true) }
        Editor(model)
        if (preview.canUpload) preview.bikes?.let { picker ->
            Space(if (compact) 10 else 16)
            BikeField(model, picker)
        }
        Space(if (compact) 10 else 18)
        SummaryButton(
            Icons.Rounded.Download,
            "Save a backup",
            "${preview.format.uppercase()} file · Optional",
        ) {
            backup = true
        }
        Space(if (compact) 10 else 20)
        Heading("Before you upload", if (compact) 20 else 23)
        Space(if (compact) 8 else 14)
        if (preview.canUpload) {
            OutlinedCard(
                colors = CardDefaults.outlinedCardColors(containerColor = D.white),
                border = BorderStroke(1.dp, D.border),
                shape = RoundedCornerShape(15.dp),
            ) {
                Column(Modifier.padding(horizontal = 14.dp, vertical = 6.dp)) {
                    Check(
                        model.gaps,
                        if (rides) "I’ve reviewed the gaps between rides."
                        else "I’ve reviewed the gaps between activities.",
                        !model.busy,
                    ) {
                        model.gaps = it
                    }
                    Rule()
                    Check(
                        model.confirmed,
                        "Upload this merged ${if(rides)"ride" else "activity"} to Strava.",
                        !model.busy,
                    ) {
                        model.confirmed = it
                    }
                }
            }
            Space(14)
            Copy(
                "Uses your default Strava visibility. Stitch never removes your originals. You confirm removal separately.",
                13,
            )
        } else Banner("Reconnect to Strava and allow uploads to send your activity.")
        Space(24)
    }
    if (backup)
        ModalBottomSheet(onDismissRequest = { backup = false }, containerColor = D.paper) {
            Column(Modifier.verticalScroll(rememberScrollState()).padding(20.dp)) {
                Heading("Save a backup", 24)
                Space(14)
                model.error?.let { Banner(it, true) }
                model.message?.let { Banner(it) }
                Download(preview, model, save)
                Space(14)
                Backups(model, save)
            }
        }
}

@Composable
private fun BikeField(model: StitchModel, picker: BikePicker) {
    var expanded by remember { mutableStateOf(false) }
    val context = LocalContext.current
    when (picker.access) {
        "request" -> {
            SummaryButton(Icons.Rounded.DirectionsBike, "Choose a bike", "Optional") {
                if (!model.busy) expanded = true
            }
            if (expanded) AlertDialog(
                onDismissRequest = { expanded = false },
                title = { Heading("Show your Strava bikes?") },
                text = {
                    Copy("Strava requires full profile access to list your bikes. Skip this to keep the automatic choice.")
                },
                confirmButton = {
                    Link("Continue to Strava") {
                        expanded = false
                        model.chooseBike(context::browse)
                    }
                },
                dismissButton = { Link("Cancel") { expanded = false } },
            )
        }
        "available" -> Box {
            SummaryButton(
                Icons.Rounded.DirectionsBike,
                "Bike",
                picker.options.find { it.value == model.bike }?.label.orEmpty(),
                indicator = Icons.Rounded.ExpandMore,
            ) { if (!model.busy) expanded = true }
            DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
                picker.options.forEach { option ->
                    val selected = option.value == model.bike
                    DropdownMenuItem(
                        text = { Copy(option.label, 16, if (selected) D.green else D.ink) },
                        modifier = Modifier.semantics { this.selected = selected },
                        trailingIcon = { if (selected) Icon(Icons.Rounded.Check, null, tint = D.green) },
                        onClick = {
                            model.bike = option.value
                            expanded = false
                        },
                    )
                }
            }
        }
        else -> Copy("Couldn’t load your bikes. You can still upload with the automatic choice.")
    }
}

@Composable
fun SummaryButton(
    icon: ImageVector,
    title: String,
    detail: String,
    indicator: ImageVector = Icons.Rounded.ChevronRight,
    action: () -> Unit,
) {
    Surface(
        onClick = action,
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.dp, D.border),
        color = D.paper,
    ) {
        Row(
            Modifier.fillMaxWidth().padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Icon(icon, null, tint = D.green)
            Column(Modifier.weight(1f)) {
                Copy(title, 16, D.green, 600, 21f)
                Copy(detail, 13, D.reason, 480, 19f)
            }
            Icon(indicator, null, tint = D.green)
        }
    }
}

@Composable
fun Originals(model: StitchModel, save: (Save) -> Unit) {
    val preview = model.preview ?: return
    val context = LocalContext.current
    var removed by remember(model.status) { mutableStateOf(false) }
    Dialog(
        onDismissRequest = model::dismissPreparation,
        properties = DialogProperties(usePlatformDefaultWidth = false),
    ) {
        Column(
            Modifier.safeDrawingPadding()
                .padding(16.dp)
                .widthIn(max = 520.dp)
                .clip(RoundedCornerShape(D.panelRadius))
                .background(D.paper)
                .verticalScroll(rememberScrollState())
                .padding(20.dp)
        ) {
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(Modifier.weight(1f)) { Heading("Your stitch is ready.", 22) }
                Link("Close") { model.dismissPreparation() }
            }
            Space(12)
            Banner(
                if (model.status.preparation == "removed")
                    "Your originals are no longer on Strava. Confirm below to upload your stitch."
                else
                    "Strava can’t replace an existing activity. Back up your recordings and check them before deleting originals yourself in Strava."
            )
            model.status.error?.takeIf { it.isNotBlank() }?.let { Banner(it, true) }
            model.error?.let { Banner(it, true) }
            model.message?.let { Banner(it) }
            Heading("1. Keep a copy", 16)
            Space(8)
            Copy(
                "Photos don’t transfer. Download any you want to add later. Backups reconstruct recordings and can omit data.",
                12,
            )
            Space(12)
            Backups(model, save)
            Space(22)
            Heading("2. Check your originals in Strava", 16)
            Space(8)
            Copy(
                "Check the stitch isn’t already on Strava. If needed, delete only the originals below. Stitch never deletes activities.",
                12,
            )
            preview.activities.forEachIndexed { i, source ->
                Link("Part ${i+1} · ${source.name} · View on Strava ↗", color = D.green) {
                    context.browse("https://www.strava.com/activities/${source.id}")
                }
            }
            Copy(
                "Strava keeps deleted activities for 30 days. Kudos and comments don’t come back.",
                12,
            )
            Link("How to restore ↗") {
                context.browse(
                    "https://support.strava.com/en-us/articles/15401877-how-do-i-restore-a-deleted-activity"
                )
            }
            Space(12)
            Heading("3. Upload your stitch", 16)
            Space(8)
            Copy("Uses your default Strava visibility. Previews expire after 24 hours.", 12)
            Check(removed, "I’ve deleted these originals in Strava.", !model.busy) { removed = it }
            Space(12)
            Action(
                if (model.busy) "Verifying…" else "Verify and upload to Strava ↗",
                enabled = removed,
                loading = model.busy,
            ) {
                removed = false
                model.upload(true)
            }
            Link("Back to preview") { model.dismissPreparation() }
        }
    }
}

@Composable
private fun PhotoView(photo: Photo, large: Boolean, onClick: () -> Unit) {
    val bitmap =
        remember(photo, large) {
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(photo.bytes, 0, photo.bytes.size, bounds)
            val max = if (large) 1680 else 260
            val options =
                BitmapFactory.Options().apply {
                    inSampleSize = 1
                    while (
                        maxOf(bounds.outWidth, bounds.outHeight) / inSampleSize > max
                    ) inSampleSize *= 2
                }
            BitmapFactory.decodeByteArray(photo.bytes, 0, photo.bytes.size, options)
                ?.asImageBitmap()
        }
    if (bitmap != null)
        Image(
            bitmap,
            if (large) "Close photo" else "Open photo",
            (if (large) Modifier.fillMaxWidth() else Modifier.size(78.dp))
                .clip(RoundedCornerShape(6.dp))
                .clickable(role = Role.Button, onClick = onClick),
            contentScale = if (large) ContentScale.Fit else ContentScale.Crop,
        )
}

@Composable
fun Backups(model: StitchModel, save: (Save) -> Unit) {
    var viewer by remember { mutableStateOf<Photo?>(null) }
    Panel(D.soft, inset = 14) {
        Heading("Activity backup", 15)
        Space(10)
        Copy(
            "Includes your originals and stitch in GPX or FIT, plus activity details. Save these files before leaving this preview.",
            12,
        )
        Space(10)
        Action(
            if (model.activitySaved) "✓   Save activities again" else "Download activities ZIP   ↓",
            enabled = !model.busy,
            outline = true,
        ) {
            save(Save.Backup)
        }
        Space(17)
        Heading("Photos", 15)
        when {
            model.photoBusy -> Loading("Saving photos…")
            model.galleryFailed -> {
                Space(8)
                Banner(
                    "Some photos couldn’t be saved or counted. Keep the originals until you’ve saved any missing photos yourself.",
                    true,
                )
                Link("Retry photo backup") { model.capture() }
            }
            model.manifest?.expected == 0 -> Copy("No photos to back up.", 12)
        }
        if (model.photos.isNotEmpty()) {
            Space(8)
            LazyRow(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                itemsIndexed(model.photos.values.toList()) { _, photo ->
                    PhotoView(photo, false) { viewer = photo }
                }
            }
            Space(12)
            Action(
                if (model.photosSaved) "✓   Save photos again"
                else if (model.galleryFailed) "Download incomplete ZIP   ↓"
                else "Download photos ZIP   ↓",
                enabled = !model.busy && !model.photoBusy,
                outline = true,
            ) {
                save(Save.Photos)
            }
            Space(10)
            Copy(
                "Open your ZIP and check every photo before deleting originals. Videos aren’t included.",
                12,
            )
        }
    }
    viewer?.let { photo ->
        Dialog(onDismissRequest = { viewer = null }) {
            Column {
                PhotoView(photo, true) { viewer = null }
                Link("Close photo", color = D.white) { viewer = null }
            }
        }
    }
}
