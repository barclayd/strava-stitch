package com.barksoft.stitch

import android.graphics.BitmapFactory
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.barksoft.stitch.StitchDesign as D
import kotlin.math.roundToInt

@Composable
fun Review(model: StitchModel, save: (Save) -> Unit) {
    val preview = model.preview ?: model.example
    val context = LocalContext.current
    if (preview.joins.any { (it.metres ?: 0.0) > 1000 })
        Banner(
            "These activities end and restart over a kilometre apart. Check they belong together. The gap stays unconnected.",
            true,
        )
    RouteMap(preview.activities, review = true)
    Stats(preview.distance, preview.moving, preview)
    Copy("Strava may recalculate totals after import.", 11)
    var expanded by remember { mutableStateOf(false) }
    Link(if (expanded) "What comes along?  −" else "What comes along?  +") { expanded = !expanded }
    if (expanded) {
        Copy(
            "${preview.pointCount} samples and their original timestamps. Available GPS, elevation, temperature, heart rate and cadence are included in ${preview.format.uppercase()}, at the precision it supports."
        )
        Space(10)
        Copy(
            "Photos, kudos, comments, original laps, pool lengths, workout sets, measured power and device metadata aren’t transferred. Check the sport when importing a file yourself."
        )
        Space(10)
    }
    if (model.signedIn) {
        Download(preview, model, save)
        Space(15)
        Backups(model, save)
    }
    Space(20)
    Panel(D.soft, D.line) {
        Heading("Every part, in its place.", 22)
        Space(8)
        Copy("One timeline. The pause stays exactly where it belongs.")
        Space(21)
        preview.activities.forEachIndexed { index, item ->
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Box(
                    Modifier.size(28.dp).background(D.labels[index], CircleShape),
                    contentAlignment = Alignment.Center,
                ) {
                    Copy("${index+1}", 12, D.white, 600)
                }
                Column(Modifier.weight(1f)) {
                    Heading(item.name, 15)
                    Space(4)
                    Copy(
                        "${item.clock} · ${km(item.distance)} km · ${duration(item.moving)} moving",
                        12,
                    )
                    if (model.signedIn)
                        Link("View on Strava ↗", color = D.orange) {
                            context.browse("https://www.strava.com/activities/${item.id}")
                        }
                    else
                        item.description?.let {
                            Space(8)
                            Copy(it, 12)
                        }
                }
            }
            preview.joins.getOrNull(index)?.let { gap ->
                Column(Modifier.padding(start = 40.dp, top = 20.dp, bottom = 20.dp)) {
                    Copy("Ⅱ   ${duration(gap.seconds)} between activities", 12, D.reason, 650)
                    Space(6)
                    Copy(
                        (gap.metres?.let { "Endpoints are ${it.roundToInt()} m apart. " }
                            ?: "No GPS at this join. ") +
                            "The gap stays in elapsed time. No connecting points are added.",
                        11,
                    )
                }
            }
        }
        Space(22)
        Action("Bring it together    →", enabled = !model.busy) { model.navigate(Step.Finish) }
    }
}

@Composable
private fun Download(preview: Preview, model: StitchModel, save: (Save) -> Unit) {
    Action("Download ${preview.format.uppercase()}    ↓", outline = true, enabled = !model.busy) {
        save(if (preview.format == "fit") Save.Fit else Save.Gpx)
    }
}

@Composable
private fun Editor(model: StitchModel) {
    Input(model.title, "Title", enabled = !model.busy) { if (it.length <= 100) model.title = it }
    Space(16)
    Input(model.description, "Description", multiline = true, enabled = !model.busy) {
        model.description = it
    }
    Space(6)
    Copy(
        "Existing descriptions are combined in activity order, one per line. Edit, add to them, or leave this blank.",
        12,
    )
}

@Composable
fun Finish(model: StitchModel, save: (Save) -> Unit) {
    if (!model.signedIn) {
        Heading("Your title and story, together.", 22)
        Space(12)
        Copy(
            "Both original titles are combined for you. The descriptions come along too. Try editing them, just as you can before uploading your own stitch to Strava."
        )
        Space(20)
        Editor(model)
        Link("Reset example details") { model.resetTitle() }
        Space(16)
        Panel(D.finish) {
            Copy("↗", 26, D.green)
            Heading("Ready when you are.", 23)
            Space(14)
            Copy(
                "Download the sample GPX to see the combined recording. This example won’t upload anything to Strava."
            )
            Space(18)
            Action("Download sample GPX    ↓", enabled = !model.busy, outline = true) {
                save(Save.Sample)
            }
            Space(22)
            Heading("Try it with your own activities", 17)
            Space(12)
            Copy(
                "Connect Strava to preview, edit and combine your own activities. Free to use, always."
            )
            Space(14)
            Connect(model, "example")
        }
        return
    }
    val preview = model.preview ?: return
    val status = model.status
    val context = LocalContext.current
    Panel(D.finish) {
        if (status.canSubmit) Link("← Review the join") { model.navigate(Step.Review) }
        status.error?.takeIf { it.isNotBlank() }?.let { Banner(it, true) }
        when {
            status.polling -> {
                Loading(
                    if (status.state == "processing") "Processing on Strava…"
                    else "Uploading to Strava…"
                )
                Copy(
                    if (model.pollError) "Couldn’t reach Strava. We’ll try again automatically."
                    else "Waiting for Strava to confirm your upload."
                )
            }
            status.state == "complete" && status.activityId != null -> {
                Heading("Your stitch is on Strava.", 22)
                Space(10)
                Copy(status.title ?: model.title)
                Space(15)
                Action("View on Strava    ↗") {
                    model.event("view_on_strava_click", "preview")
                    context.browse("https://www.strava.com/activities/${status.activityId}")
                }
                Space(14)
                Copy("Add your saved photos in Strava with Edit Activity → Media.")
            }
            !status.canSubmit -> {
                Heading("Check your Strava activity")
                Space(12)
                Copy("The result is uncertain. Check your account before starting another upload.")
                Link("Check Strava ↗", color = D.orange) {
                    context.browse("https://www.strava.com/athlete/training")
                }
            }
            !preview.canUpload -> {
                Heading("Allow uploads to send this activity to Strava.")
                Space(16)
                Connect(model, "preview")
            }
            else -> {
                Heading(
                    when (status.state) {
                        "failed" -> "Upload unsuccessful"
                        "duplicate" -> "Duplicate activity"
                        else -> "Ready when you are."
                    },
                    23,
                )
                Space(18)
                Editor(model)
                Space(14)
                Check(
                    model.gaps,
                    "I’ve reviewed the gaps. Keep the original times and leave unrecorded sections blank.",
                    !model.busy,
                ) {
                    model.gaps = it
                }
                Check(
                    model.confirmed,
                    "Upload this stitched activity using my Strava account’s default visibility.",
                    !model.busy,
                ) {
                    model.confirmed = it
                }
                Space(15)
                Action(
                    when {
                        model.busy -> "Checking originals…"
                        !status.removalConfirmed -> "Continue to upload    ↗"
                        status.state == "failed" -> "Retry upload    ↗"
                        else -> "Upload to Strava    ↗"
                    },
                    enabled = model.confirmed && model.gaps && model.title.isNotBlank(),
                    loading = model.busy,
                ) {
                    model.upload(false)
                }
            }
        }
        Space(18)
        Download(preview, model, save)
    }
    Space(18)
    Backups(model, save)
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
                Link("Part ${i+1} · ${source.name} · View on Strava ↗", color = D.orange) {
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
private fun Backups(model: StitchModel, save: (Save) -> Unit) {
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
