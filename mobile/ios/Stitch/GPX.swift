import Foundation

/// Reads the same GPX subset as the browser's local file merger.
/// Only validated point values and a known sport can appear in the new file.
struct GPX {
    static let sports = [
        "Ride", "Run", "Walk", "Hike", "Swim", "TrailRun", "MountainBikeRide", "GravelRide", "Workout",
    ]
    static let maximumBytes = 24 * 1024 * 1024
    static let maximumPoints = 200_000

    let data: Data
    let count, segments: Int
    let distance: Double
    let gaps: [Preview.Join]

    static func merge(urls: [URL], sport: String) throws -> GPX {
        guard (2...8).contains(urls.count) else {
            throw StitchError("Choose two to eight GPX files together.")
        }
        var remaining = maximumBytes
        let files = try urls.map { url -> Data in
            let access = url.startAccessingSecurityScopedResource()
            defer { if access { url.stopAccessingSecurityScopedResource() } }
            let file = try FileHandle(forReadingFrom: url)
            defer { try? file.close() }
            let bytes = try file.read(upToCount: remaining + 1) ?? Data()
            remaining -= bytes.count
            guard remaining >= 0 else { throw StitchError("Select files totalling 24 MB or less.") }
            return bytes
        }
        return try merge(files: files, sport: sport)
    }

    static func merge(files: [Data], sport: String) throws -> GPX {
        guard (2...8).contains(files.count), sports.contains(sport) else {
            throw StitchError("Choose two to eight GPX files and a matching sport.")
        }
        guard files.reduce(0, { $0 + $1.count }) <= maximumBytes else {
            throw StitchError("Select files totalling 24 MB or less.")
        }
        var remaining = maximumPoints
        let tracks = try files.map { file in
            let parser = Track(sport: sport, limit: remaining)
            try parser.parse(file)
            remaining -= parser.count
            return parser
        }.sorted { $0.first.time < $1.first.time }
        let gaps = try zip(tracks, tracks.dropFirst()).map { before, after in
            let a = before.last
            let b = after.first
            let ms = b.time - a.time
            guard ms > 0 else {
                throw StitchError("These activities overlap. Review or trim the originals first.")
            }
            return Preview.Join(seconds: Double(ms) / 1000, metres: a.distance(b).rounded())
        }
        let type = sport == "Ride" ? "cycling" : sport
        var data = Data(
            """
            <?xml version="1.0" encoding="UTF-8"?>
            <gpx version="1.1" creator="Stitch" xmlns="http://www.topografix.com/GPX/1/1">
            <trk><name>Merged \(sport)</name><type>\(type)</type>
            """.utf8)
        for track in tracks { data.append(track.xml) }
        data.append(contentsOf: "</trk></gpx>".utf8)
        return GPX(
            data: data, count: maximumPoints - remaining, segments: tracks.reduce(0, { $0 + $1.segments }),
            distance: tracks.reduce(0, { $0 + $1.distance }).rounded(), gaps: gaps)
    }
}

private final class Track: NSObject, XMLParserDelegate {
    struct Point {
        var lat = 0.0, lon = 0.0
        var time: Int64 = 0
        func distance(_ other: Point) -> Double {
            let r = Double.pi / 180
            let q =
                pow(sin((other.lat - lat) * r / 2), 2) + cos(lat * r) * cos(other.lat * r)
                * pow(sin((other.lon - lon) * r / 2), 2)
            return 6_371_008.8 * 2 * asin(min(1, sqrt(q)))
        }
    }
    private(set) var first = Point(), last = Point(), segments = 0, count = 0, distance = 0.0, xml = Data()
    private var current = Point(), segmentStart = 0, tracks = 0
    private var timestamp: String?, elevation: String?
    private var stack: [String] = [], namespace = "", value = ""
    private var failure: StitchError?
    private let sport: String, limit: Int
    private static let part = ["gpx", "trk", "trkseg", "trkpt"]
    private static let aliases = [
        "cycling": "Ride", "biking": "Ride", "running": "Run", "walking": "Walk", "hiking": "Hike",
        "swimming": "Swim",
    ]
    private static let timestampPattern =
        #/^[0-9]{4}-[0-9]{2}-[0-9]{2}T(?:[01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](?:\.[0-9]{1,3})?(?:Z|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])$/#
    private static let dateOnly = Date.ISO8601FormatStyle().year().month().day()

    init(sport: String, limit: Int) {
        self.sport = sport
        self.limit = limit
    }

    func parse(_ data: Data) throws {
        guard !data.contains(0), let text = String(data: data, encoding: .utf8),
            !text.contains("<!DOCTYPE")
        else { throw StitchError("Choose UTF-8 GPX files without document type declarations.") }
        let parser = XMLParser(data: data)
        parser.shouldProcessNamespaces = true
        parser.shouldResolveExternalEntities = false
        parser.externalEntityResolvingPolicy = .never
        parser.delegate = self
        let success = parser.parse()
        if let failure { throw failure }
        guard success, stack.isEmpty, count > 0 else {
            throw StitchError("Choose a well-formed GPX recording with track points.")
        }
    }

