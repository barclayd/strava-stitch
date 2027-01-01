package com.barksoft.stitch

import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.OutputStream
import java.time.Instant
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.jsonObject
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.*
import org.junit.Test

class StitchTest {
    private inline fun <reified T> fixture(file: String) =
        javaClass.getResourceAsStream("/$file.json")!!.bufferedReader().use {
            wire.decodeFromString<T>(it.readText())
        }

    private val preview by lazy { fixture<Preview>("preview") }

    @Test
    fun sameSampleAndUnitsAsWeb() {
        val workspace = fixture<Workspace>("workspace")
        assertEquals(
            workspace.activities.map { it.id }.reversed(),
            preview.activities.map { it.id },
        )
        assertEquals("26.51", km(preview.distance))
        assertEquals("1:10:00", duration(preview.moving))
        assertEquals("0:03:08", duration(preview.joins.single().seconds))
        assertEquals("08:15", preview.activities.first().clock)
        assertEquals("Sun 6 Sept", preview.activities.first().localDay)
    }

    @Test
    fun bikePermissionAndUploadAreOptionalAndSeparateFromLogin() {
        assertNull(preview.bikes)
        val signIn = SignIn.create()
        assertFalse(signIn.authorize(false, "preview").contains("bikes="))
        val upgrade = signIn.copy(bikePreview = "ride")
        val cancelled = "com.barksoft.stitch://auth/callback?state=${signIn.state}&error=cancelled"
        assertTrue(upgrade.skippedBikeAccess(cancelled))
        assertNull(upgrade.accept(cancelled))
        assertFalse(signIn.skippedBikeAccess(cancelled))
        assertFalse(upgrade.skippedBikeAccess(cancelled + "&code=bad"))
        assertFalse(upgrade.skippedBikeAccess(cancelled.replace(signIn.state, "wrong")))
        assertThrows(IllegalArgumentException::class.java) {
            upgrade.authorize(false, "preview", "bad&code=value")
        }
        val ticket = "t".repeat(43)
        val url = upgrade.authorize(false, "preview", ticket)
        assertTrue(url.endsWith("&bikes=$ticket"))
        assertFalse(url.contains(signIn.verifier))
        val picker = wire.decodeFromString<BikePicker>(
            """{"access":"available","options":[{"label":"Gravel","value":"choice"}],"selected":"choice"}"""
        )
        for (removed in listOf(false, true)) {
            val status = Status("ready", preparation = if (removed) "removed" else null)
            val form = status.uploadForm("Ride", "", true, true, removed, picker.selected)!!
            assertEquals("choice", form.bike)
            assertEquals(if (removed) "removed" else null, form.removal)
            assertTrue(wire.encodeToString(form).contains("\"bike\":\"choice\""))
        }
    }

    @Test
    fun sampleRequiresBothRidesInTimeOrder() {
        val empty = emptyList<Recording>()
        val (first, last) = preview.activities
        assertFalse(canMergeSample(empty, preview))
        assertFalse(canMergeSample(listOf(last), preview))
        assertFalse(canMergeSample(listOf(first, first), preview))
        val chosen = listOf(last, first).fold(empty, ::selectActivity)
        assertTrue(canMergeSample(chosen, preview))
        assertEquals("35:00", shortTime(last.moving))
        assertEquals("3 min 08 sec", gapTime(preview.joins.single().seconds))
        assertEquals("Sunday, 6 September", first.dateLabel)
    }

    @Test
    fun pagesKeepSelectionByIdAndDropNewlyIneligibleItems() {
        val (first, last) = preview.activities
        val renamed = first.copy(name = "Renamed")
        val refreshed = refreshedSelection(listOf(first, last), listOf(renamed))
        assertEquals(listOf(renamed, last), refreshed)
        assertEquals(listOf(last), selectActivity(refreshed, first))
        assertEquals(
            listOf(last),
            refreshedSelection(refreshed, listOf(first.copy(unavailable = "Manual entry"))),
        )
        assertEquals(
            listOf(renamed),
            refreshedSelection(refreshed, listOf(last.copy(sport = "VirtualRide"))),
        )
        assertEquals(
            listOf(renamed),
            refreshedSelection(refreshed, listOf(last.copy(startUtc = first.startUtc))),
        )
    }

