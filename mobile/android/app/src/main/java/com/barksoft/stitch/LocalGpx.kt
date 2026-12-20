package com.barksoft.stitch

import java.io.FilterInputStream
import java.io.InputStream
import java.io.OutputStream
import java.math.BigDecimal
import java.time.Instant
import java.time.OffsetDateTime
import javax.xml.parsers.SAXParserFactory
import kotlin.math.*
import org.xml.sax.Attributes
import org.xml.sax.InputSource
import org.xml.sax.ext.DefaultHandler2

class GpxError(message: String) : Exception(message)

private fun checkGpx(ok: Boolean, message: String) {
    if (!ok) throw GpxError(message)
}

data class Sample(val lat: Double, val lon: Double, val time: Long, val elevation: Double?) {
    fun metres(other: Sample): Double {
        val rad = PI / 180
        val a =
            sin((other.lat - lat) * rad / 2).pow(2) +
                cos(lat * rad) * cos(other.lat * rad) * sin((other.lon - lon) * rad / 2).pow(2)
        return 12_742_000 * asin(sqrt(a.coerceIn(0.0, 1.0)))
    }
}

class LocalMerge(val sport: String, val parts: List<List<List<Sample>>>) {
    val segments = parts.flatten()
    val count = segments.sumOf { it.size }
    val distance = segments.sumOf { path ->
        (1 until path.size).sumOf { path[it - 1].metres(path[it]) }
    }
    val gaps = parts.zipWithNext { a, b ->
        val before = a.last().last()
        val after = b.first().first()
        checkGpx(
            before.time < after.time,
            "These activities overlap. Check the files before stitching.",
        )
        Join((after.time - before.time) / 1000.0, before.metres(after))
    }

    // Write only parsed numbers and the chosen fixed sport. Never copy arbitrary XML.
    fun writeTo(stream: OutputStream) {
        val type = if (sport == "Ride") "cycling" else sport
        stream.bufferedWriter().use { out ->
            out.write(
                """<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="Stitch" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Merged $sport</name><type>$type</type>"""
            )
            segments.forEach { segment ->
                out.write("<trkseg>\n")
                segment.forEach { p ->
                    out.write(
                        """<trkpt lat="${BigDecimal.valueOf(p.lat).stripTrailingZeros().toPlainString()}" lon="${BigDecimal.valueOf(p.lon).stripTrailingZeros().toPlainString()}">"""
                    )
                    p.elevation?.let {
                        out.write("<ele>${BigDecimal.valueOf(it).toPlainString()}</ele>")
                    }
                    out.write("<time>${Instant.ofEpochMilli(p.time)}</time></trkpt>\n")
                }
                out.write("</trkseg>\n")
            }
            out.write("</trk></gpx>")
        }
    }
}

object LocalGpx {
    val sports =
        listOf(
            "Ride",
            "Run",
            "Walk",
            "Hike",
            "Swim",
            "TrailRun",
            "MountainBikeRide",
            "GravelRide",
            "Workout",
        )
    private val aliases =
        mapOf(
            "cycling" to "Ride",
            "biking" to "Ride",
            "running" to "Run",
            "walking" to "Walk",
            "hiking" to "Hike",
            "swimming" to "Swim",
        )
    private val decimal = Regex("[+-]?(?:\\d+\\.?\\d*|\\.\\d+)")
    private val instant =
        Regex("\\d{4}-\\d\\d-\\d\\dT\\d\\d:\\d\\d:\\d\\d(?:\\.\\d{1,3})?(?:Z|[+-]\\d\\d:\\d\\d)")

    private fun number(raw: String?, bound: Double): Double {
        val text = raw.orEmpty().trim()
        val n = text.toDoubleOrNull()
        checkGpx(
            text.length <= 128 && decimal.matches(text) && n != null && abs(n) <= bound,
            "Check your coordinates and elevation.",
        )
        return n!!
    }

