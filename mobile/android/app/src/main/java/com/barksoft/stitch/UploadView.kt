package com.barksoft.stitch

import android.animation.ValueAnimator
import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.automirrored.rounded.OpenInNew
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*
import com.barksoft.stitch.StitchDesign as D

@Composable
fun UploadDock(model: StitchModel, stage: UploadStage) {
    val context = LocalContext.current
    Dock {
        val id = model.status.activityId
        when {
            stage == UploadStage.Complete && id != null -> {
                Action("View on Strava", icon = Icons.AutoMirrored.Rounded.OpenInNew) {
                    model.event("view_on_strava_click", "preview")
                    context.browse("https://www.strava.com/activities/$id")
                }
                Link("Done") { model.navigate(Step.Choose) }
            }
            stage == UploadStage.Issue && model.status.canSubmit ->
                Action("Review details", icon = Icons.AutoMirrored.Rounded.ArrowForward) {
                    model.navigate(Step.Finish)
                }
            stage == UploadStage.Issue ->
                Action("Open Strava", icon = Icons.AutoMirrored.Rounded.OpenInNew) {
                    context.browse("https://www.strava.com/athlete/training")
                }
            model.busy -> Copy("Waiting for a response…", 14, D.reason, 500)
            else -> Action("Back to activities") { model.navigate(Step.Choose) }
        }
    }
}

@Composable
fun UploadView(model: StitchModel, stage: UploadStage, save: (Save) -> Unit) {
    val preview = model.preview ?: return
    val compact = compactHeight()
    val done = stage == UploadStage.Complete
    val issue = stage == UploadStage.Issue
    val haptic = LocalHapticFeedback.current
    LaunchedEffect(done) { if (done) haptic.performHapticFeedback(HapticFeedbackType.Confirm) }
    val ride = preview.activities.first().sport == "Ride"
    val heading =
        when (stage) {
            UploadStage.Sending ->
                if (model.pollError) "Checking your upload" else "Submitting your stitch"
            UploadStage.Processing -> "Processing on Strava"
            UploadStage.Complete -> if (ride) "One ride on Strava" else "One activity on Strava"
            UploadStage.Issue ->
                when (model.status.state) {
                    "duplicate" -> "Duplicate activity"
                    "failed" -> "Upload unsuccessful"
                    else -> "Check your Strava activity"
                }
        }
    val detail =
        when {
            done ->
                "Your recordings are now one activity. Add any saved photos in Strava using Edit Activity → Media."
            issue && !model.status.canSubmit ->
                "The result is uncertain. Check Strava before starting another upload."
            issue -> "Review your originals and the activity details before trying again."
            model.pollError -> "The connection was interrupted. We’ll keep checking automatically."
            model.busy -> "Waiting for Stitch to confirm your submission."
            else ->
                "We’ll check automatically. You can come back to this upload from Recent stitches."
        }
    Column(
        Modifier.fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 22.dp, vertical = if (compact) 8.dp else 22.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        if (!compact) Space(12)
        RouteIllustration(preview.activities, done = done)
        Space(if (compact) 12 else 24)
        Crossfade(heading, label = "Upload status") { text ->
            Copy(
                text,
                if (compact) 24 else 28,
                D.ink,
                650,
                if (compact) 29f else 33f,
                -.8f,
                modifier =
                    Modifier.fillMaxWidth().semantics {
                        heading()
                        liveRegion = LiveRegionMode.Polite
                    },
                align = TextAlign.Center,
            )
        }
        Space(8)
        Copy(
            detail,
            if (compact) 14 else 15,
            D.reason,
            line = if (compact) 20f else 23f,
            align = TextAlign.Center,
        )
        Space(if (compact) 12 else 24)
        model.status.error?.takeIf { it.isNotBlank() }?.let { Banner(it, true) }
        if (!issue && !done) {
            Panel(color = surface, inset = if (compact) 12 else 18) {
                listOf(
                        "Sent to Strava",
                        "Processing your ${if(ride)"ride" else "activity"}",
                        "Activity ready",
                    )
                    .forEachIndexed { i, title ->
                        val active = i == stage.ordinal
                        val complete = i < stage.ordinal
                        val tone = if (active || complete) D.ink else D.reason
                        if (i > 0) Rule()
                        Row(
                            Modifier.fillMaxWidth()
                                .padding(vertical = if (compact) 9.dp else 13.dp)
                                .semantics(mergeDescendants = true) {
                                    stateDescription =
                                        when {
                                            active -> "In progress"
                                            complete -> "Complete"
                                            else -> "Waiting"
                                        }
                                },
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(14.dp),
                        ) {
                            Box(
                                Modifier.size(25.dp)
                                    .background(
                                        if (active || complete) D.green else D.line,
                                        RoundedCornerShape(6.dp),
                                    ),
                                contentAlignment = Alignment.Center,
                            ) {
                                if (complete)
                                    Icon(Icons.Rounded.Check, null, Modifier.size(18.dp), D.white)
                                else Copy("${i+1}", 13, if (active) D.white else D.reason, 600)
                            }
                            Copy(
                                if (i == 0 && active) "Submitting to Strava" else title,
                                15,
                                tone,
                                if (active) 650 else 500,
                            )
                        }
                    }
                Space(6)
                if (ValueAnimator.areAnimatorsEnabled())
                    LinearProgressIndicator(
                        Modifier.fillMaxWidth(),
                        color = D.green,
                        trackColor = sampleGreen,
                    )
            }
        } else {
            SummaryCard(preview, model.status.title ?: model.title)
            Space(18)
            Action(
                "Save ${preview.format.uppercase()}",
                outline = true,
                enabled = !model.busy,
                icon = Icons.Rounded.Download,
            ) {
                save(if (preview.format == "fit") Save.Fit else Save.Gpx)
            }
            Space(12)
            Backups(model, save)
        }
    }
}
