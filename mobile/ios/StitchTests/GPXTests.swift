import XCTest

@testable import Stitch

final class GPXTests: XCTestCase {
    private func track(
        _ day: String, sport: String = "cycling", from: String = "08:01:00.000Z", to: String = "08:01:01.125Z"
    ) -> Data {
        Data(
            """
            <?xml version="1.0" encoding="UTF-8"?>
            <gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Private</name><type>\(sport)</type>
            <trkseg><trkpt lat="52" lon="-1"><ele>120</ele><time>\(day)T\(from)</time></trkpt>
            <trkpt lat="52.01" lon="-1"><time>\(day)T\(to)</time></trkpt></trkseg></trk></gpx>
            """.utf8)
    }

    func testMergeValidTimesSortPreserveSegmentsAndOmitMetadata() throws {
        let later = track("2026-01-02", from: "09:01:03+01:00", to: "09:01:04+01:00")
        let earlier = track("2026-01-02", sport: "Ride")
        let result = try GPX.merge(files: [later, earlier], sport: "Ride")
        XCTAssertEqual(result.count, 4)
        XCTAssertEqual(result.segments, 2)
        XCTAssertEqual(result.gaps.first?.seconds, 1.875)
        XCTAssertEqual(result.distance, 2224)
        XCTAssertEqual(result.gaps.first?.metres, 1112)
        let text = String(decoding: result.data, as: UTF8.self)
        XCTAssertTrue(text.contains("<ele>120</ele>"))
        XCTAssertFalse(text.contains("Private"))
        XCTAssertEqual(text.components(separatedBy: "<trkseg>").count, 3)
        XCTAssertLessThan(
            try XCTUnwrap(text.range(of: "08:01:00.000Z")?.lowerBound),
            try XCTUnwrap(text.range(of: "09:01:03")?.lowerBound))
        let again = try GPX.merge(files: [result.data, track("2026-01-03")], sport: "Ride")
        XCTAssertEqual(again.segments, 3)
    }

    func testRejectDatePrecisionOverlapSportAndXML() {
        let valid = track("2026-02-01")
        let source = String(decoding: track("2026-01-02"), as: UTF8.self)
        func change(_ from: String, _ to: String) -> Data {
            Data(source.replacingOccurrences(of: from, with: to).utf8)
        }
        for invalid in [
            valid, track("2026-02-31"), track("2026-01-01", sport: "running"),
            track("2026-01-01", from: "08:01:00"), track("2026-01-01", from: "08:01:00.0001Z"),
            track("2026-01-01", from: "08:01:02Z"), track("2026-01-01", from: "24:01:00Z"),
            change("<gpx", "<!DOCTYPE gpx><gpx"), change("<trkseg>", "<trkseg/><trkseg>"),
            change("lat=\"52\"", "lat=\"91\""), change("</trk>", "</trk><trk/>"),
            change("</time>", "</time><time>2026-01-01T00:00:00Z</time>"),
            change("</gpx>", ""), change("<time>", "<time><bad>"),
        ] {
            XCTAssertThrowsError(try GPX.merge(files: [invalid, valid], sport: "Ride"))
        }
        XCTAssertThrowsError(try GPX.merge(files: [valid], sport: "Ride"))
        XCTAssertThrowsError(try GPX.merge(files: Array(repeating: valid, count: 9), sport: "Ride"))
        XCTAssertThrowsError(try GPX.merge(files: [valid, Data(count: GPX.maximumBytes)], sport: "Ride"))
        XCTAssertThrowsError(try GPX.merge(files: [valid, track("2026-02-02")], sport: "<script/>"))
    }
}
