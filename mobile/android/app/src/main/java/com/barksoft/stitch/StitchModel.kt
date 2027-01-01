package com.barksoft.stitch

import android.app.Application
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.SystemClock
import androidx.compose.runtime.*
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import java.io.IOException
import java.io.OutputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.*

enum class Step {
    Welcome,
    Choose,
    Review,
    Finish,
    Upload,
    SampleResult,
}

enum class Save(val filename: String, val type: String) {
    Sample("stitch-example.gpx", "application/gpx+xml"),
    Gpx("stitched-activity.gpx", "application/gpx+xml"),
    Fit("stitched-activity.fit", "application/vnd.ant.fit"),
    Backup("stitch-backup.zip", "application/zip"),
    Photos("stitch-photos.zip", "application/zip"),
    Local("stitch-merged.gpx", "application/gpx+xml"),
}

class StitchModel(app: Application) : AndroidViewModel(app) {
    private val session = Session(app)
    private val api = Api(session::analytics) { renewed ->
        // API callbacks run on the IO dispatcher. A storage error must not replay an upload.
        if (runCatching { session.renew(renewed) }.getOrDefault(false)) {
            viewModelScope.launch {
                if (renewed.extendsSession(account)) setAccount(renewed)
            }
        }
    }
    private val resolver = app.contentResolver
    private var account: Credentials? = null
    val example =
        app.assets.open("preview.json").bufferedReader().use {
            wire.decodeFromString<Preview>(it.readText())
        }
    var search by mutableStateOf("")
    var workspace by mutableStateOf<Workspace?>(null)
        private set

    var initialized by mutableStateOf(false)
        private set

    var signedIn by mutableStateOf(false)
        private set

    var preview by mutableStateOf<Preview?>(null)
        private set

    var status by mutableStateOf(example.status)
        private set

    var step by mutableStateOf(Step.Welcome)
        private set

    var local by mutableStateOf(false)
        private set

    var analytics by mutableStateOf(session.analytics)
        private set

    var selection by mutableStateOf(emptyList<Recording>())
        private set

    var busy by mutableStateOf(false)
        private set

    var error by mutableStateOf<String?>(null)
    var message by mutableStateOf<String?>(null)
    var title by mutableStateOf("Sunday in the Peaks")
    var description by mutableStateOf(example.description)
    var bike by mutableStateOf<String?>(null)
    var gaps by mutableStateOf(false)
    var confirmed by mutableStateOf(false)
    var pollError by mutableStateOf(false)
        private set

    var photoBusy by mutableStateOf(false)
        private set

    var photos by mutableStateOf<Map<PhotoRef, Photo>>(emptyMap())
        private set

    var manifest by mutableStateOf<PhotoList?>(null)
        private set

    var galleryFailed by mutableStateOf(false)
        private set

    var activitySaved by mutableStateOf(false)
        private set

    var photosSaved by mutableStateOf(false)
        private set

    var output by mutableStateOf<Save?>(null)
    var localFiles by mutableStateOf<List<Uri>>(emptyList())
        private set

    var sport by mutableStateOf("Ride")
        private set

    var merged by mutableStateOf<LocalMerge?>(null)
        private set

    var age by mutableStateOf<String?>(null)
    private val seen = mutableSetOf<String>()
    private var capturing: Job? = null
    private var expiry: Job? = null
    private var tokenExpiry: Job? = null
    private var operation: Job? = null
    private var checkedToast = false
    private var storageFailureReported = false

    val page: String
        get() =
            when {
                local -> "files"
                preview != null -> "preview"
                signedIn -> "workspace"
                step != Step.Welcome -> "example"
                else -> "home"
            }

    init {
        act {
            val stored = withContext(Dispatchers.IO) { session.credentials() }
            try {
                if (stored != null) use(stored)
            } finally {
                initialized = true
            }
        }
    }

    private var lastView: String? = null

    fun pageView() {
        if (!initialized || page == "workspace" && workspace == null) return
        val view = page + "-" + (workspace?.page ?: 0)
        if (lastView != view) event("page_view")
        lastView = view
    }

    fun event(name: String, placement: String = "unknown") {
        if (!analytics) return
        val event = Event(name, page, placement)
        viewModelScope.launch { runCatching { api.track(event) } }
    }

