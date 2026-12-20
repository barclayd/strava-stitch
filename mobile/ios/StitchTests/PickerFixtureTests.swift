import XCTest

@testable import Stitch

final class PickerFixtureTests: XCTestCase {
    private func picker() throws -> Workspace {
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "picker", withExtension: "json"))
        return try JSONDecoder().decode(Workspace.self, from: Data(contentsOf: url))
    }

    @MainActor
    func testSampleStartsEmptyAndMergesOnlyTheIllustratedPairLocally() async throws {
        let model = StitchModel(
            transport: { _ in
                XCTFail("The bundled sample must not make a private API request")
                throw URLError(.badURL)
            },
            delay: { _ in })
        XCTAssertEqual(model.screen, .choose)
        XCTAssertTrue(model.chosen.isEmpty)
        model.startSample()
        XCTAssertEqual(model.screen, .sample)
        XCTAssertEqual(model.activities.map(\.id), [2, 1])
        model.toggle(model.activities[0])
        await model.review()
        XCTAssertEqual(model.screen, .sample)
        model.toggle(model.activities[1])
        XCTAssertEqual(model.chosen.map(\.id), [1, 2])
        model.toggle(model.activities[0])
        XCTAssertFalse(model.selectedExample)
        model.toggle(model.activities[0])
        await model.review()
        XCTAssertEqual(model.screen, .review)
        XCTAssertEqual(model.path, [.sample, .review])
        await model.mergeSample()
        XCTAssertEqual(model.screen, .result)
        XCTAssertEqual(model.preview.id, Preview.demo.id)
        XCTAssertNil(model.status.activityId)
        model.reviewed = true
        model.confirmed = true
        await model.upload()
        model.open(.upload)
        XCTAssertEqual(model.screen, .result)
        model.startSample()
        XCTAssertTrue(model.chosen.isEmpty)
        XCTAssertFalse(model.confirmed)
        XCTAssertFalse(model.reviewed)
        XCTAssertEqual(model.screen, .sample)
    }

    @MainActor
    func testSessionCannotStartOrSubmitASample() async {
        let model = StitchModel(
            session: Session(token: String(repeating: "s", count: 43), expires: 4_102_444_800_000),
            transport: { _ in
                XCTFail("A sample must never be sent with a private session")
                throw URLError(.badURL)
            })
        model.startSample()
        model.open(.sample)
        model.open(.review)
        model.open(.finish)
        model.open(.result)
        model.confirmed = true
        model.reviewed = true
        await model.upload()
        XCTAssertEqual(model.screen, .choose)
        XCTAssertTrue(model.chosen.isEmpty)
        XCTAssertNil(model.status.activityId)
    }

    func testLocalDayGroupingAndSearch() throws {
        let workspace = try picker()
        let activities = workspace.activities
        let groups = Activity.groups(activities, matching: "")
        // The walk starts after local midnight but has a UTC date one day earlier.
        XCTAssertEqual(groups.map { $0.activities.map(\.id) }, [[2, 1, 3, 4], [5, 6], [7]])
        let matches = Activity.groups(activities, matching: "HiLLs")
        XCTAssertEqual(matches.flatMap { $0.activities.map(\.id) }, [1])
        XCTAssertTrue(Activity.groups(activities, matching: "No such session").isEmpty)
        XCTAssertEqual(workspace.recent.map(\.state), [.processing, .complete])
    }

    func testSampleLocksExplainTheConflictWithoutChangingLiveSelectionRules() throws {
        let items = try picker().activities
        let watch = try XCTUnwrap(items.first { $0.id == 3 })
        let virtual = try XCTUnwrap(items.first { $0.id == 4 })
        let ride = Preview.demo.activities
        XCTAssertEqual(items.prefix(2).map(\.id), ride.reversed().map(\.id))
        for row in items.dropFirst(2) {
            XCTAssertNotNil(row.blocked(by: [], demo: true))
        }
        for part in ride {
            XCTAssertNil(part.blocked(by: ride, demo: true))
            XCTAssertEqual(watch.blocked(by: [part], demo: true), .overlap(0))
            XCTAssertEqual(virtual.blocked(by: [part], demo: true), .sport)
        }
        XCTAssertNil(virtual.blocked(by: []))
        XCTAssertNil(watch.blocked(by: []))
    }
}
