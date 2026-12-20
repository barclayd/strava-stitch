import SwiftUI

struct ReviewView: View {
    @EnvironmentObject private var model: StitchModel
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.verticalSizeClass) private var vertical
    private enum Height: Int { case small, medium, large }
    @State private var panel = Height.medium
    @GestureState private var drag: CGFloat = 0
    private var preview: Preview { model.preview }

    var body: some View {
        GeometryReader { geo in
            let height = geo.size.height
            let short = vertical == .compact || height < 400
            let resting = short ? 74 : min(height * 0.56, typeSize.isAccessibilitySize ? height * 0.50 : 275)
            let base = panel == .small ? min(resting, 70) : panel == .large ? height : resting
            let panelHeight = min(height, max(65, base - drag))
            ZStack(alignment: .bottom) {
                RouteMap(activities: preview.activities)
                    .frame(height: max(height - resting, height - panelHeight))
                    .padding(.bottom, 30).background(D.map)
                    .frame(maxHeight: .infinity, alignment: .top)
                    .accessibilityHidden(panel == .large)
                    .id(preview.id)
                VStack(spacing: 0) {
                    panelHandle
                    ScrollView {
                        VStack(alignment: .leading, spacing: 18) {
                            Stats(preview: preview)
                            timeline
                            if panel == .large || !model.demo {
                                moreDetails
                            }
                        }.frame(maxWidth: 650).padding(.horizontal, 22).padding(.bottom, 22)
                    }
                }
                .frame(maxWidth: .infinity).frame(height: panelHeight)
                .background(.white, in: UnevenRoundedRectangle(topLeadingRadius: 26, topTrailingRadius: 26))
                .clipShape(UnevenRoundedRectangle(topLeadingRadius: 26, topTrailingRadius: 26))
                .shadow(color: .black.opacity(0.035), radius: 6, y: -3)
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            ActionDock {
                ActionButton(
                    title: model.mergingSample ? "Merging…" : model.demo ? "Merge sample rides" : "Continue",
                    pending: model.mergingSample, disabled: model.busy
                ) {
                    if model.demo { Task { await model.mergeSample() } } else { model.open(.finish) }
                }.accessibilityIdentifier("finish-review")
            }
        }
        .navigationTitle("Review stitch").navigationBarTitleDisplayMode(.inline)
        .toolbar { if model.demo { SampleBadge() } }
        .sensoryFeedback(.impact(weight: .light), trigger: panel)
        .task(id: preview.id) { await model.capturePhotos() }
    }

    private var panelHandle: some View {
        let heading =
            preview.activities.count == 2 && preview.activities.first?.sport == "Ride"
                && preview.activities.allSatisfy { $0.coordinates.count > 1 }
            ? "Two rides, one route" : "\(preview.activities.count) activities in order"
        return Button {
            setPanel(panel == .large ? .medium : .large)
        } label: {
            VStack(spacing: 7) {
                Capsule().fill(.quaternary).frame(width: 38, height: 5)
                HStack(spacing: 8) {
                    if !model.demo, let first = preview.activities.first { Image(systemName: first.symbol) }
                    Text(heading).font(D.font(21, 670)).tracking(-0.65).multilineTextAlignment(.leading)
                        .fixedSize(horizontal: false, vertical: true).dynamicTypeSize(
                            ...DynamicTypeSize.accessibility1)
                    Spacer()
                    Image(systemName: panel == .large ? "chevron.down" : "chevron.up")
                        .font(.system(size: 14, weight: .semibold)).foregroundStyle(D.green)
                }
            }.padding(.top, 8).padding(.bottom, 13).padding(.horizontal, 22)
                .frame(maxWidth: 694).contentShape(Rectangle()).fixedSize(horizontal: false, vertical: true)
        }
        .buttonStyle(.plain).accessibilityIdentifier("review-details")
        .accessibilityHint(
            panel == .large ? "Collapse details and show the map" : "Expand the activity timeline"
        )
        .accessibilityAction(named: "Show more of the map") { setPanel(.small) }
        .simultaneousGesture(
            DragGesture(minimumDistance: 10).updating($drag) { value, state, _ in
                state = value.translation.height
            }.onEnded { value in
                let distance = value.predictedEndTranslation.height
                if abs(distance) > 40, let next = Height(rawValue: panel.rawValue + (distance > 0 ? -1 : 1)) {
                    setPanel(next)
                }
            })
    }
    private func setPanel(_ next: Height) {
        withAnimation(reduceMotion ? nil : .spring(duration: 0.34, bounce: 0.04)) { panel = next }
    }

    private var timeline: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let furthest = preview.joins.compactMap(\.metres).max(), furthest > 1000 {
                Warning(
                    message:
                        "One join is \(km(furthest)) km apart. Check that these activities belong together.")
            }
            ForEach(Array(preview.activities.enumerated()), id: \.element.id) { index, activity in
                HStack(spacing: 10) {
                    Text("\(index+1)").font(D.font(14, 700)).foregroundStyle(.white)
                        .frame(width: 25, height: 25).background(
                            D.labels[index % D.labels.count], in: Circle())
                    Text(activity.name).font(D.font(16, 640)).tracking(-0.32)
                    Spacer()
                    Text("\(km(activity.distance)) km").font(D.font(13, 450)).foregroundStyle(
                        Color.stitchText)
                }
                if index < preview.joins.count {
                    let join = preview.joins[index]
                    HStack(spacing: 7) {
                        if !model.demo { Image(systemName: "pause.circle") }
                        Text(gapText(join))
                    }.font(D.font(14, 450)).foregroundStyle(Color.stitchText)
                        .padding(.leading, 35)
                }
            }
        }
    }

    private func gapText(_ gap: Preview.Join) -> String {
        let seconds = max(0, Int(gap.seconds.rounded()))
        let time =
            seconds < 3600
            ? String(format: "%d min %02d sec", seconds / 60, seconds % 60) : duration(gap.seconds)
        return time + " gap · " + (gap.metres.map { "\(Int($0.rounded())) m" } ?? "No GPS")
    }

    private var moreDetails: some View {
        VStack(alignment: .leading, spacing: 14) {
            Divider()
            Copy(
                text:
                    "Elapsed time \(duration(preview.elapsed)). Gaps stay in the timeline. Stitch keeps original times and leaves missing movement blank."
            )
            if preview.activities.contains(where: { $0.coordinates.isEmpty }) {
                Copy(text: "Activities without GPS appear in this timeline only.")
            }
            if !model.demo {
                ForEach(preview.activities) { activity in
                    ActivityLink(id: activity.id, name: "\(activity.name) · View on Strava")
                }
            }
            DownloadButton(format: preview.format)
            if !model.demo { BackupView() }
            DisclosureGroup("What transfers to Strava?") {
                VStack(spacing: 12) {
                    Copy(
                        text:
                            "\(preview.pointCount) recorded samples, with timestamps and available GPS, elevation, temperature, heart rate and cadence. Strava may recalculate totals."
                    )
                    Copy(
                        text:
                            "Photos, kudos, comments, original laps, pool lengths, workout sets, power and device metadata don’t transfer."
                    )
                    if preview.format == "fit" {
                        Copy(
                            text:
                                "FIT preserves indoor recordings without adding GPS. Laps separate activities and timer pauses mark gaps."
                        )
                    }
                }.padding(.top, 12)
            }.font(D.font(16, 600))
        }
    }
}

struct ActivityLink: View {
    let id: Int64
    let name: String
    var body: some View {
        Link(name, destination: URL(string: "https://www.strava.com/activities/\(id)")!)
            .font(D.font(14, 700)).foregroundStyle(D.orange).underline()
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