    fun once(name: String) {
        if (signedIn && seen.add(name)) event(name)
    }

    fun recent() {
        if (checkedToast) return
        checkedToast = true
        viewModelScope.launch {
            delay(5_000)
            if (local || step !in listOf(Step.Welcome, Step.Choose)) return@launch
            val minutes = runCatching { api.notice()?.minutesAgo }.getOrNull() ?: return@launch
            if (
                page !in listOf("home", "workspace") ||
                    step !in listOf(Step.Welcome, Step.Choose) ||
                    minutes !in 0..1439
            )
                return@launch
            age =
                when (minutes) {
                    0 -> "Just now"
                    1 -> "1 minute ago"
                    in 2..59 -> "$minutes minutes ago"
                    in 60..119 -> "1 hour ago"
                    else -> "${minutes / 60} hours ago"
                }
            delay(6500)
            age = null
        }
    }

    fun analytics(enabled: Boolean) {
        session.analytics = enabled
        analytics = enabled
    }

    private fun fail(e: Exception) {
        when {
            e is CancellationException -> throw e
            e is ApiError && e.status == 401 -> {
                clear()
                error = "Your Stitch session has expired. Connect Strava again."
            }
            e is ApiError -> error = e.detail
            e is GpxError -> error = e.message
            else -> error = "Couldn’t finish this request. Check your connection and try again."
        }
    }

    private fun act(block: suspend () -> Unit) {
        if (busy) return
        busy = true
        error = null
        message = null
        operation = viewModelScope.launch {
            try {
                block()
            } catch (e: Exception) {
                fail(e)
            } finally {
                busy = false
            }
        }
    }

    fun connect(placement: String, launch: (String) -> Unit) {
        if (busy) return
        event("connect_click", placement)
        act {
            val url = withContext(Dispatchers.IO) { session.begin(placement) }
            launch(url)
        }
    }

    fun chooseBike(launch: (String) -> Unit) {
        val item = preview ?: return
        val token = account?.token ?: return
        if (step != Step.Finish || !item.canUpload || item.bikes?.access != "request") return
        act {
            val signIn = SignIn.create().copy(bikePreview = item.id)
            val ticket = api.bikeTicket(token, item.id, signIn, title, description)
            val url = withContext(Dispatchers.IO) { session.begin("preview", signIn, ticket) }
            launch(url)
        }
    }

    fun callback(url: String) {
        viewModelScope.launch {
            operation?.join()
            act {
                val callback =
                    withContext(Dispatchers.IO) { session.consume(url) }
                        ?: return@act run {
                            error = "Connection cancelled or expired. Try connecting again."
                        }
                val id = callback.bikePreview
                if (id != null) {
                    val token = account?.token ?: return@act
                    if (preview == null) {
                        // Android reclaimed the screen. Recover the saved draft without consent.
                        val restored = api.preview(token, id)
                        if (restored.status.canSubmit) {
                            openPreview(restored)
                            step = Step.Finish
                        }
                    }
                    val item = preview ?: return@act
                    if (item.id != id || step != Step.Finish) return@act
                    if (callback.payload == null) {
                        message = "Bike access skipped. You can still upload."
                        return@act
                    }
                    val picker = api.bikes(token, id, callback.payload)
                    currentCoroutineContext().ensureActive()
                    preview = item.copy(bikes = picker)
                    bike = picker?.takeIf { it.access == "available" }?.selected
                    if (picker == null) message = "No other bikes available."
                    if (picker?.access == "request") message = "Bike access skipped. You can still upload."
                    return@act
                }
                val credentials = api.exchange(callback.payload ?: return@act)
                withContext(Dispatchers.IO) { session.remember(credentials) }
                use(credentials)
            }
        }
    }

    private suspend fun use(value: Credentials) {
        signedIn = true
        resetPreview()
        workspace = null
        search = ""
        selection = emptyList()
        setAccount(value)
        if (local) openFiles(false)
        load(1)
    }

    private fun setAccount(value: Credentials) {
        account = value
        tokenExpiry?.cancel()
        tokenExpiry = viewModelScope.launch {
            delay((value.expires - System.currentTimeMillis()).coerceAtLeast(1))
            operation?.cancel()
            clear()
            error = "Your Stitch session has expired. Connect Strava again."
        }
    }

