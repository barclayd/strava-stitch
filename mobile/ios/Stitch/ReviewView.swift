import SwiftUI

struct ReviewView: View {
    @EnvironmentObject private var model: StitchModel
    var body: some View {
        let preview = model.preview
        VStack(alignment: .leading, spacing: 20) {
            if let furthest = preview.joins.compactMap(\.metres).max(), furthest > 1000 {
                Warning(
                    message:
                        "These activities end and restart \(km(furthest)) km apart at one join. Check that they belong together."
                )
            }
            RouteMap(activities: preview.activities, review: true)
            Totals(
                distance: preview.distance, moving: preview.moving, elapsed: preview.elapsed,
                elevation: preview.elevation)
            Text("Strava may recalculate totals after import.").font(D.font(11)).foregroundStyle(D.caption)
            DisclosureGroup("What comes along?") {
                VStack(spacing: 12) {
                    Copy(
                        text:
                            "\(preview.pointCount) recorded samples with their original timestamps and available GPS, elevation, temperature, heart rate and cadence. Missing movement is never invented."
                    )
                    Copy(
                        text:
                            "Photos, kudos, comments, original laps, pool lengths, workout sets, measured power and device metadata don’t transfer. Check the sport and visibility when importing a file yourself."
                    )
                    if preview.format == "fit" {
                        Copy(
                            text:
                                "FIT preserves recordings without adding GPS. Laps mark the source activities and timer pauses mark gaps between recordings."
                        )
                    }
                }.padding(.top, 12)
            }.font(D.font(13, 600))
            if !model.demo {
                DownloadButton(format: preview.format)
                BackupView()
            }
            VStack(alignment: .leading, spacing: 18) {
                Heading(text: "Every part, in its place.", size: 25)
                if model.demo {
                    Copy(text: "Two activities. One timeline. The pause stays exactly where it belongs.")
                }
                ForEach(Array(preview.activities.enumerated()), id: \.element.id) { index, activity in
                    record(activity, index)
                    if index < preview.joins.count {
                        gap(preview.joins[index])
                    }
                }
                ActionButton(title: "Bring it together") { model.open(.finish) }
                    .accessibilityIdentifier("finish-review")
            }.panel(background: D.soft)
        }
        .task(id: preview.id) { await model.capturePhotos() }
    }

    private func record(_ activity: Activity, _ index: Int) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Text("\(index+1)").font(D.font(12, 600)).foregroundStyle(.white)
                .frame(width: 28, height: 28).background(D.labels[index % D.labels.count], in: Circle())
            VStack(alignment: .leading, spacing: 6) {
                Text(activity.name).font(D.font(15, 600))
                Text("\(activity.time) · \(km(activity.distance)) km · \(duration(activity.moving)) moving")
                    .font(D.font(11)).foregroundStyle(D.caption)
                if model.demo, let description = activity.description {
                    Copy(text: description)
                } else {
                    ActivityLink(id: activity.id, name: "View on Strava ↗︎")
                }
            }
        }
    }
    private func gap(_ join: Preview.Join) -> some View {
        let distance = join.metres.map { $0 >= 1000 ? "\(km($0)) km" : "\(Int($0.rounded())) m" }
        return HStack(alignment: .top, spacing: 12) {
            Image(systemName: "pause.fill").font(.caption2).foregroundStyle(D.green)
                .frame(width: 28, height: 28).background(.white, in: Circle())
            VStack(alignment: .leading, spacing: 4) {
                Text("\(duration(join.seconds)) between activities").font(D.font(12, 650))
                Text(
                    (distance.map { "Endpoints are \($0) apart." } ?? "No GPS at this join.")
                        + " The gap stays in elapsed time. No connecting points are added."
                )
                .font(D.font(11)).lineSpacing(4)
            }.foregroundStyle(D.body)
        }
    }
}

struct ActivityLink: View {
    let id: Int64
    let name: String
    var body: some View {
        Link(name, destination: URL(string: "https://www.strava.com/activities/\(id)")!)
            .font(D.font(12, 600)).foregroundStyle(D.orange)
    }
}

struct DownloadButton: View {
    @EnvironmentObject private var model: StitchModel
    let format: String
    var body: some View {
        ActionButton(
            title: model.demo
                ? "Download sample GPX"
                : format == "zip" ? "Download activity backup ZIP" : "Download \(format.uppercased())",
            icon: "arrow.down", outline: true, disabled: model.busy || model.sending
        ) {
            Task { await model.download(format) }
        }
    }
}

struct BackupView: View {
    @EnvironmentObject private var model: StitchModel
    @State private var opened: PhotoCollection.Photo?
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Heading(text: "Keep a copy", size: 18)
            Copy(
                text:
                    "Save the merged activity and reconstructed originals. Photos need a separate download. Videos aren’t included."
            )
            DownloadButton(format: "zip")
            if let photos = model.photos {
                if photos.loading { ProgressView("Saving photos…") }
                if let message = photos.message { Warning(message: message) }
                if !photos.photos.isEmpty {
                    ScrollView(.horizontal) {
                        HStack(spacing: 8) {
                            ForEach(photos.photos) { photo in
                                Button {
                                    opened = photo
                                } label: {
                                    Image(uiImage: photo.thumbnail).resizable().scaledToFill().frame(
                                        width: 74, height: 74
                                    )
                                    .clipShape(RoundedRectangle(cornerRadius: 8))
                                }.accessibilityLabel("Part \(photo.part) photo")
                            }
                        }
                    }
                    Copy(
                        text:
                            "Check each photo. Copies in Stitch are temporary and may disappear when the app closes. Download them before deleting originals."
                    )
                    ActionButton(
                        title: photos.complete ? "Download photos ZIP" : "Download incomplete ZIP",
                        icon: "arrow.down", outline: true,
                        disabled: model.busy || photos.loading || model.sending
                    ) {
                        Task { await model.exportPhotos() }
                    }
                } else if photos.complete {
                    Text("No photos on these activities.").font(D.font(12))
                }
                if !photos.loading && !photos.complete {
                    Button("Check photos again") { Task { await model.capturePhotos(retry: true) } }
                }
            }
        }.panel()
            .sheet(item: $opened) { photo in
                VStack(spacing: 15) {
                    Button("Close") { opened = nil }.frame(maxWidth: .infinity, alignment: .trailing)
                    Image(uiImage: photo.large).resizable().scaledToFit()
                        .accessibilityLabel("Photo from Part \(photo.part)")
                }.padding()
            }
    }
}
