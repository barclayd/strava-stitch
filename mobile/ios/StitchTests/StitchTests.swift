import CryptoKit
import UIKit
import XCTest

@testable import Stitch

private let session = Session(token: String(repeating: "s", count: 43), expires: 4_102_444_800_000)
private func activity(_ id: Int64, _ date: String, sport: String = "Ride", points: [[Double]] = [])
    -> Activity
{
    Activity(
        id: id, name: "Part \(id)", start: date, startUtc: date, sport: sport, elapsed: 60, distance: 100,
        moving: 59,
        elevation: 1, unavailable: nil, description: nil, coordinates: points)
}

final class StitchTests: XCTestCase {
    @MainActor
    func testRenewalOnlyExtendsTheCurrentPrivateSession() async throws {
        let now = Int64(Date().timeIntervalSince1970 * 1000)
        let initial = Session(token: session.token, expires: Double(now + 60_000))
        let next = now + 90 * 86_400_000
        let model = StitchModel(session: initial, transport: { request in
            let path = request.url!.lastPathComponent
            let payload = path == "recent-stitch" ? "null" : #"{"state":"processing","ok":true}"#
            let date = path == "status" ? next : next + 100
            return (Data(payload.utf8), HTTPURLResponse(
                url: request.url!, statusCode: 200, httpVersion: nil,
                headerFields: ["X-Stitch-Session-Expires": String(date)])!)
        })
        let api = model.api
        _ = try await api.recent()
        XCTAssertEqual(model.nextExpiry, initial.expires)
        _ = try await api.status("demo")
        XCTAssertEqual(model.nextExpiry, Double(next))
        XCTAssertEqual(model.session?.token, initial.token)
        api.onRenewal?(initial)
        api.onRenewal?(Session(token: String(repeating: "x", count: 43), expires: Double(next + 1)))
        XCTAssertEqual(model.nextExpiry, Double(next))
        await model.signOut(disconnect: false)
        _ = try await api.status("demo")
        XCTAssertNil(model.session)
    }