    private fun clear() {
        session.clear()
        tokenExpiry?.cancel()
        account = null
        signedIn = false
        workspace = null
        selection = emptyList()
        search = ""
        resetPreview()
        openFiles(false)
    }

    fun logout(disconnect: Boolean) = act {
        val token = account?.token ?: return@act
        if (disconnect) {
            api.endSession(token, true)
            clear()
        } else {
            clear()
            runCatching { api.endSession(token, false) }
        }
    }

    private suspend fun load(number: Int) {
        val token = account?.token ?: return
        val data = api.workspace(token, number)
        currentCoroutineContext().ensureActive()
        val updated = refreshedSelection(selection, data.activities)
        if (updated.size < selection.size)
            message =
                "A recording changed and can no longer be included. Review the remaining selection."
        selection = updated
        workspace = data
        search = ""
        seen.clear()
    }

    fun changePage(number: Int) = act { load(number) }

    fun toggle(item: Recording) {
        if (busy || step != Step.Choose) return
        if (!signedIn && example.activities.none { it.id == item.id }) return
        val blocker = item.pickerBlocker(selection, !signedIn)
        if (blocker != null) {
            blocker.event?.let { once(it) }
            return
        }
        selection = selectActivity(selection, item)
        if (selection.size == 1) once("selection_first")
        if (selection.size == 2) once("selection_pair")
    }

    fun deselect() {
        if (!busy) selection = emptyList()
    }

    fun navigate(next: Step) {
        if (busy || next == step) return
        age = null
        error = null
        message = null
        if (!signedIn) {
            when (next) {
                Step.Welcome -> {
                    selection = emptyList()
                    resetPreview()
                }
                Step.Choose -> {
                    if (step == Step.Welcome || step == Step.SampleResult) {
                        selection = emptyList()
                        resetTitle()
                        if (step == Step.Welcome) event("example_click", "home")
                        else event("example_choose_click", "example")
                    }
                    step = next
                }
                Step.Review -> {
                    if (!canMergeSample(selection, example)) return
                    event("example_review_click", "example")
                    step = next
                }
                Step.SampleResult -> {
                    if (step != Step.Review || !canMergeSample(selection, example)) return
                    event("example_finish_click", "example")
                    step = next
                }
                else -> return
            }
            return
        }
        when (next) {
            Step.Choose -> {
                if (status.state == "complete") {
                    val uploaded = preview?.activities?.map { it.id }.orEmpty()
                    selection = selection.filterNot { it.id in uploaded }
                }
                resetPreview()
                changePage(workspace?.page ?: 1)
            }
            Step.Review,
            Step.Finish -> if (preview != null && status.canSubmit) {
                if (step == Step.Upload) {
                    gaps = false
                    confirmed = false
                }
                step = next
            }
            else -> return
        }
    }

    fun showPreview(id: String? = null) {
        if (!signedIn) {
            if (id != null) return
            navigate(Step.Review)
            return
        }
        if (busy || (id == null && selection.size !in 2..8)) return
        if (id == null) event("preview_click", "home")
        act {
            val token = account?.token ?: return@act
            val result = if (id == null) api.create(token, selection) else api.preview(token, id)
            currentCoroutineContext().ensureActive()
            openPreview(result)
        }
    }

    private fun openPreview(result: Preview) {
        resetPreview()
        preview = result
        bike = result.bikes?.takeIf { it.access == "available" }?.selected
        status = result.status
        title = result.title
        description = result.description
        step = if (status.state == "ready") Step.Review else Step.Upload
        expiry = viewModelScope.launch {
            delay((result.expires - System.currentTimeMillis()).coerceAtLeast(1))
            operation?.cancel()
            resetPreview()
            error = "This preview has expired. Make a new preview from your activities."
        }
        capture()
    }

    fun resetTitle() {
        title = "Sunday in the Peaks"
        description = example.description
    }

    private fun resetPreview() {
        expiry?.cancel()
        capturing?.cancel()
        step = if (signedIn) Step.Choose else Step.Welcome
        preview = null
        bike = null
        status = example.status
        gaps = false
        confirmed = false
        resetTitle()
        output = null
        pollError = false
        photos = emptyMap()
        manifest = null
        photoBusy = false
        galleryFailed = false
        activitySaved = false
        photosSaved = false
        storageFailureReported = false
    }