    @Test
    fun recentCountsAndUploadPhasesNeverClaimAnUnverifiedSuccess() {
        val data = fixture<Workspace>("picker")
        assertEquals("1 processing · 1 complete", recentSummary(data.recent))
        assertEquals(UploadStage.Sending, Status("submitting").stage())
        assertEquals(UploadStage.Processing, Status("processing").stage())
        assertEquals(UploadStage.Complete, Status("complete", activityId = 10).stage())
        listOf("unknown", "duplicate", "failed", "complete").forEach {
            assertEquals(UploadStage.Issue, Status(it).stage())
        }
    }

    @Test
    fun idsAreDecimalStringsEvenForLargeActivities() {
        val id = 9_007_199_254_740_993
        val item =
            wire.decodeFromString<Recording>(
                wire.encodeToString(preview.activities.first().copy(id = id))
            )
        assertEquals(
            """{"activities":["9007199254740993"]}""",
            wire.encodeToString(Parts(listOf(item.id.toString()))),
        )
    }

    @Test
    fun disabledRowsCanNeverMixSportsOrOverlaps() {
        val (a, b) = preview.activities
        val chosen = listOf(a)
        assertNull(a.blocker(chosen))
        assertNull(b.blocker(chosen))
        assertEquals("selection_sport", b.copy(sport = "VirtualRide").blocker(chosen)?.event)
        assertEquals(
            "selection_overlap",
            b.copy(startUtc = Instant.ofEpochMilli(a.end).toString()).blocker(chosen)?.event,
        )
        assertNull(b.copy(startUtc = Instant.ofEpochMilli(a.end + 1).toString()).blocker(chosen))
        assertEquals("No samples", b.copy(unavailable = "No samples").blocker(chosen)?.reason)
        assertNotNull(b.blocker(List(8) { a.copy(id = 100L + it) }))
    }

    @Test
    fun damagedTimestampsDoNotCrashOrJoin() {
        val invalid = preview.activities.first().copy(startUtc = "unknown", start = "")
        assertEquals("Date unavailable", invalid.localDay)
        assertNotNull(invalid.blocker(emptyList()))
    }

    @Test
    fun onlyActiveUploadsPollAndNeverAllowSubmission() {
        listOf("submitting", "processing").forEach {
            assertTrue(Status(it).polling)
            assertFalse(Status(it).canSubmit)
        }
        listOf("complete", "uncertain", "unknown").forEach {
            assertFalse(Status(it).polling)
            assertFalse(Status(it).canSubmit)
        }
        assertEquals(
            listOf(6000L, 6000L, 15000L, 60000L, 300000L),
            listOf(0, 19, 20, 40, 60).map(::pollInterval),
        )
    }

    @Test
    fun removalRequiresSeparateConsentAndIsAbsentByDefault() {
        val first = Upload("Title", "", "reviewed", "upload")
        assertFalse(wire.encodeToString(first).contains("removal"))
        assertTrue(
            wire.encodeToString(first.copy(removal = "removed")).contains("\"removal\":\"removed\"")
        )
        assertFalse(
            wire
                .decodeFromString<Status>("""{"state":"ready","preparation":"removed"}""")
                .removalConfirmed
        )
    }

    @Test
    fun explicitRetryIncludesConsentOnlyAfterVerification() {
        val ready = Status("ready")
        val modal = ready.copy(preparation = "present")
        val retry = Status("failed", removalConfirmed = true)
        fun Status.form(removed: Boolean = false) = uploadForm("Title", "", true, true, removed)
        assertNull(ready.form()!!.removal)
        assertNull(ready.form(true))
        assertNull(modal.form())
        assertEquals("removed", modal.form(true)!!.removal)
        assertEquals("removed", retry.form()!!.removal)
        assertNull(retry.uploadForm("Title", "", false, true, false))
        assertNull(retry.uploadForm("Title", "", true, false, false))
        assertNull(Status("processing").form())
    }

