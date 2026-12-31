import Foundation

struct Activity: Decodable, Identifiable {
    let id: Int64
    let name, start, startUtc, sport: String
    let elapsed, distance, moving, elevation: Double
    let unavailable, description: String?
    let coordinates: [[Double]]

    var date: Date? { Self.parse(startUtc) }
    var local: Date? { Self.parse(start) }

    static func parse(_ value: String) -> Date? {
        (try? Date.ISO8601FormatStyle(includingFractionalSeconds: true).parse(value))
            ?? (try? Date.ISO8601FormatStyle().parse(value))
    }

    var day: String {
        guard let local else { return "" }
        return local.formatted(
            Date.FormatStyle().weekday(.abbreviated).day().month(.abbreviated)
                .locale(Locale(identifier: "en_GB")).timeZoneGMT)
    }
    var time: String {
        guard let local else { return "" }
        return local.formatted(
            Date.FormatStyle().hour().minute()
                .locale(Locale(identifier: "en_GB")).timeZoneGMT)
    }

    var sportName: String { Self.sportName(sport) }
    static func sportName(_ raw: String) -> String {
        switch raw {
        case "EBikeRide": return "E-bike ride"
        case "EMountainBikeRide": return "E-mountain bike ride"
        case "HighIntensityIntervalTraining": return "HIIT"
        case "Crossfit": return "CrossFit"
        default:
            return raw.prefix(1)
                + raw.dropFirst().map { $0.isUppercase ? " " + $0.lowercased() : String($0) }.joined()
        }
    }

    enum Block: Equatable {
        case invalid(String)
        case sport
        case overlap(Int)
        case limit
        var caption: String {
            switch self {
            case .invalid(let reason): return reason
            case .sport: return "Different sport"
            case .overlap(let i): return "Overlaps with Part \(i + 1)."
            case .limit: return "Choose up to eight activities at a time."
            }
        }
    }

    func blocked(by chosen: [Activity], demo: Bool = false) -> Block? {
        if chosen.contains(where: { $0.id == id }) { return nil }
        if let unavailable { return .invalid(unavailable) }
        guard let date, elapsed >= 0 else { return .invalid("Recording time unavailable.") }
        if let first = chosen.first, first.sport != sport { return .sport }
        for (i, other) in chosen.enumerated() {
            if let start = other.date, date <= start.addingTimeInterval(other.elapsed),
                start <= date.addingTimeInterval(elapsed)
            {
                return .overlap(i)
            }
        }
        if demo && !Preview.demo.activities.contains(where: { $0.id == id }) {
            return .invalid("Sample only")
        }
        return chosen.count >= 8 ? .limit : nil
    }
}

extension Date.FormatStyle {
    fileprivate var timeZoneGMT: Self {
        var format = self
        format.timeZone = .gmt
        return format
    }
}

func km(_ metres: Double) -> String {
    (metres / 1000).formatted(.number.locale(Locale(identifier: "en_GB")).precision(.fractionLength(1...2)))
}
func duration(_ seconds: Double) -> String {
    let n = Int(seconds.rounded())
    return String(format: "%d:%02d:%02d", n / 3600, n / 60 % 60, n % 60)
}

extension Activity {
    struct Group: Identifiable {
        let id: String
        let title: String
        let activities: [Activity]
    }

    var sampleDay: String {
        guard let local else { return "Date unavailable" }
        let locale = Locale(identifier: "en_GB")
        return local.formatted(Date.FormatStyle().weekday(.wide).locale(locale).timeZoneGMT) + ", "
            + local.formatted(Date.FormatStyle().day().month(.wide).locale(locale).timeZoneGMT)
    }
    var fullDay: String {
        guard let local else { return "Date unavailable" }
        return sampleDay + " " + local.formatted(Date.FormatStyle().year().timeZoneGMT)
    }
    static func groups(_ activities: [Activity], matching query: String) -> [Group] {
        let text = query.trimmingCharacters(in: .whitespacesAndNewlines)
        let matches = activities.filter { activity in
            text.isEmpty
                || [
                    activity.name, activity.day, activity.fullDay, String(activity.start.prefix(10)),
                    activity.sportName, activity.time,
                ]
                .joined(separator: " ").localizedStandardContains(text)
        }
        let days = Dictionary(grouping: matches) { String($0.start.prefix(10)) }
        return days.keys.sorted(by: >).compactMap { key in
            guard let values = days[key], let first = values.first else { return nil }
            return Group(id: key, title: first.fullDay, activities: values)
        }
    }