    fun dismissPreparation() {
        if (busy) return
        event("upload_dialog_dismiss", "preview")
        status = status.copy(preparation = null, error = null)
    }

    fun upload(removal: Boolean) {
        val item = preview ?: return
        val token = account?.token ?: return
        if (busy || !item.canUpload) return
        val before = status
        val form = before.uploadForm(title, description, gaps, confirmed, removal, bike) ?: return
        val sending = form.removal != null
        event(
            when {
                !sending -> "upload_continue_click"
                !removal && status.state != "ready" -> "upload_retry_click"
                else -> "upload_confirm_click"
            },
            "preview",
        )
        val started = SystemClock.elapsedRealtime()
        act {
            try {
                if (sending) {
                    status = Status("submitting")
                    step = Step.Upload
                }
                val next = api.submit(token, item.id, form)
                currentCoroutineContext().ensureActive()
                if (next.preparation != null && before.preparation == null)
                    event("upload_dialog_open", "preview")
                status = next
                step =
                    if (next.preparation != null || next.state == "ready") Step.Finish
                    else Step.Upload
            } catch (e: Exception) {
                currentCoroutineContext().ensureActive()
                event("upload_request_failed", "preview")
                if (!sending || (e is ApiError && e.status in listOf(400, 401, 403, 404, 422))) {
                    status = before
                    step = Step.Finish
                    throw e
                }
                // A submission might have succeeded. Recover by GET only.
                status = Status("submitting")
                pollError = true
            } finally {
                if (
                    currentCoroutineContext().isActive &&
                        SystemClock.elapsedRealtime() - started >= 10_000
                )
                    event("upload_request_slow", "preview")
            }
        }
    }

    suspend fun poll() {
        val item = preview ?: return
        val token = account?.token ?: return
        var checks = 0
        while (status.polling && preview === item) {
            delay(pollInterval(checks++))
            val started = SystemClock.elapsedRealtime()
            try {
                val next = api.status(token, item.id)
                currentCoroutineContext().ensureActive()
                if (preview !== item) return
                status = next
                step =
                    if (next.preparation != null || next.state == "ready") Step.Finish
                    else Step.Upload
                pollError = false
            } catch (e: Exception) {
                currentCoroutineContext().ensureActive()
                if (!pollError) event("upload_poll_interrupted", "preview")
                pollError = true
                if (e is ApiError && e.status in setOf(401, 403, 404)) {
                    resetPreview()
                    fail(e)
                    return
                }
            } finally {
                if (
                    currentCoroutineContext().isActive &&
                        SystemClock.elapsedRealtime() - started >= 10_000
                )
                    event("upload_poll_slow", "preview")
            }
        }
    }

    fun capture() {
        val item = preview ?: return
        val token = account?.token ?: return
        if (photoBusy) return
        photoBusy = true
        galleryFailed = false
        event("photo_capture_started", "preview")
        capturing = viewModelScope.launch {
            var remaining = 64 * 1024 * 1024 - photos.values.sumOf { it.bytes.size }
            var transferFailed = false
            try {
                val list = api.photos(token, item.id)
                manifest = list
                for (ref in list.items.take(80)) {
                    if (ref in photos) continue
                    ensureActive()
                    try {
                        val photo = api.photo(token, item.id, ref.key, remaining)
                        val info = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                        BitmapFactory.decodeByteArray(photo.bytes, 0, photo.bytes.size, info)
                        require(info.outWidth > 0 && info.outHeight > 0)
                        photos = photos + (ref to photo)
                        remaining -= photo.bytes.size
                    } catch (e: Exception) {
                        ensureActive()
                        if (e is ApiError && e.status == 401) throw e
                        transferFailed = true
                    }
                }
                galleryFailed =
                    transferFailed ||
                        !list.complete ||
                        list.expected == null ||
                        list.expected != list.items.size ||
                        list.items.any { it !in photos }
            } catch (e: Exception) {
                ensureActive()
                if (e is ApiError && e.status == 401) {
                    fail(e)
                    return@launch
                }
                galleryFailed = true
            } finally {
                if (preview === item) {
                    photoBusy = false
                    if (transferFailed) event("photo_download_failed", "preview")
                    if (galleryFailed) event("photo_capture_failed", "preview")
                }
            }
        }
    }