    @Test
    fun onlyCurrentPrivateSessionCanRenew() {
        val now = System.currentTimeMillis()
        val next = now + 90L * 86_400_000
        val client = OkHttpClient.Builder().addInterceptor { chain ->
            Response.Builder().request(chain.request()).protocol(Protocol.HTTP_1_1)
                .code(200).message("ok")
                .header("X-Stitch-Session-Expires", next.toString())
                .body("""{"state":"processing"}""".toResponseBody())
                .build()
        }.build()
        val renewed = mutableListOf<Credentials>()
        val api = Api({ true }, client) { renewed.add(it) }
        runBlocking {
            api.track(Event("selection_sport", "workspace", "unknown"))
            api.status("session", "job")
        }
        val value = renewed.single()
        assertEquals(next, value.expires)
        assertTrue(value.extendsSession(Credentials("session", now + 60_000)))
        assertFalse(value.extendsSession(null))
        assertFalse(value.extendsSession(Credentials("other", now + 60_000)))
        assertFalse(value.extendsSession(Credentials("session", next + 1)))
    }

    @Test
    fun aLostPostIsOneShotAndRecoveryUsesAuthenticatedGet() {
        var attempts = 0
        val client =
            OkHttpClient.Builder()
                .addInterceptor { chain ->
                    val request = chain.request()
                    assertEquals("stravastitch.com", request.url.host)
                    assertEquals("https", request.url.scheme)
                    assertEquals("Bearer session", request.header("Authorization"))
                    assertEquals("1", request.header("DNT"))
                    assertEquals("android", request.header("X-Stitch-Platform"))
                    attempts++
                    if (attempts == 1) {
                        assertEquals("POST", request.method)
                        assertEquals("/mobile/v1/previews/job/upload", request.url.encodedPath)
                        assertTrue(request.body!!.isOneShot())
                        throw IOException()
                    }
                    assertEquals("GET", request.method)
                    assertEquals("/mobile/v1/previews/job/status", request.url.encodedPath)
                    Response.Builder()
                        .request(request)
                        .protocol(Protocol.HTTP_1_1)
                        .code(200)
                        .message("ok")
                        .body("""{"state":"processing"}""".toResponseBody())
                        .build()
                }
                .build()
        val api = Api({ false }, client)
        assertThrows(IOException::class.java) {
            runBlocking {
                api.submit("session", "job", Upload("Title", "", "reviewed", "upload", "removed"))
            }
        }
        assertTrue(runBlocking { api.status("session", "job").polling })
        assertEquals(2, attempts)
    }

    @Test
    fun analyticsIsAnonymousAndOptOutSkipsTheRequest() {
        var calls = 0
        val client =
            OkHttpClient.Builder()
                .addInterceptor { chain ->
                    calls++
                    val request = chain.request()
                    assertNull(request.header("Authorization"))
                    assertNull(request.header("Cookie"))
                    assertEquals("/mobile/v1/analytics", request.url.encodedPath)
                    Response.Builder()
                        .request(request)
                        .protocol(Protocol.HTTP_1_1)
                        .code(204)
                        .message("ok")
                        .body("".toResponseBody())
                        .build()
                }
                .build()
        val event = Event("selection_sport", "workspace", "unknown")
        runBlocking {
            Api({ false }, client).track(event)
            assertEquals(0, calls)
            Api({ true }, client).track(event)
            assertEquals(1, calls)
        }
    }

    @Test
    fun aLocalStorageErrorCanBeCountedSeparatelyFromTheNetwork() {
        val sink =
            DeviceOutput(
                object : OutputStream() {
                    override fun write(b: Int) {
                        throw IOException()
                    }
                }
            )
        assertThrows(StorageError::class.java) { sink.write(1) }
    }

    @Test
    fun analyticsBodyHasOnlyThreeFields() {
        val event = Event("selection_sport", "workspace", "unknown")
        assertEquals(
            setOf("event", "page", "placement"),
            wire.parseToJsonElement(wire.encodeToString(event)).jsonObject.keys,
        )
    }

