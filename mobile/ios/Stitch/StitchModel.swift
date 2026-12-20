import SwiftUI

@MainActor
final class StitchModel: ObservableObject {
    enum Screen: Hashable { case choose, review, finish, files }
    @Published var screen = Screen.choose
    @Published var workspace: Workspace?
    @Published var chosen = Preview.demo.activities
    @Published var preview = Preview.demo
    @Published var status = Preview.demo.status
    @Published var title = Preview.demo.title
    @Published var story = Preview.demo.description
    @Published var reviewed = false
    @Published var confirmed = false
    @Published var showRemoval = false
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
        if session != nil { chosen = [] }
    }

    var demo: Bool { session == nil }
    var nextExpiry: Double? {
        guard let session else { return nil }
        return preview.id == Preview.demo.id ? session.expires : min(session.expires, preview.expires)
    }
    var api: StitchAPI {
        var api = StitchAPI(session: session, excluded: excluded || testing)
        if let transport { api.transport = transport }
        return api
    }
    var page: StitchAPI.Page {
        if screen == .files { return .files }
        if demo { return .home }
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
        monitor?.cancel()
        if !testing { SessionKeychain.clear() }
        session = nil
        workspace = nil
        screen = .choose
        problem = nil
        file = nil
        showRemoval = false
        sending = false
        busy = false
        apply(.demo)
        chosen = preview.activities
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
            chosen = []
            counted.removeAll()
        } catch { if generation == current { receive(error) } }
    }

    func toggle(_ activity: Activity) {
        if let reason = activity.blocked(by: chosen) {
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
        guard !busy && !sending else { return }
        if !demo && (next == .review || next == .finish) && preview.id == Preview.demo.id { return }
        let previous = page
        problem = nil
        if demo && next != .files {
            if next != .choose { chosen = Preview.demo.activities }
            track(
                next == .choose
                    ? .example_choose_click : next == .review ? .example_review_click : .example_finish_click,
                .example)
        }
        if next == .choose {
            monitor?.cancel()
            if !demo { Task { await refresh(workspace?.page ?? 1) } }
        }
        screen = next
        if previous != page { track(.page_view) }
    }

    private func apply(_ result: Preview) {
        monitor?.cancel()
        preview = result
        status = result.status
        statusMessage = nil
        title = result.title
        story = result.description
        confirmed = false
        reviewed = false
        if photos?.id != result.id { photos = nil }
        countedStorageFailure = false
    }

    func review(recent: String? = nil) async {
        if demo {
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
            screen = result.state == .ready ? .review : .finish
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
            if screen == .review || screen == .finish {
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
                removed: removed || status.removalConfirmed == true, state: status.state)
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
                if !showRemoval { track(.upload_dialog_open, .preview) }
                showRemoval = true
            } else {
                showRemoval = false
            }
            if next.state.waiting { poll() }
        } catch {
            guard preview.id == id else { return }
            track(.upload_request_failed, .preview)
            if let failure = error as? StitchError, let code = failure.status, [401, 403, 404].contains(code)
            {
                showRemoval = false
                status = Status(state: .unknown)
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

    private func poll() {
        let id = preview.id
        let wait = delay
        monitor?.cancel()
        monitor = Task { [weak self] in
            var checks = 0
            var interrupted = false
            while !Task.isCancelled {
                do { try await wait(Phase.pollSeconds(checks)) } catch { break }
                guard let self, self.preview.id == id, self.status.state.waiting else { return }
                let start = Date()
                checks += 1
                do {
                    let next = try await self.api.status(id)
                    guard !Task.isCancelled, self.preview.id == id else { return }
                    self.status = next
                    if let name = next.title { self.title = name }
                    self.statusMessage = nil
                    interrupted = false
                } catch {
                    guard !Task.isCancelled else { return }
                    if !interrupted { self.track(.upload_poll_interrupted, .preview) }
                    if let failure = error as? StitchError, let code = failure.status,
                        [401, 403, 404].contains(code)
                    {
                        self.status = Status(state: .unknown)
                        self.receive(error)
                        return
                    }
                    interrupted = true
                    self.statusMessage = "Couldn’t reach Strava. We’ll try again automatically."
                }
                if Date().timeIntervalSince(start) >= 10 { self.track(.upload_poll_slow, .preview) }
                if !self.status.state.waiting { return }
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
