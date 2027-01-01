import Foundation

/// Private responses stay in memory. Credentials belong only to the fixed Stitch origin.
private final class RejectRedirects: NSObject, URLSessionTaskDelegate {
    func urlSession(
        _ session: URLSession, task: URLSessionTask,
        willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
        completionHandler: @escaping (URLRequest?) -> Void
    ) { completionHandler(nil) }
}

struct StitchAPI {
    static let origin = URL(string: "https://stravastitch.com")!
    static let base = origin.appending(path: "mobile/v1")
    private static let connection: URLSession = {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.urlCache = nil
        configuration.httpCookieStorage = nil
        configuration.urlCredentialStorage = nil
        configuration.httpShouldSetCookies = false
        configuration.timeoutIntervalForRequest = 45
        return URLSession(configuration: configuration, delegate: RejectRedirects(), delegateQueue: nil)
    }()

    typealias Transport = @Sendable (URLRequest) async throws -> (Data, URLResponse)
    let session: Session?
    let excluded: Bool
    var transport: Transport = { try await connection.data(for: $0) }
    var onRenewal: (@MainActor @Sendable (Session) -> Void)?
    private struct Problem: Decodable { let error: String }

    func request(
        _ path: String, payload: Data? = nil, privateCall: Bool = true,
        page: Int? = nil
    ) throws -> URLRequest {
        let publicFile = path == "example/download" || path == "recent-stitch"
        guard !publicFile || !privateCall,
            path.split(separator: "/", omittingEmptySubsequences: false).allSatisfy({
                !$0.isEmpty
                    && $0.utf8.allSatisfy { byte in
                        (48...57).contains(byte) || (65...90).contains(byte) || (97...122).contains(byte)
                            || byte == 45 || byte == 95
                    }
            })
        else { throw StitchError("Invalid Stitch request.") }
        var url = (publicFile ? Self.origin : Self.base).appending(path: path)
        if let page { url.append(queryItems: [URLQueryItem(name: "page", value: String(page))]) }
        var req = URLRequest(url: url)
        req.setValue("ios", forHTTPHeaderField: "X-Stitch-Platform")
        req.setValue("Stitch/1.0 (iPhone; Mobile)", forHTTPHeaderField: "User-Agent")
        if excluded { req.setValue("1", forHTTPHeaderField: "DNT") }
        if privateCall {
            guard let session, session.valid else {
                throw StitchError("Connect Strava to continue.", status: 401)
            }
            req.setValue("Bearer " + session.token, forHTTPHeaderField: "Authorization")
        }
        if let payload {
            req.httpMethod = "POST"
            req.httpBody = payload
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.timeoutInterval = 300
        }
        return req
    }

    private func perform(_ req: URLRequest) async throws -> (Data, HTTPURLResponse) {
        let (data, response) = try await transport(req)
        guard let http = response as? HTTPURLResponse else { throw StitchError("Couldn’t reach Stitch.") }
        guard (200..<300).contains(http.statusCode) else {
            let error = try? JSONDecoder().decode(Problem.self, from: data)
            throw StitchError(
                error?.error ?? "Stitch couldn’t complete this request.", status: http.statusCode)
        }
        if let session, req.value(forHTTPHeaderField: "Authorization") != nil,
            let header = http.value(forHTTPHeaderField: "X-Stitch-Session-Expires"),
            let expiry = Int64(header), Double(expiry) > session.expires,
            Double(expiry) <= Date().timeIntervalSince1970 * 1000 + 91 * 86_400_000
        {
            await onRenewal?(Session(token: session.token, expires: Double(expiry)))
        }
        return (data, http)
    }

