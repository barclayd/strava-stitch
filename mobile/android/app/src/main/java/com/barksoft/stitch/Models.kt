package com.barksoft.stitch

import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.time.Instant
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.roundToLong
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

val wire = Json { ignoreUnknownKeys = true }

@Serializable
data class Workspace(
    val firstname: String,
    val canUpload: Boolean,
    val page: Int,
    val hasMore: Boolean,
    val activities: List<Recording>,
    val recent: List<Recent>,
)

@Serializable data class Recent(val id: String, val title: String, val state: String)

@Serializable
data class Recording(
    val id: Long,
    val name: String,
    val start: String,
    val startUtc: String,
    val elapsed: Double,
    val distance: Double,
    val moving: Double,
    val elevation: Double,
    val sport: String,
    val description: String? = null,
    val unavailable: String? = null,
    val coordinates: List<List<Double>> = emptyList(),
) {
    @kotlinx.serialization.Transient
    private val utc: Long? = runCatching { Instant.parse(startUtc).toEpochMilli() }.getOrNull()
    @kotlinx.serialization.Transient
    private val local = runCatching { Instant.parse(start) }.getOrNull()
    val timestamp
        get() = utc ?: Long.MAX_VALUE

    val end
        get() = timestamp + (elapsed * 1000).roundToLong()

    val localDay
        get() = local?.let(dayFormat::format) ?: "Date unavailable"

    val clock
        get() = local?.let(timeFormat::format) ?: "–"

    val label
        get() = sportLabel(sport)

    fun blocker(chosen: List<Recording>): Blocker? {
        if (chosen.any { it.id == id }) return null
        if (unavailable != null) return Blocker(unavailable)
        if (utc == null || elapsed < 0 || elapsed * 1000.0 > Long.MAX_VALUE.toDouble() - utc)
            return Blocker("This recording is missing a valid timeline.")
        if (chosen.isNotEmpty() && chosen.first().sport != sport)
            return Blocker(
                "Choose ${chosen.first().label} activities or clear your selection.",
                "selection_sport",
            )
        val part = chosen.indexOfFirst { timestamp <= it.end && it.timestamp <= end }
        if (part >= 0) return Blocker("Overlaps with Part ${part + 1}.", "selection_overlap")
        if (chosen.size >= 8) return Blocker("Choose up to eight activities at a time.")
        return null
    }
}

data class Blocker(val reason: String, val event: String? = null)

@Serializable data class Join(val seconds: Double, val metres: Double? = null)

@Serializable
data class Preview(
    val id: String,
    val state: String,
    val title: String,
    val description: String,
    val expires: Long,
    val canUpload: Boolean,
    val format: String,
    val distance: Double,
    val moving: Double,
    val elapsed: Double,
    val elevation: Double,
    val pointCount: Int,
    val activities: List<Recording>,
    val joins: List<Join>,
    val removalConfirmed: Boolean = false,
    val activityId: Long? = null,
    val preparation: String? = null,
    val error: String? = null,
) {
    val status
        get() = Status(state, activityId, removalConfirmed, preparation, error, title)
}

@Serializable
data class Status(
    val state: String,
    val activityId: Long? = null,
    val removalConfirmed: Boolean = false,
    val preparation: String? = null,
    val error: String? = null,
    val title: String? = null,
) {
    val polling
        get() = state == "submitting" || state == "processing"

    val canSubmit
        get() = state in setOf("ready", "duplicate", "failed")

    fun uploadForm(
        title: String,
        description: String,
        gaps: Boolean,
        confirmed: Boolean,
        removed: Boolean,
    ): Upload? {
        if (!canSubmit || !confirmed || !gaps || title.isBlank() || title.length > 100) return null
        if (removed != (preparation != null)) return null
        // Only explicit uploads carry removal consent. A Continue always prepares.
        return Upload(
            title.trim(),
            description,
            "reviewed",
            "upload",
            if (removed || removalConfirmed) "removed" else null,
        )
    }
}

@Serializable data class PhotoRef(val key: String, val source: Long)

@Serializable
data class PhotoList(val expected: Int? = null, val complete: Boolean, val items: List<PhotoRef>)

@Serializable data class Credentials(val token: String, val expires: Long)

@Serializable data class Notice(val minutesAgo: Int)

@Serializable data class Failure(val error: String)

@Serializable data class Event(val event: String, val page: String, val placement: String)

@Serializable data class Parts(val activities: List<String>)

@Serializable
data class Upload(
    val title: String,
    val description: String,
    val gaps: String,
    val confirm: String,
    val removal: String? = null,
)

fun pollInterval(checks: Int) =
    when {
        checks < 20 -> 6_000L
        checks < 40 -> 15_000L
        checks < 60 -> 60_000L
        else -> 300_000L
    }

private val dayFormat = DateTimeFormatter.ofPattern("EEE d MMM", Locale.UK).withZone(ZoneOffset.UTC)
private val timeFormat = DateTimeFormatter.ofPattern("HH:mm", Locale.UK).withZone(ZoneOffset.UTC)

fun km(metres: Double) =
    DecimalFormat("#,##0.0#", DecimalFormatSymbols(Locale.UK)).format(metres / 1000)

fun duration(seconds: Double) =
    seconds.roundToLong().let {
        String.format(Locale.UK, "%d:%02d:%02d", it / 3600, it / 60 % 60, it % 60)
    }

fun sportLabel(sport: String) =
    when (sport) {
        "HighIntensityIntervalTraining" -> "HIIT"
        "EBikeRide" -> "E-bike ride"
        "EMountainBikeRide" -> "E-mountain bike ride"
        "Crossfit" -> "CrossFit"
        else ->
            sport.replace(Regex("(?<=[a-z])(?=[A-Z])"), " ").lowercase(Locale.UK).replaceFirstChar {
                it.uppercase()
            }
    }