    func testWebsiteFixturesAndChronologicalOrdering() async throws {
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "workspace", withExtension: "json"))
        let workspace = try JSONDecoder().decode(Workspace.self, from: Data(contentsOf: url))
        XCTAssertEqual(workspace.activities.map(\.id), [2, 1])
        XCTAssertEqual(Preview.demo.activities.map(\.id), [1, 2])
        XCTAssertEqual(Preview.demo.joins.first?.seconds, 188)
        XCTAssertEqual(Preview.demo.pointCount, 280)
        XCTAssertEqual(km(Preview.demo.distance), "26.51")
        XCTAssertEqual(duration(Preview.demo.moving), "1:10:00")
        await MainActor.run {
            let model = StitchModel(session: session)
            for item in workspace.activities { model.toggle(item) }
            XCTAssertEqual(model.chosen.map(\.id), [1, 2])
            model.toggle(workspace.activities[0])
            XCTAssertEqual(model.chosen.map(\.id), [1])
        }
    }

    func testSelectionBlocksDifferentSportOverlapAndTouches() {
        let first = activity(1, "2026-01-01T10:00:00Z")
        XCTAssertNil(first.blocked(by: [first]))
        XCTAssertEqual(activity(2, "2026-01-01T12:01:00+02:00").blocked(by: [first]), .overlap(0))
        XCTAssertEqual(activity(2, "2026-01-01T09:59:30Z").blocked(by: [first]), .overlap(0))
        XCTAssertNil(activity(2, "2026-01-01T10:01:00.001Z").blocked(by: [first]))
        XCTAssertEqual(activity(2, "2026-01-01T10:02:00Z", sport: "VirtualRide").blocked(by: [first]), .sport)
        XCTAssertEqual(activity(2, "invalid").blocked(by: [first]), .invalid("Recording time unavailable."))
        let selected = (1...8).map { activity(Int64($0), "2026-01-01T0\($0):00:00Z") }
        XCTAssertEqual(
            first.blocked(by: selected.dropFirst().map { $0 } + [activity(9, "2026-01-01T09:00:00Z")]), .limit
        )
    }

    func testGeometrySkipsMalformedCoordinatesAndNeverJoinsGaps() {
        let map = RouteGeometry([
            activity(1, "", points: [[51, 179.99], [52, -179.99]]),
            activity(2, "", points: [[51.2, 179.99], [51.5, -179.99]]),
            activity(3, "", points: [[91, 0], [1, 2]]),
        ])
        XCTAssertEqual(map.segments.count, 2)
        XCTAssertLessThan(map.bounds.width, 0.001)
        XCTAssertTrue(RouteGeometry([activity(1, "")]).bounds.isNull)
    }

    func testSignInChallengeAndRestrictedCallback() throws {
        let grant = try SignIn(excluded: true, source: "header")
        XCTAssertEqual(grant.state.count, 43)
        XCTAssertEqual(grant.verifier.count, 43)
        XCTAssertNotEqual(grant.state, grant.verifier)
        XCTAssertNotEqual(grant.state, try SignIn(excluded: false, source: "preview").state)
        let digest = Data(SHA256.hash(data: Data(grant.verifier.utf8))).base64EncodedString()
            .replacingOccurrences(of: "=", with: "").replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "+", with: "-")
        let url = grant.url.absoluteString
        XCTAssertTrue(url.hasPrefix("https://stravastitch.com/mobile/v1/authorize?platform=ios&"))
        XCTAssertTrue(url.contains("challenge=" + digest))
        XCTAssertTrue(url.contains("analytics=0"))
        XCTAssertTrue(url.contains("source=header"))
        XCTAssertFalse(url.contains(grant.verifier))
        let nonce = String(repeating: "g", count: 43)
        let callback = "com.barksoft.stitch://auth/callback?state=\(grant.state)&code=\(nonce)"
        XCTAssertEqual(try grant.code(from: URL(string: callback)!), nonce)
        for invalid in [
            callback + "#trick", callback + "&state=again", callback + "&token=no",
            callback.replacingOccurrences(of: "auth/callback", with: "user@auth/callback"),
            callback.replacingOccurrences(of: "auth/callback", with: "auth:123/callback"),
            callback.replacingOccurrences(of: "auth/callback", with: "auth/callback/more"),
            callback.replacingOccurrences(of: "com.barksoft.stitch", with: "other"),
            callback.replacingOccurrences(of: grant.state, with: "mismatch"),
            callback.replacingOccurrences(of: nonce, with: "bad"),
            callback.replacingOccurrences(of: "&code=", with: "&error="),
        ] {
            XCTAssertThrowsError(try grant.code(from: URL(string: invalid)!))
        }
    }

    func testOptionalBikePermissionAndSelection() throws {
        var signIn = try SignIn(excluded: true, source: "preview")
        XCTAssertFalse(signIn.url.absoluteString.contains("bikes="))
        let cancelled = URL(string: "com.barksoft.stitch://auth/callback?state=\(signIn.state)&error=cancelled")!
        XCTAssertThrowsError(try signIn.code(from: cancelled)) { XCTAssertTrue($0 is CancellationError) }
        XCTAssertThrowsError(try signIn.addBikeTicket("bad&code=value"))
        let ticket = String(repeating: "t", count: 43)
        try signIn.addBikeTicket(ticket)
        XCTAssertTrue(signIn.url.absoluteString.hasSuffix("&bikes=" + ticket))
        XCTAssertFalse(signIn.url.absoluteString.contains(signIn.verifier))
        XCTAssertNil(Preview.demo.bikes)
        let data = Data(#"{"access":"available","options":[{"label":"Road","value":"choice"}],"selected":"choice"}"#.utf8)
        let picker = try JSONDecoder().decode(BikePicker.self, from: data)
        for removed in [false, true] {
            let upload = try XCTUnwrap(Upload(
                title: "Ride", description: "", reviewed: true, confirmed: true,
                removed: removed, state: .ready, bike: picker.selected))
            let json = try JSONSerialization.jsonObject(with: JSONEncoder().encode(upload)) as? [String: String]
            XCTAssertEqual(json?["bike"], "choice")
            XCTAssertEqual(json?["removal"], removed ? "removed" : nil)
        }
    }

    func testRequestsStayOnStitchAndAnalyticsAreAnonymous() throws {
        let api = StitchAPI(session: session, excluded: true)
        let request = try api.request("workspace", page: 2)
        XCTAssertEqual(request.url?.absoluteString, "https://stravastitch.com/mobile/v1/workspace?page=2")
        XCTAssertEqual(request.value(forHTTPHeaderField: "Authorization"), "Bearer " + session.token)
        XCTAssertEqual(request.value(forHTTPHeaderField: "X-Stitch-Platform"), "ios")
        XCTAssertEqual(request.value(forHTTPHeaderField: "DNT"), "1")
        for path in ["token", "analytics", "recent-stitch", "example/download"] {
            let publicRequest = try api.request(path, privateCall: false)
            XCTAssertNil(publicRequest.value(forHTTPHeaderField: "Authorization"))
        }
        for path in ["../analytics", "https://other.test", "/previews", "recent-stitch", "example/download"] {
            XCTAssertThrowsError(try api.request(path))
        }
        XCTAssertThrowsError(try StitchAPI(session: nil, excluded: false).request("workspace"))
        XCTAssertThrowsError(
            try StitchAPI(session: Session(token: session.token, expires: 0), excluded: false).request(
                "workspace"))
    }

    func testAnalyticsPayloadAndExclusion() async {
        let sent = expectation(description: "anonymous event")
        let blocked = expectation(description: "opted out")
        blocked.isInverted = true
        var api = StitchAPI(session: session, excluded: false)
        api.transport = { request in
            XCTAssertNil(request.value(forHTTPHeaderField: "Authorization"))
            XCTAssertEqual(request.url?.path, "/mobile/v1/analytics")
            let payload = try JSONDecoder().decode([String: String].self, from: request.httpBody ?? Data())
            XCTAssertEqual(
                payload, ["page": "preview", "placement": "preview", "event": "upload_retry_click"])
            sent.fulfill()
            return (Data(), URLResponse())
        }
        api.track(.upload_retry_click, page: .preview, placement: .preview)
        var disabled = StitchAPI(session: session, excluded: true)
        disabled.transport = { _ in
            blocked.fulfill()
            throw CancellationError()
        }
        disabled.track(.page_view, page: .workspace, placement: .home)
        await fulfillment(of: [sent, blocked], timeout: 0.2)
    }

    func testUploadOnlyAfterConsent() throws {
        XCTAssertNil(
            Upload(
                title: "A", description: "", reviewed: false, confirmed: true, removed: false, state: .ready))
        XCTAssertNil(
            Upload(
                title: "B", description: "", reviewed: true, confirmed: false, removed: true, state: .ready))
        XCTAssertNil(
            Upload(
                title: String(repeating: "😀", count: 51), description: "", reviewed: true, confirmed: true,
                removed: true, state: .ready))
        for phase in [Phase.submitting, .processing, .complete, .unknown] {
            XCTAssertNil(
                Upload(
                    title: "A", description: "", reviewed: true, confirmed: true, removed: true, state: phase)
            )
        }
        for phase in [Phase.ready, .failed, .duplicate] {
            let payload = try XCTUnwrap(
                Upload(
                    title: " A ", description: "B", reviewed: true, confirmed: true, removed: false,
                    state: phase))
            XCTAssertEqual(payload.title, "A")
            XCTAssertNil(payload.removal)
            XCTAssertEqual(payload.gaps, "reviewed")
            XCTAssertEqual(payload.confirm, "upload")
        }
        XCTAssertEqual(
            [0, 19, 20, 39, 40, 59, 60, 99].map(Phase.pollSeconds), [6, 6, 15, 15, 60, 60, 300, 300])
    }

    @MainActor
    func testLostUploadResponseOnlyRecoversByGet() async throws {
        let calls = Server()
        let model = StitchModel(
            session: session, transport: { try await calls.send($0) },
            delay: { _ in try await Task.sleep(for: .milliseconds(5)) })
        await model.review(recent: "synthetic")
        model.reviewed = true
        model.confirmed = true
        await model.upload(removed: true)
        XCTAssertFalse(model.showRemoval)
        await model.upload()
        XCTAssertTrue(model.showRemoval)
        await model.upload(removed: true)
        for _ in 0..<100 where model.status.state.waiting { try await Task.sleep(for: .milliseconds(10)) }
        XCTAssertEqual(model.status.state, .complete)
        XCTAssertEqual(model.status.activityId, 1234)
        await model.upload()
        let recorded = await calls.log
        XCTAssertEqual(
            recorded,
            ["GET synthetic", "POST upload", "POST upload", "GET status", "GET status", "GET status"])
    }

    @MainActor
    func testExplicitRetryRepeatsRemovalConfirmation() async throws {
        let model = StitchModel(
            session: session,
            transport: { request in
                let payload = try JSONDecoder().decode(
                    [String: String].self, from: request.httpBody ?? Data())
                XCTAssertEqual(payload["removal"], "removed")
                return (
                    Data(#"{"state":"complete","activityId":2134}"#.utf8),
                    HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!
                )
            })
        let file = try XCTUnwrap(Bundle.main.url(forResource: "preview", withExtension: "json"))
        var preview = try XCTUnwrap(
            JSONSerialization.jsonObject(with: Data(contentsOf: file)) as? [String: Any])
        preview["id"] = "synthetic"
        model.preview = try JSONDecoder().decode(
            Preview.self, from: JSONSerialization.data(withJSONObject: preview))
        model.status = Status(state: .failed, removalConfirmed: true)
        model.reviewed = true
        model.confirmed = true
        await model.upload()
        XCTAssertEqual(model.status.state, .complete)
    }

    @MainActor
    func testUnauthorizedResponseClearsPrivateState() async {
        let model = StitchModel(
            session: session,
            transport: { request in
                (
                    Data(),
                    HTTPURLResponse(url: request.url!, statusCode: 401, httpVersion: nil, headerFields: nil)!
                )
            })
        model.photos = PhotoCollection(id: "private")
        model.title = "Private"
        await model.refresh()
        XCTAssertTrue(model.demo)
        XCTAssertNil(model.photos)
        XCTAssertEqual(model.title, Preview.demo.title)
        XCTAssertEqual(model.screen, .choose)
    }

    @MainActor
    func testThumbnailAndIncompleteArchive() throws {
        let png = UIGraphicsImageRenderer(size: CGSize(width: 3, height: 3)).pngData { context in
            UIColor.green.setFill()
            context.fill(CGRect(x: 0, y: 0, width: 3, height: 3))
        }
        var photos = PhotoCollection(id: "synthetic")
        XCTAssertThrowsError(try photos.zip())
        XCTAssertNil(PhotoCollection.Photo(key: "bad", part: 1, data: Data([1, 2])))
        photos.photos = [try XCTUnwrap(PhotoCollection.Photo(key: "opaque", part: 1, data: png))]
        let zip = try photos.zip()
        XCTAssertTrue(zip.starts(with: [80, 75]))
        XCTAssertNotNil(zip.range(of: Data("part-1/photo-1.png".utf8)))
        XCTAssertNotNil(zip.range(of: Data("Incomplete photo backup".utf8)))
        XCTAssertNotNil(zip.range(of: Data("manifest.json".utf8)))
        XCTAssertNil(zip.range(of: Data("opaque".utf8)))
    }
}

private actor Server {
    var log: [String] = []
    func send(_ request: URLRequest) throws -> (Data, URLResponse) {
        let url = try XCTUnwrap(request.url)
        log.append((request.httpMethod ?? "") + " " + url.lastPathComponent)
        XCTAssertEqual(request.value(forHTTPHeaderField: "DNT"), "1")
        var code = 200
        let body: String
        switch log.count {
        case 1:
            let file = try XCTUnwrap(Bundle.main.url(forResource: "preview", withExtension: "json"))
            var preview = try XCTUnwrap(
                JSONSerialization.jsonObject(with: Data(contentsOf: file)) as? [String: Any])
            preview["id"] = "synthetic"
            body = String(decoding: try JSONSerialization.data(withJSONObject: preview), as: UTF8.self)
        case 2, 3:
            let payload = try JSONDecoder().decode([String: String].self, from: request.httpBody ?? Data())
            XCTAssertEqual(payload["removal"], log.count == 2 ? nil : "removed")
            if log.count == 3 { throw URLError(.timedOut) }
            body = #"{"state":"ready","preparation":"present"}"#
        case 4:
            code = 503
            body = "{}"
        case 5: body = #"{"state":"processing"}"#
        default: body = #"{"state":"complete","activityId":1234}"#
        }
        return (
            Data(body.utf8), HTTPURLResponse(url: url, statusCode: code, httpVersion: nil, headerFields: nil)!
        )
    }
}