    @Test
    fun challengeMatchesRfc7636AndNeverSendsVerifierToBrowser() {
        val login =
            SignIn("s".repeat(43), "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk", Long.MAX_VALUE)
        val url = login.authorize(false, "header")
        assertTrue(url.contains("&source=header&"))
        assertThrows(IllegalArgumentException::class.java) { login.authorize(true, "name") }
        assertTrue(
            url.startsWith("https://stravastitch.com/mobile/v1/authorize?platform=android&state=")
        )
        assertTrue(
            url.endsWith("&challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM&analytics=0")
        )
        assertFalse(url.contains(login.verifier))
        val random = SignIn.create()
        assertNotEquals(random.verifier, random.state)
        assertEquals(43, random.verifier.length)
    }

    @Test
    fun callbackBindsExactTargetSingleUseCodeAndUnexpiredState() {
        val login = SignIn.create()
        val code = "c".repeat(43)
        val target = "com.barksoft.stitch://auth/callback"
        val url = "$target?code=$code&state=${login.state}"
        assertEquals(code, login.accept(url))
        assertNull(login.copy(expires = 0).accept(url))
        listOf(
                url.replace("auth", "auth.example"),
                url.replace("auth", "user@auth"),
                url.replace("auth", "auth:123"),
                url.replace("callback", "callback/"),
                url.replace("com.barksoft.stitch", "https"),
                url.replace("code=", "error="),
                url.replace(code, "short"),
                url.replace(login.state, "wrong"),
                "$url#evil",
                "$url&code=$code",
                "$url&token=$code",
            )
            .forEach { assertNull(login.accept(it)) }
    }

    private fun sample(minute: String) =
        """
        <gpx xmlns="http://www.topografix.com/GPX/1/1">
          <trk><name>Private name</name><type>cycling</type><trkseg>
            <trkpt lat="1" lon="-0.000001"><ele>12</ele><time>2026-09-06T09:$minute:00+01:00</time></trkpt>
            <trkpt lat="1.001" lon="-0.000002"><time>2026-09-06T08:$minute:01.050Z</time></trkpt>
          </trkseg></trk>
        </gpx>
    """
            .trimIndent()

    private fun combine(vararg files: String) =
        LocalGpx.combine(files.map { { it.byteInputStream() } }, "Ride")

    @Test
    fun gpxPreservesSegmentsAndTimesWithoutCopyingSourceMetadata() {
        val result = combine(sample("03"), sample("01"))
        assertEquals(4, result.count)
        assertEquals(2, result.segments.size)
        assertEquals(118.95, result.gaps.single().seconds, 0.001)
        assertEquals(222.39, result.distance, 0.1)
        val text = ByteArrayOutputStream().also(result::writeTo).toString("UTF-8")
        assertFalse(text.contains("Private name"))
        assertTrue(text.contains("lon=\"-0.000001\""))
        assertTrue(text.contains("<time>2026-09-06T08:01:00Z</time>"))
        assertEquals(2, "<trkseg>".toRegex().findAll(text).count())
        assertEquals(6, combine(text, sample("04")).count)
    }

    @Test
    fun gpxRejectsNonConsecutiveIncompatibleAndUnsafeTracks() {
        val a = sample("01")
        val b = sample("02")
        listOf(
                a,
                b.replace("cycling", "running"),
                b.replace("1.001", "91"),
                b.replace("01.050Z", "00Z"),
                b.replace("01.050Z", "01"),
                b.replace("09-06", "02-30"),
                "<!DOCTYPE gpx>$b",
                b.replace("<trk>", "<trk></trk><trk>"),
                b.replace("GPX/1/1", "invalid"),
            )
            .forEach { invalid -> assertThrows(GpxError::class.java) { combine(a, invalid) } }
        assertThrows(GpxError::class.java) { combine(a) }
        assertThrows(GpxError::class.java) { combine(*Array(9) { a }) }
    }
}