    fun combine(files: List<() -> InputStream>, sport: String): LocalMerge {
        checkGpx(
            files.size in 2..8 && sport in sports,
            "Choose two to eight GPX files and a sport.",
        )
        var remainingBytes = 24 * 1024 * 1024
        var remainingSamples = 200_000
        val tracks =
            files
                .map { open ->
                    open().use { source ->
                        val input =
                            object : FilterInputStream(source) {
                                fun account(count: Int): Int {
                                    if (count > 0) remainingBytes -= count
                                    checkGpx(
                                        remainingBytes >= 0,
                                        "Select files totalling 24 MB or less.",
                                    )
                                    return count
                                }

                                override fun read(): Int =
                                    super.read().also { if (it >= 0) account(1) }

                                override fun read(buffer: ByteArray, off: Int, len: Int) =
                                    account(super.read(buffer, off, len))
                            }
                        val reader =
                            SAXParserFactory.newInstance()
                                .apply { isNamespaceAware = true }
                                .newSAXParser()
                                .xmlReader
                        val track =
                            Track(sport) {
                                checkGpx(
                                    --remainingSamples >= 0,
                                    "Choose fewer files. Stitch supports up to 200,000 samples.",
                                )
                            }
                        reader.contentHandler = track
                        reader.errorHandler = track
                        reader.entityResolver = track
                        reader.setProperty("http://xml.org/sax/properties/lexical-handler", track)
                        try {
                            reader.parse(InputSource(input))
                        } catch (e: GpxError) {
                            throw e
                        } catch (_: Exception) {
                            throw GpxError("Choose valid GPX files with timed track points.")
                        }
                        checkGpx(
                            track.segments.isNotEmpty(),
                            "Choose GPX recordings with track points.",
                        )
                        track.segments
                    }
                }
                .sortedBy { it.first().first().time }
        return LocalMerge(sport, tracks)
    }

    private class Track(val sport: String, val consume: () -> Unit) : DefaultHandler2() {
        val segments = mutableListOf<MutableList<Sample>>()
        private val stack = mutableListOf<String>()
        private var ns = ""
        private var tracks = 0
        private var previous = Long.MIN_VALUE
        private var lat = 0.0
        private var lon = 0.0
        private var ele: Double? = null
        private var time: Long? = null
        private val text = StringBuilder()
        private val path
            get() = stack.joinToString("/")

        private val point = "gpx/trk/trkseg/trkpt"

        override fun startDTD(name: String?, publicId: String?, systemId: String?) {
            throw GpxError("Document type declarations aren’t supported.")
        }

        override fun resolveEntity(publicId: String?, systemId: String?): InputSource {
            throw GpxError("External references aren’t supported.")
        }

        override fun startElement(
            uri: String,
            localName: String,
            qName: String,
            attributes: Attributes,
        ) {
            if (stack.isEmpty()) {
                checkGpx(
                    localName == "gpx" &&
                        uri in
                            setOf(
                                "",
                                "http://www.topografix.com/GPX/1/0",
                                "http://www.topografix.com/GPX/1/1",
                            ),
                    "Choose GPX exports from your device.",
                )
                ns = uri
            }
            checkGpx(stack.size < 32, "GPX is too deeply nested.")
            stack += if (uri == ns) localName else "-"
            text.clear()
            when (path) {
                "gpx/trk" -> checkGpx(++tracks == 1, "Choose one track per file.")
                "gpx/trk/trkseg" -> segments.add(mutableListOf())
                point -> {
                    consume()
                    lat = number(attributes.getValue("", "lat"), 90.0)
                    lon = number(attributes.getValue("", "lon"), 180.0)
                    ele = null
                    time = null
                }
            }
        }

        override fun characters(ch: CharArray, start: Int, length: Int) {
            if (stack.lastOrNull() in setOf("time", "ele", "type")) {
                checkGpx(
                    text.length + length <= 128,
                    "Check GPX track types, timestamps and elevation.",
                )
                text.append(ch, start, length)
            }
        }

        override fun endElement(uri: String, localName: String, qName: String) {
            val value = text.toString().trim()
            when (path) {
                "gpx/trk/type" -> {
                    val label = value.lowercase().replace(Regex("[ _-]"), "")
                    val known = aliases[label] ?: sports.find { it.lowercase() == label }
                    checkGpx(
                        known == null || known == sport,
                        "A track is marked $known. Choose matching files and the correct sport.",
                    )
                }
                "$point/ele" -> ele = number(value, 100_000.0)
                "$point/time" -> {
                    checkGpx(
                        time == null && instant.matches(value),
                        "Every point needs a single valid time with a timezone.",
                    )
                    time = OffsetDateTime.parse(value).toInstant().toEpochMilli()
                }
                point -> {
                    val stamp =
                        time ?: throw GpxError("Choose recordings with a timestamp on every point.")
                    checkGpx(stamp > previous, "Times within a file must increase at every point.")
                    segments.last() += Sample(lat, lon, stamp, ele)
                    previous = stamp
                }
                "gpx/trk/trkseg" ->
                    checkGpx(segments.last().size >= 2, "Each segment needs at least two points.")
            }
            stack.removeAt(stack.lastIndex)
            text.clear()
        }
    }
}
