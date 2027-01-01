import SwiftUI

@MainActor
final class StitchModel: ObservableObject {
    enum Screen: Hashable { case choose, sample, review, finish, files, upload, result }
    var path: [Screen] {
        switch screen {
        case .choose: return []
        case .files: return [.files]
        case .sample: return [.sample]
        case .result: return [.sample, .result]
        case .review: return demo ? [.sample, .review] : [.review]
        case .finish: return [.review, .finish]
        case .upload: return [.upload]
        }
    }
    @Published private(set) var mergingSample = false
    private var backgrounded = false
    private var checks = 0
    private var interrupted = false

    var activities: [Activity] {
        demo ? Array(Preview.demo.activities.reversed()) : workspace?.activities ?? []
    }
    @Published var screen = Screen.choose
    @Published var workspace: Workspace?
    @Published var chosen: [Activity] = []
    @Published var preview = Preview.demo
    @Published var status = Preview.demo.status
    @Published var title = Preview.demo.title
    @Published var story = Preview.demo.description
    @Published private(set) var bikes: BikePicker?
    @Published var bike: String?
    @Published private(set) var bikeNotice: String?
    @Published var reviewed = false
    @Published var confirmed = false
    @Published var showRemoval = false
    @Published var showBackup = false
    @Published var photos: PhotoCollection?
    @Published var busy = false
    @Published var sending = false
    @Published var problem: String?
    @Published var statusMessage: String?
    @Published var file: ExportFile?
    #if DEBUG || targetEnvironment(simulator)
        static let defaultExclusion = true
    #else
        static let defaultExclusion = false
    #endif
    @Published var excluded =
        UserDefaults.standard.object(forKey: "excludeAnalytics") as? Bool ?? StitchModel.defaultExclusion
    {
        didSet { UserDefaults.standard.set(excluded, forKey: "excludeAnalytics") }
    }
    @Published private(set) var session: Session?
    private var counted: Set<StitchAPI.Event> = []
    private var generation = 0
    private var countedStorageFailure = false
    private let browser = SystemSignIn()
    let testing =
        ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] != nil
        || ProcessInfo.processInfo.arguments.contains("-excludeAnalytics")
    private var monitor: Task<Void, Never>?
    private let transport: StitchAPI.Transport?
    private let delay: @Sendable (Int) async throws -> Void

    init(
        session: Session? = nil, transport: StitchAPI.Transport? = nil,
        delay: @escaping @Sendable (Int) async throws -> Void = { try await Task.sleep(for: .seconds($0)) }
    ) {
        self.session = session
        self.transport = transport
        self.delay = delay
    }

    var demo: Bool { session == nil }
    var nextExpiry: Double? {
        guard let session else { return nil }
        return preview.id == Preview.demo.id ? session.expires : min(session.expires, preview.expires)
    }
    var api: StitchAPI {
        var api = StitchAPI(session: session, excluded: excluded || testing)
        if let transport { api.transport = transport }
        api.onRenewal = { [weak self] next in
            guard let self, let active = self.session, active.token == next.token,
                active.valid, next.expires > active.expires else { return }
            if !self.testing { try? SessionKeychain.store(next) }
            self.session = next
        }
        return api
    }
    var page: StitchAPI.Page {
        if screen == .files { return .files }
        if demo { return screen == .choose ? .home : .example }
        return screen == .choose ? .workspace : .preview
    }

    func start() async {
        guard !testing else { return }
        session = SessionKeychain.load()
        if session != nil {
            chosen = []
            await refresh()
        }
        track(.page_view)
    }

    func track(_ event: StitchAPI.Event, _ placement: StitchAPI.Placement = .unknown) {
        guard !mergingSample else { return }
        api.track(event, page: page, placement: placement)
    }
    func once(_ event: StitchAPI.Event) {
        guard !demo, counted.insert(event).inserted else { return }
        track(event)
    }

    func storageFailure() {
        guard !demo, !countedStorageFailure else { return }
        countedStorageFailure = true
        track(.backup_storage_failed, .preview)
    }

    private func reset() {
        generation += 1
        mergingSample = false
        monitor?.cancel()
        if !testing { SessionKeychain.clear() }
        session = nil
        workspace = nil
        screen = .choose
        problem = nil
        file = nil
        showRemoval = false
        showBackup = false
        sending = false
        busy = false
        apply(.demo)
        chosen = []
        counted.removeAll()
    }
    private func receive(_ error: Error) {
        if (error as? StitchError)?.status == 401 {
            reset()
            problem = "Your connection expired. Connect Strava to continue."
        } else if !(error is CancellationError) {
            problem =
                (error as? StitchError)?.errorDescription
                ?? "Couldn’t reach Stitch. Check your connection and try again."
        }
    }

    func connect(_ placement: StitchAPI.Placement) async {
        guard !busy && !sending else { return }
        busy = true
        problem = nil
        defer { busy = false }
        track(.connect_click, placement)
        do {
            let request = try SignIn(excluded: api.excluded, source: placement.rawValue)
            let code = try await browser.start(request)
            let next = try await api.exchange(code, verifier: request.verifier)
            guard next.valid else { throw StitchError("The connection expired. Please try again.") }
            reset()
            if !testing { try SessionKeychain.store(next) }
            session = next
            chosen = []
            await refresh()
            track(.page_view)
        } catch { receive(error) }
    }

    private func applyBikes(_ picker: BikePicker?) {
        bikes = picker
        bike = picker?.access == "available" ? picker?.selected : nil
        bikeNotice = nil
    }

    func chooseBike() async {
        guard !demo, screen == .finish, preview.canUpload, bikes?.access == "request",
            !busy, !sending else { return }
        let id = preview.id
        busy = true
        defer { busy = false }
        do {
            var signIn = try SignIn(excluded: api.excluded, source: "preview")
            let ticket = try await api.bikeTicket(id, signIn: signIn, title: title, description: story)
            guard preview.id == id else { return }
            try signIn.addBikeTicket(ticket)
            let code = try await browser.start(signIn)
            guard preview.id == id else { return }
            let picker = try await api.bikes(id, code: code, verifier: signIn.verifier)
            guard preview.id == id else { return }
            applyBikes(picker)
            if picker == nil { bikeNotice = "No other bikes available." }
            if picker?.access == "request" { bikeNotice = "Bike access skipped. You can still upload." }
        } catch {
            guard preview.id == id, !(error is CancellationError) else { return }
            bikeNotice = "Bike list unavailable. You can still upload with the automatic choice."
        }
    }

    func signOut(disconnect: Bool) async {
        guard !busy && !sending else { return }
        busy = true
        defer { busy = false }
        do {
            try await api.signOut(disconnect: disconnect)
            reset()
            track(.page_view)
        } catch {
            if disconnect {
                receive(error)
            } else {
                reset()
                problem = "Signed out on this device. Couldn’t reach Stitch to revoke the server session."
            }
        }
    }
    func refresh(_ pageNumber: Int = 1) async {
        guard !busy && !demo else { return }
        let current = generation
        busy = true
        defer { busy = false }
        problem = nil
        do {
            let result = try await api.workspace(page: pageNumber)
            guard generation == current else { return }
            workspace = result
            // Preserve selections on other pages. Drop any changed or newly unavailable rows.
            let currentPage = Dictionary(
                result.activities.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
            let previous = chosen.map { currentPage[$0.id] ?? $0 }.sorted {
                ($0.date ?? .distantPast) < ($1.date ?? .distantPast)
            }
            chosen = previous.reduce(into: []) { items, item in
                if item.blocked(by: items) == nil { items.append(item) }
            }
            counted.removeAll()
        } catch { if generation == current { receive(error) } }
    }

    func toggle(_ activity: Activity) {
        guard !busy && !sending && !mergingSample && (!demo || screen == .sample) else { return }
        if let reason = activity.blocked(by: chosen, demo: demo) {
            switch reason {
            case .overlap: once(.selection_overlap)
            case .sport: once(.selection_sport)
            default: break
            }
            return
        }
        if let i = chosen.firstIndex(where: { $0.id == activity.id }) {
            chosen.remove(at: i)
        } else {
            chosen.append(activity)
            chosen.sort { ($0.date ?? .distantPast) < ($1.date ?? .distantPast) }
            if chosen.count == 1 { once(.selection_first) }
            if chosen.count == 2 { once(.selection_pair) }
        }
    }

    func open(_ next: Screen) {
        guard !busy && !sending && !mergingSample else { return }
        if demo {
            if next == .finish || next == .upload || next == .result { return }
            if next == .review && !selectedExample { return }
            if next == .choose { chosen = [] }
        } else if next == .sample || next == .result
            || ((next == .review || next == .finish) && preview.id == Preview.demo.id)
        {
            return
        }
        let previous = page
        problem = nil
        if next == .choose {
            monitor?.cancel()
            if !demo && screen != .files { Task { await refresh(workspace?.page ?? 1) } }
        }
        screen = next
        if previous != page { track(.page_view) }
    }

    func startSample() {
        guard demo, !busy, screen == .choose || screen == .result else { return }
        if screen == .choose { track(.example_click, .home) } else { track(.example_choose_click, .example) }
        apply(.demo)
        chosen = []
        open(.sample)
    }

    var selectedExample: Bool { chosen.map(\.id) == Preview.demo.activities.map(\.id) }
    var validTitle: Bool {
        !title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && title.utf16.count <= 100
    }

    /// The illustrated pair is precomputed. This path never creates a server preview or upload.
    func mergeSample() async {
        guard demo, screen == .review, selectedExample, preview.id == Preview.demo.id, !busy, !mergingSample
        else { return }
        track(.example_finish_click, .example)
        mergingSample = true
        defer { mergingSample = false }
        do { try await delay(1) } catch { return }
        guard !Task.isCancelled, demo, screen == .review, selectedExample else { return }
        screen = .result
    }

    func prepareRetry() {
        guard !demo, screen == .upload, status.state.canSubmit, !busy, !sending else { return }
        reviewed = false
        confirmed = false
        showRemoval = false
        screen = .finish
    }
    func finishUpload() {
        guard !demo, screen == .upload, !sending, !busy else { return }
        if status.state == .complete {
            chosen.removeAll { item in preview.activities.contains { $0.id == item.id } }
        }
        open(.choose)
    }

    func background() {
        backgrounded = true
        monitor?.cancel()
    }

    func resume() {
        expireIfNeeded()
        guard backgrounded else { return }
        backgrounded = false
        if !demo && status.state.waiting && screen == .upload && !sending { poll(immediate: true) }
    }

    private func apply(_ result: Preview) {
        checks = 0
        interrupted = false
        monitor?.cancel()
        preview = result
        status = result.status
        statusMessage = nil
        title = result.title
        story = result.description
        applyBikes(result.bikes)
        confirmed = false
        reviewed = false
        if photos?.id != result.id { photos = nil }
        countedStorageFailure = false
    }

    func review(recent: String? = nil) async {
        if demo {
            guard screen == .sample, selectedExample, !busy else { return }
            track(.example_review_click, .example)
            open(.review)
            return
        }
        guard !busy && !sending else { return }
        busy = true
        problem = nil
        defer { busy = false }
        do {
            let current = generation
            let result: Preview
            if let recent {
                result = try await api.resume(recent)
            } else {
                guard (2...8).contains(chosen.count) else { return }
                track(.preview_click, .home)
                result = try await api.preview(chosen)
            }
            guard current == generation else { return }
            apply(result)
            screen = result.state == .ready ? .review : .upload
            track(.page_view)
            if status.state.waiting { poll() }
        } catch { receive(error) }
    }

    func expireIfNeeded() {
        let now = Date().timeIntervalSince1970 * 1000
        guard let session else { return }
        if now >= session.expires {
            reset()
            problem = "Your connection expired. Connect Strava to continue."
        } else if preview.id != Preview.demo.id && preview.expires <= now {
            apply(.demo)
            file = nil
            sending = false
            showRemoval = false
            showBackup = false
            if screen == .review || screen == .finish || screen == .upload {
                screen = .choose
                problem = "This preview has expired. Choose your activities again."
            }
        }
    }

    func upload(removed: Bool = false) async {
        guard !demo, preview.canUpload, preview.id != Preview.demo.id, !busy, !sending,
            removed == showRemoval, !removed || status.preparation != nil,
            let request = Upload(
                title: title, description: story, reviewed: reviewed, confirmed: confirmed,
                removed: removed || status.removalConfirmed == true, state: status.state, bike: bike)
        else { return }
        let id = preview.id
        let submitting = status.removalConfirmed == true || removed
        track(
            removed
                ? .upload_confirm_click
                : !submitting
                    ? .upload_continue_click
                    : status.state != .ready ? .upload_retry_click : .upload_confirm_click, .preview)
        sending = true
        if submitting {
            showRemoval = false
            screen = .upload
        }
        checks = 0
        interrupted = false
        statusMessage = nil
        problem = nil
        let start = Date()
        defer {
            if Date().timeIntervalSince(start) >= 10 { track(.upload_request_slow, .preview) }
            sending = false
        }
        do {
            let next = try await api.upload(id, request)
            guard preview.id == id else { return }
            status = next
            if let name = next.title { title = name }
            if next.preparation != nil {
                screen = .finish
                if !removed { track(.upload_dialog_open, .preview) }
                showRemoval = true
            } else {
                showRemoval = false
            }
            if next.state != .ready && next.preparation == nil { screen = .upload }
            if next.state == .ready && submitting && next.preparation == nil { screen = .finish }
            if next.state.waiting { poll() }
        } catch {
            guard preview.id == id else { return }
            track(.upload_request_failed, .preview)
            if let failure = error as? StitchError, let code = failure.status, [401, 403, 404].contains(code)
            {
                showRemoval = false
                status = Status(state: .unknown)
                screen = .upload
                receive(error)
            } else if submitting {
                showRemoval = false
                status = Status(state: .submitting)
                statusMessage = "Checking whether the upload went through…"
                poll()
            } else {
                receive(error)
            }
        }
    }

    func dismissRemoval() {
        guard !sending else { return }
        track(.upload_dialog_dismiss, .preview)
        showRemoval = false
    }

    private func poll(immediate: Bool = false) {
        guard !demo, !backgrounded else { return }
        let id = preview.id
        let wait = delay
        monitor?.cancel()
        monitor = Task { [weak self] in
            var fetchNow = immediate
            while !Task.isCancelled {
                if !fetchNow {
                    guard let count = self?.checks else { return }
                    do { try await wait(Phase.pollSeconds(count)) } catch { break }
                }
                fetchNow = false
                guard let self, !Task.isCancelled, self.preview.id == id, self.status.state.waiting else {
                    return
                }
                let start = Date()
                self.checks += 1
                do {
                    let next = try await self.api.status(id)
                    guard !Task.isCancelled, self.preview.id == id else { return }
                    self.status = next
                    if let name = next.title { self.title = name }
                    self.statusMessage = nil
                    self.interrupted = false
                } catch {
                    guard !Task.isCancelled else { return }
                    if !self.interrupted { self.track(.upload_poll_interrupted, .preview) }
                    if let failure = error as? StitchError, let code = failure.status,
                        [401, 403, 404].contains(code)
                    {
                        self.status = Status(state: .unknown)
                        self.receive(error)
                        return
                    }
                    self.interrupted = true
                    self.statusMessage = "Couldn’t reach Strava. We’ll try again automatically."
                }
                if Date().timeIntervalSince(start) >= 10 { self.track(.upload_poll_slow, .preview) }
                if !self.status.state.waiting {
                    if self.status.state == .ready { self.screen = .finish }
                    return
                }
            }
        }
    }

    func download(_ format: String) async {
        guard !busy, !sending, demo || preview.id != Preview.demo.id else { return }
        busy = true
        defer { busy = false }
        let id = preview.id
        let backup = format == "zip"
        if backup { track(.backup_click, .preview) }
        do {
            let data = try await demo ? api.example() : api.archive(id, format: format)
            guard preview.id == id else { return }
            file = ExportFile(
                data,
                name: demo
                    ? "stitch-example.gpx" : backup ? "stitch-backup.zip" : "stitched-activity." + format)
        } catch {
            if backup { track(.backup_download_failed, .preview) }
            receive(error)
        }
    }

    func capturePhotos(retry: Bool = false) async {
        let id = preview.id
        guard !demo, id != Preview.demo.id, photos?.loading != true,
            retry || photos?.attempted != true
        else { return }
        if photos == nil { photos = PhotoCollection(id: id) }
        photos?.loading = true
        photos?.attempted = true
        photos?.message = nil
        defer { if photos?.id == id { photos?.loading = false } }
        track(.photo_capture_started, .preview)
        do {
            let manifest = try await api.photos(id)
            guard photos?.id == id else { return }
            photos?.expected = manifest.expected
            var failed = false
            for item in manifest.items {
                try Task.checkCancellation()
                guard photos?.id == id else { return }
                if photos?.photos.contains(where: { $0.id == item.key }) == true { continue }
                guard let part = preview.activities.firstIndex(where: { $0.id == item.source }) else {
                    continue
                }
                do {
                    let data = try await api.photo(id, key: item.key)
                    guard photos?.id == id else { return }
                    if (photos?.bytes ?? 0) + data.count > 64 * 1024 * 1024 {
                        storageFailure()
                        break
                    }
                    guard let photo = PhotoCollection.Photo(key: item.key, part: part + 1, data: data) else {
                        failed = true
                        continue
                    }
                    photos?.photos.append(photo)
                } catch {
                    if (error as? StitchError)?.status == 401 { throw error }
                    failed = true
                }
            }
            try Task.checkCancellation()
            guard photos?.id == id else { return }
            if failed { track(.photo_download_failed, .preview) }
            photos?.complete =
                manifest.complete && manifest.expected == manifest.items.count
                && manifest.items.allSatisfy { item in
                    photos?.photos.contains(where: { $0.id == item.key }) == true
                }
            if photos?.complete != true {
                throw StitchError("Some photos couldn’t be saved or counted. Keep your originals.")
            }
        } catch {
            guard photos?.id == id else { return }
            if Task.isCancelled {
                photos?.attempted = false
                return
            }
            if (error as? StitchError)?.status == 401 {
                receive(error)
                return
            }
            track(.photo_capture_failed, .preview)
            photos?.message = "Some photos couldn’t be saved or counted. Keep your originals."
        }
    }

    func exportPhotos() async {
        guard let collection = photos, !busy else { return }
        busy = true
        defer { busy = false }
        track(.photo_zip_started, .preview)
        do {
            let data = try await Task.detached(priority: .userInitiated) { try collection.zip() }.value
            guard photos?.id == collection.id else { return }
            file = ExportFile(
                data, name: collection.complete ? "stitch-photos.zip" : "stitch-photos-incomplete.zip")
        } catch {
            track(.photo_zip_failed, .preview)
            problem = "Couldn’t prepare your photos. Keep the originals and try again."
        }
    }
}