    private func decode<T: Decodable>(_ req: URLRequest) async throws -> T {
        let (data, _) = try await perform(req)
        return try JSONDecoder().decode(T.self, from: data)
    }
    func exchange(_ code: String, verifier: String) async throws -> Session {
        let body = try JSONEncoder().encode(["code": code, "verifier": verifier])
        return try await decode(request("token", payload: body, privateCall: false))
    }
    func bikeTicket(_ id: String, signIn: SignIn, title: String, description: String) async throws -> String {
        struct Ticket: Decodable { let ticket: String }
        let body = try JSONEncoder().encode([
            "state": signIn.state, "challenge": signIn.challenge, "title": title, "description": description,
        ])
        let result: Ticket = try await decode(request("previews/\(id)/bike-access", payload: body))
        return result.ticket
    }
    func bikes(_ id: String, code: String, verifier: String) async throws -> BikePicker? {
        struct Result: Decodable { let bikes: BikePicker? }
        let body = try JSONEncoder().encode(["code": code, "verifier": verifier])
        let result: Result = try await decode(request("previews/\(id)/bikes", payload: body))
        return result.bikes
    }
    func workspace(page: Int) async throws -> Workspace {
        try await decode(request("workspace", page: page))
    }
    func preview(_ activities: [Activity]) async throws -> Preview {
        let body = try JSONEncoder().encode(["activities": activities.map { String($0.id) }])
        return try await decode(request("previews", payload: body))
    }
    func resume(_ id: String) async throws -> Preview { try await decode(request("previews/" + id)) }
    func upload(_ id: String, _ upload: Upload) async throws -> Status {
        let data = try JSONEncoder().encode(upload)
        return try await decode(request("previews/\(id)/upload", payload: data))
    }
    func status(_ id: String) async throws -> Status {
        try await decode(request("previews/\(id)/status"))
    }
    func archive(_ id: String, format: String) async throws -> Data {
        let backup = format == "zip"
        let path = "previews/\(id)/" + (backup ? "backup" : "download")
        let (data, response) = try await perform(request(path))
        guard !data.isEmpty, !["text/html", "application/json"].contains(response.mimeType ?? ""),
            !backup || data.starts(with: [80, 75])
        else { throw StitchError("The download was incomplete. Please try again.") }
        return data
    }
    func photos(_ id: String) async throws -> PhotoManifest {
        try await decode(request("previews/\(id)/photos"))
    }
    func photo(_ id: String, key: String) async throws -> Data {
        let (data, response) = try await perform(request("previews/\(id)/photos/\(key)"))
        guard data.count <= 10 * 1024 * 1024, !data.isEmpty,
            ["image/png", "image/jpeg", "image/webp"].contains(response.mimeType ?? "")
        else {
            throw StitchError("Couldn’t save this photo.")
        }
        return data
    }
    func signOut(disconnect: Bool) async throws {
        struct Result: Decodable { let ok: Bool }
        let body = try JSONEncoder().encode(disconnect ? ["confirm": "disconnect"] : [String: String]())
        let result: Result = try await decode(request(disconnect ? "disconnect" : "logout", payload: body))
        guard result.ok else { throw StitchError("Please try again.") }
    }
    func recent() async throws -> String? {
        struct Notice: Decodable { let minutesAgo: Int }
        let notice: Notice? = try await decode(request("recent-stitch", privateCall: false))
        guard let n = notice?.minutesAgo, (0..<1440).contains(n) else { return nil }
        if n == 0 { return "Just now" }
        let value = n < 60 ? n : n / 60
        return "\(value) " + (n < 60 ? "minute" : "hour") + (value == 1 ? "" : "s") + " ago"
    }
    func example() async throws -> Data {
        let (data, _) = try await perform(request("example/download", privateCall: false))
        guard data.starts(with: Data("<?xml".utf8)) else {
            throw StitchError("Couldn’t download the sample.")
        }
        return data
    }

    enum Page: String, Encodable { case home, workspace, preview, files, example }
    enum Placement: String, Encodable { case example, home, preview, header, footer, unknown }
    enum Event: String, Encodable {
        case page_view, connect_click, example_click, example_choose_click, example_review_click,
            example_finish_click
        case guide_click, video_click, preview_click, view_on_strava_click
        case selection_first, selection_pair, selection_overlap, selection_sport, selection_empty_search
        case upload_continue_click, upload_confirm_click, upload_retry_click, upload_dialog_open,
            upload_dialog_dismiss
        case upload_request_failed, upload_poll_interrupted, upload_poll_slow, upload_request_slow
        case backup_click, backup_download_failed, photo_capture_started, photo_capture_failed,
            photo_download_failed
        case photo_zip_started, photo_zip_failed, backup_storage_failed
    }
    func track(_ event: Event, page: Page, placement: Placement) {
        guard !excluded else { return }
        let point = ["event": event.rawValue, "page": page.rawValue, "placement": placement.rawValue]
        guard let payload = try? JSONEncoder().encode(point),
            let req = try? request("analytics", payload: payload, privateCall: false)
        else { return }
        Task { _ = try? await transport(req) }
    }
}