    private func fail(_ parser: XMLParser, _ reason: String) {
        failure = StitchError(reason)
        parser.abortParsing()
    }

    private static func number(_ raw: String?, bound: Double) -> Double? {
        guard let text = raw?.trimmingCharacters(in: .whitespacesAndNewlines), text.count <= 128,
            text.utf8.allSatisfy({ (48...57).contains($0) || [43, 45, 46].contains($0) }),
            let n = Double(text), n.isFinite, abs(n) <= bound
        else { return nil }
        return n
    }

    func parser(
        _ parser: XMLParser, didStartElement name: String, namespaceURI: String?,
        qualifiedName: String?, attributes attrs: [String: String]
    ) {
        let uri = namespaceURI ?? ""
        if stack.isEmpty {
            guard name == "gpx",
                ["", "http://www.topografix.com/GPX/1/1", "http://www.topografix.com/GPX/1/0"].contains(uri)
            else {
                return fail(parser, "Choose GPX tracks exported by your device.")
            }
            namespace = uri
        }
        guard stack.count < 32 else { return fail(parser, "This GPX file is too deeply nested.") }
        stack.append(uri == namespace ? name : "-")
        value = ""
        switch stack {
        case ["gpx", "trk"]:
            tracks += 1
            if tracks > 1 { fail(parser, "Choose files with one track per file.") }
        case ["gpx", "trk", "trkseg"]:
            segments += 1
            segmentStart = count
            xml.append(contentsOf: "<trkseg>\n".utf8)
        case Self.part:
            guard count < limit else {
                return fail(parser, "Choose files with 200,000 points or fewer in total.")
            }
            guard let lat = Self.number(attrs["lat"], bound: 90),
                let lon = Self.number(attrs["lon"], bound: 180)
            else { return fail(parser, "Check the coordinates in each GPX.") }
            current = Point(lat: lat, lon: lon)
            timestamp = nil
            elevation = nil
        default: break
        }
    }

    func parser(_ parser: XMLParser, foundCharacters part: String) {
        guard let tag = stack.last, ["type", "time", "ele"].contains(tag) else { return }
        guard value.utf8.count + part.utf8.count <= 128 else {
            return fail(parser, "Check GPX track types, times and elevations.")
        }
        value += part
    }

    func parser(_ parser: XMLParser, foundCDATA block: Data) {
        self.parser(parser, foundCharacters: String(decoding: block, as: UTF8.self))
    }

    func parser(
        _ parser: XMLParser, didEndElement name: String, namespaceURI: String?, qualifiedName: String?
    ) {
        defer {
            _ = stack.popLast()
            value = ""
        }
        let text = value.trimmingCharacters(in: .whitespacesAndNewlines)
        switch stack {
        case ["gpx", "trk", "type"]:
            let label = text.lowercased().filter { !" _-".contains($0) }
            if let type = Self.aliases[label] ?? GPX.sports.first(where: { $0.lowercased() == label }),
                type != sport
            {
                fail(parser, "A track is marked \(type). Choose matching files and the correct sport.")
            }
        case Self.part + ["time"]:
            let day = String(text.prefix(10))
            guard timestamp == nil, text.wholeMatch(of: Self.timestampPattern) != nil,
                let date = try? Self.dateOnly.parse(day), Self.dateOnly.format(date) == day,
                let time = Activity.parse(text)
            else {
                return fail(
                    parser,
                    "Each point needs one valid time with a time zone and at most millisecond precision.")
            }
            current.time = Int64((time.timeIntervalSince1970 * 1000).rounded())
            timestamp = text
        case Self.part + ["ele"]:
            guard Self.number(text, bound: 100_000) != nil else {
                return fail(parser, "Check the GPX elevations.")
            }
            elevation = text
        case Self.part:
            guard let timestamp else { return fail(parser, "Every point needs a timestamp.") }
            if count == 0 {
                first = current
            } else if current.time <= last.time {
                return fail(parser, "Times within each file must increase at every point.")
            }
            if count != segmentStart { distance += last.distance(current) }
            last = current
            count += 1
            let ele = elevation.map { "<ele>\($0)</ele>" } ?? ""
            xml.append(
                contentsOf:
                    "<trkpt lat=\"\(current.lat)\" lon=\"\(current.lon)\">\(ele)<time>\(timestamp)</time></trkpt>\n"
                    .utf8)
        case ["gpx", "trk", "trkseg"]:
            guard count - segmentStart >= 2 else {
                return fail(parser, "Each track segment needs at least two points.")
            }
            xml.append(contentsOf: "</trkseg>\n".utf8)
        default: break
        }
    }
}