    var symbol: String {
        if sport.contains("Ride") { return sport == "VirtualRide" ? "figure.indoor.cycle" : "bicycle" }
        if sport.contains("Run") { return "figure.run" }
        switch sport {
        case "Walk": return "figure.walk"
        case "Hike": return "figure.hiking"
        case "Swim": return "figure.pool.swim"
        case "Rowing": return "figure.rower"
        case "Yoga": return "figure.yoga"
        case "WeightTraining": return "dumbbell"
        default: return "figure.mixed.cardio"
        }
    }
}

struct Workspace: Decodable {
    struct Recent: Decodable, Identifiable {
        let id, title: String
        let state: Phase
    }
    let firstname: String
    let canUpload, hasMore: Bool
    let page: Int
    let activities: [Activity]
    let recent: [Recent]
}

func shortDuration(_ seconds: Double) -> String {
    seconds >= 3600 ? duration(seconds) : String(format: "%d:%02d", Int(seconds) / 60, Int(seconds) % 60)
}

enum Phase: String, Decodable {
    case ready, submitting, processing, failed, duplicate, unknown, complete

    var waiting: Bool { self == .submitting || self == .processing }
    var canSubmit: Bool { self == .ready || self == .failed || self == .duplicate }
    var heading: String {
        switch self {
        case .ready: "Ready when you are."
        case .submitting: "Uploading to Strava…"
        case .processing: "Processing on Strava…"
        case .complete: "Stitch complete."
        case .duplicate: "Duplicate activity"
        case .failed: "Upload unsuccessful"
        case .unknown: "Check your Strava activity"
        }
    }
    static func pollSeconds(_ checks: Int) -> Int {
        switch checks {
        case ..<20: 6
        case ..<40: 15
        case ..<60: 60
        default: 300
        }
    }
}

struct Status: Decodable {
    let state: Phase
    var activityId: Int64?
    var removalConfirmed: Bool?
    var preparation: String?
    var error: String?
    var title: String?
}

struct BikePicker: Decodable {
    struct Option: Decodable {
        let value, label: String
    }
    let access: String
    let options: [Option]
    let selected: String
}

struct Preview: Decodable, Identifiable {
    struct Join: Decodable {
        let seconds: Double
        let metres: Double?
    }
    let bikes: BikePicker?
    let id, title, description, format: String
    let expires: Double
    let canUpload: Bool
    let distance, moving, elapsed, elevation: Double
    let pointCount: Int
    let activities: [Activity]
    let joins: [Join]
    let state: Phase
    let activityId: Int64?
    let removalConfirmed: Bool?
    let error: String?
    let preparation: String?
    var status: Status {
        Status(
            state: state, activityId: activityId, removalConfirmed: removalConfirmed,
            preparation: preparation, error: error, title: title)
    }

    static let demo: Preview = {
        // The app target includes the same generated example as the API contract tests.
        let url = Bundle.main.url(forResource: "preview", withExtension: "json")!
        return try! JSONDecoder().decode(Preview.self, from: Data(contentsOf: url))
    }()
}

struct Upload: Encodable {
    let title, description: String
    let gaps = "reviewed"
    let confirm = "upload"
    let removal: String?
    let bike: String?

    init?(title: String, description: String, reviewed: Bool, confirmed: Bool, removed: Bool, state: Phase,
        bike: String? = nil) {
        let clean = title.trimmingCharacters(in: .whitespacesAndNewlines)
        guard state.canSubmit, !clean.isEmpty, clean.utf16.count <= 100, reviewed, confirmed else {
            return nil
        }
        self.title = clean
        self.description = description
        self.bike = bike
        self.removal = removed ? "removed" : nil
    }
}

struct Session: Codable {
    let token: String
    let expires: Double
    var valid: Bool {
        token.wholeMatch(of: #/[A-Za-z0-9_-]{43}/#) != nil && expires > Date().timeIntervalSince1970 * 1000
    }
}

struct StitchError: LocalizedError {
    var errorDescription: String?
    var status: Int?
    init(_ message: String, status: Int? = nil) {
        errorDescription = message
        self.status = status
    }
}
