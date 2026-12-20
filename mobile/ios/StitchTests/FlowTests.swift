import XCTest

@testable import Stitch

@MainActor
final class FlowTests: XCTestCase {
    private let session = Session(token: String(repeating: "z", count: 43), expires: 4_102_444_800_000)

    func testPollingResumesWithoutAnotherPostAndCompletionClearsOnlyUploadedSelection() async throws {
        let server = SyntheticServer(state: "processing")
        let model = StitchModel(session: session, transport: { try await server.send($0) })
        await model.refresh()
        let activities = try XCTUnwrap(model.workspace).activities
        activities.forEach { model.toggle($0) }
        await model.review(recent: "synthetic")
        XCTAssertEqual(model.screen, .upload)
        XCTAssertEqual(model.status.state, .processing)
        model.background()
        try await Task.sleep(for: .milliseconds(20))
        let before = await server.reads
        XCTAssertEqual(before, 0)
        model.resume()
        for _ in 0..<100 where model.status.state.waiting { try await Task.sleep(for: .milliseconds(10)) }
        XCTAssertEqual(model.status.state, .complete)
        XCTAssertEqual(model.status.activityId, 9001)
        let after = await server.reads
        XCTAssertEqual(after, 1)
        model.finishUpload()
        XCTAssertEqual(model.screen, .choose)
        XCTAssertTrue(model.chosen.isEmpty)
    }

    func testAbandonedMonitorCannotMoveBackIntoPreview() async throws {
        let server = SyntheticServer(state: "processing")
        let model = StitchModel(
            session: session, transport: { try await server.send($0) },
            delay: { _ in try await Task.sleep(for: .milliseconds(30)) })
        await model.review(recent: "synthetic")
        model.finishUpload()
        try await Task.sleep(for: .milliseconds(85))
        XCTAssertEqual(model.screen, .choose)
        let reads = await server.reads
        XCTAssertEqual(reads, 0)
    }

    func testRetryRequiresFreshExplicitConsentAndCannotBeEnteredFromUnknown() async throws {
        let server = SyntheticServer(state: "failed")
        let model = StitchModel(session: session, transport: { try await server.send($0) })
        await model.review(recent: "synthetic")
        model.confirmed = true
        model.reviewed = true
        model.prepareRetry()
        XCTAssertEqual(model.path, [.review, .finish])
        XCTAssertFalse(model.confirmed)
        XCTAssertFalse(model.reviewed)
        await model.upload()
        model.screen = .upload
        model.status = Status(state: .unknown)
        model.prepareRetry()
        XCTAssertEqual(model.screen, .upload)
    }

    func testBackAndPaginationPreserveSelection() async throws {
        let server = SyntheticServer(state: "ready")
        let model = StitchModel(session: session, transport: { try await server.send($0) })
        await model.refresh()
        for activity in model.activities { model.toggle(activity) }
        let chosen = model.chosen.map(\.id)
        XCTAssertEqual(chosen, [1, 2])
        await model.refresh(2)
        XCTAssertEqual(model.chosen.map(\.id), chosen)
        XCTAssertTrue(model.activities.isEmpty)
        await model.review(recent: "synthetic")
        model.open(.choose)
        for _ in 0..<10 { await Task.yield() }
        XCTAssertEqual(model.chosen.map(\.id), chosen)
    }
}

private actor SyntheticServer {
    let state: String
    var reads = 0
    init(state: String) { self.state = state }
    func send(_ request: URLRequest) throws -> (Data, URLResponse) {
        XCTAssertEqual(request.httpMethod, "GET")
        XCTAssertEqual(request.value(forHTTPHeaderField: "DNT"), "1")
        let url = try XCTUnwrap(request.url)
        let data: Data
        switch url.lastPathComponent {
        case "synthetic":
            let file = try XCTUnwrap(Bundle.main.url(forResource: "preview", withExtension: "json"))
            var preview = try XCTUnwrap(
                JSONSerialization.jsonObject(with: Data(contentsOf: file)) as? [String: Any])
            preview["id"] = "synthetic"
            preview["state"] = state
            data = try JSONSerialization.data(withJSONObject: preview)
        case "workspace":
            if url.query == "page=2" {
                data = Data(
                    #"{"firstname":"Sample","page":2,"canUpload":true,"hasMore":false,"activities":[],"recent":[]}"#
                        .utf8)
            } else {
                let file = try XCTUnwrap(
                    Bundle(for: FlowTests.self).url(forResource: "workspace", withExtension: "json"))
                data = try Data(contentsOf: file)
            }
        case "status":
            reads += 1
            data = Data(#"{"state":"complete","activityId":9001}"#.utf8)
        default:
            XCTFail("Unexpected endpoint")
            throw URLError(.badURL)
        }
        return (data, HTTPURLResponse(url: url, statusCode: 200, httpVersion: nil, headerFields: nil)!)
    }
}