    private fun zip(stream: OutputStream, album: Map<PhotoRef, Photo>, complete: Boolean) {
        ZipOutputStream(stream).use { out ->
            out.setLevel(0)
            out.putNextEntry(ZipEntry("README.txt"))
            val note =
                if (complete) "Check every photo before deleting an activity."
                else "Incomplete backup. Keep the originals."
            out.write(
                "Stitch photo backup\n$note\nVideos are excluded. Add photos manually in Strava."
                    .toByteArray()
            )
            out.closeEntry()
            album.entries.forEachIndexed { i, (ref, photo) ->
                out.putNextEntry(ZipEntry("part-${ref.source}/photo-${i+1}.${photo.ext}"))
                out.write(photo.bytes)
                out.closeEntry()
            }
        }
    }

    fun save(uri: Uri?) {
        val file = output ?: return
        output = null
        if (uri == null || busy) return
        if (uri.scheme != "content") {
            error = "Choose a writable document."
            return
        }
        val item = preview
        val token = account?.token
        val album = photos
        val complete = !galleryFailed && !photoBusy
        val result = merged
        if (file == Save.Backup) event("backup_click", "preview")
        if (file == Save.Photos) event("photo_zip_started", "preview")
        act {
            try {
                withContext(Dispatchers.IO) {
                    val stream = writing {
                        DeviceOutput(resolver.openOutputStream(uri, "wt") ?: throw IOException())
                    }
                    stream.use {
                        when (file) {
                            Save.Local -> requireNotNull(result).writeTo(it)
                            Save.Photos -> zip(it, album, complete)
                            Save.Sample -> api.download(null, null, false, it)
                            else ->
                                api.download(
                                    requireNotNull(token),
                                    requireNotNull(item).id,
                                    file == Save.Backup,
                                    it,
                                )
                        }
                    }
                }
                if (file == Save.Backup) activitySaved = true
                if (file == Save.Photos) photosSaved = complete
                message =
                    if (file in setOf(Save.Sample, Save.Local)) "Saved. Your GPX is ready."
                    else "Saved. Open the file to check it before deleting anything."
            } catch (e: Exception) {
                currentCoroutineContext().ensureActive()
                if (file == Save.Backup) event("backup_download_failed", "preview")
                if (file == Save.Photos) event("photo_zip_failed", "preview")
                if (
                    file in setOf(Save.Backup, Save.Photos) &&
                        e is StorageError &&
                        !storageFailureReported
                ) {
                    storageFailureReported = true
                    event("backup_storage_failed", "preview")
                }
                if (e is ApiError) throw e
                error =
                    "Couldn’t save the file. Check your connection and available space, then try again."
            }
        }
    }

    fun openFiles(show: Boolean) {
        local = show
        localFiles = emptyList()
        merged = null
        error = null
        message = null
    }

    fun files(value: List<Uri>) {
        merged = null
        message = null
        localFiles = value.distinct().filter { it.scheme == "content" }
        error =
            if (localFiles.size != value.size) "Select each file once using the file picker."
            else null
        if (error != null) localFiles = emptyList()
    }

    fun sport(value: String) {
        sport = value
        merged = null
        error = null
        message = null
    }

    fun combine() = act {
        val selected = localFiles
        val chosenSport = sport
        merged =
            withContext(Dispatchers.IO) {
                LocalGpx.combine(
                    selected.map { uri ->
                        { resolver.openInputStream(uri) ?: throw IOException() }
                    },
                    chosenSport,
                )
            }
    }
}

// Keep network failures distinct from device write failures in the health report.
class StorageError : IOException()

private inline fun <T> writing(block: () -> T): T =
    try {
        block()
    } catch (_: IOException) {
        throw StorageError()
    } catch (_: SecurityException) {
        throw StorageError()
    }

class DeviceOutput(private val destination: OutputStream) : OutputStream() {
    override fun write(b: Int) = writing { destination.write(b) }

    override fun write(buffer: ByteArray, start: Int, length: Int) = writing {
        destination.write(buffer, start, length)
    }

    override fun flush() = writing { destination.flush() }

    override fun close() = writing { destination.close() }
}
