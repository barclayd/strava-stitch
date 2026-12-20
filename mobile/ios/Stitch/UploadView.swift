import SwiftUI

struct UploadView: View {
    @EnvironmentObject private var model: StitchModel
    @Environment(\.openURL) private var openURL
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var phase: Phase { model.sending ? .submitting : model.status.state }
    private var preview: Preview { model.preview }
    private var sport: String {
        guard let first = preview.activities.first, !first.sportName.isEmpty else { return "activity" }
        return first.sportName.lowercased()
    }
    private var finished: Bool { phase == .complete && model.status.activityId != nil }
    private var headline: String {
        if finished { return "One \(sport) on Strava" }
        switch phase {
        case .submitting: return model.sending ? "Verifying your upload" : "Sending to Strava"
        case .processing: return "Processing on Strava"
        case .duplicate: return "Strava found a duplicate"
        case .failed: return "Upload unsuccessful"
        default: return "Check your Strava activity"
        }
    }
    private var message: String {
        if finished {
            return
                "Your \(preview.activities.count) recordings are now one activity. You can add saved photos in Strava."
        }
        if phase.waiting {
            if let status = model.statusMessage { return status }
            if model.sending {
                return "Checking your originals and sending your stitch. Keep Stitch open for now."
            }
            return "We’ll check automatically. You can come back to this upload from Recent stitches."
        }
        if let error = model.status.error, !error.isEmpty { return error }
        if phase == .duplicate {
            return "Review your originals and check your Strava account before trying again."
        }
        if phase == .failed {
            return "Check your preview before retrying. Your activity backup is still available."
        }
        return "The upload couldn’t be confirmed. Check your Strava account before starting another."
    }
    var body: some View {
        GeometryReader { proxy in
            let compact = proxy.size.height < 540
            let size: CGFloat = compact ? 118 : 177
            ScrollView {
                VStack(spacing: 0) {
                    RouteMedallion(preview: preview, complete: finished, issue: !phase.waiting && !finished)
                        .frame(width: size, height: size).padding(.vertical, compact ? 12 : 22)
                    Text(headline).font(D.font(30, 700)).tracking(-1.1).multilineTextAlignment(.center)
                        .accessibilityAddTraits(.isHeader).accessibilityIdentifier("upload-status")
                    Text(message).font(D.font(15)).lineSpacing(3).multilineTextAlignment(.center)
                        .foregroundStyle(Color.stitchText).padding(.top, 9).padding(.bottom, 24)
                    if phase.waiting {
                        VStack(spacing: 0) {
                            progressStep(0, phase == .processing ? "Sent to Strava" : "Send to Strava")
                            Divider()
                            progressStep(1, "Processing your \(sport)")
                            Divider()
                            progressStep(2, "Activity ready")
                        }.padding(.horizontal, 18).padding(.vertical, 4)
                            .background(.white, in: RoundedRectangle(cornerRadius: 22))
                    } else {
                        ResultCard(preview: preview, title: model.title)
                        if !finished {
                            Link(
                                "Check Strava",
                                destination: URL(string: "https://www.strava.com/athlete/training")!
                            )
                            .font(D.font(16, 700)).foregroundStyle(D.green).underline().padding(.top, 16)
                        }
                        if !model.demo {
                            DisclosureGroup("Downloads and photos") {
                                VStack(spacing: 12) {
                                    DownloadButton(format: preview.format)
                                    BackupView()
                                }.padding(.top, 12)
                            }.font(D.font(16, 600)).padding(.top, 20)
                        }
                    }
                }.frame(maxWidth: 500).padding(.horizontal, 22).frame(maxWidth: .infinity).padding(
                    .bottom, 24)
            }
        }
        .background(Color.stitchPaper.ignoresSafeArea())
        .navigationBarBackButtonHidden().toolbar { WordmarkToolbar() }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            ActionDock {
                if finished, let id = model.status.activityId {
                    ActionButton(title: "View on Strava", icon: "arrow.up.right.square") {
                        model.track(.view_on_strava_click, .preview)
                        openURL(URL(string: "https://www.strava.com/activities/\(id)")!)
                    }
                    done
                } else if phase.canSubmit {
                    ActionButton(title: "Review before retrying", disabled: model.busy) {
                        model.prepareRetry()
                    }
                    done
                } else {
                    ActionButton(title: "Back to activities", disabled: model.sending || model.busy) {
                        model.finishUpload()
                    }
                }
            }
        }
        .sensoryFeedback(.success, trigger: finished) { _, new in new }
        .animation(reduceMotion ? nil : .easeInOut(duration: 0.28), value: phase)
        .onChange(of: phase) { UIAccessibility.post(notification: .announcement, argument: headline) }
    }
    private var done: some View {
        Button("Done") { model.finishUpload() }.font(D.font(17, 650)).foregroundStyle(D.green)
            .frame(minHeight: 44).disabled(model.busy)
    }
    private func progressStep(_ index: Int, _ title: String) -> some View {
        let current = phase == .processing ? 1 : 0
        return HStack(spacing: 12) {
            ZStack {
                if index < current {
                    Image(systemName: "checkmark.circle.fill").font(.system(size: 23))
                } else if index == current {
                    ProgressView().tint(D.green)
                } else {
                    Text("\(index+1)").font(D.font(14, 650)).frame(width: 23, height: 23).background(
                        D.soft, in: Circle())
                }
            }.frame(width: 25).foregroundStyle(D.green)
            Text(title).font(D.font(16, 600)).foregroundStyle(
                index <= current ? Color.stitchInk : D.unavailable)
        }.frame(maxWidth: .infinity, minHeight: 55, alignment: .leading)
            .accessibilityElement(children: .ignore).accessibilityLabel(title)
            .accessibilityValue(index < current ? "Complete" : index == current ? "In progress" : "Waiting")
    }
}

private struct RouteMedallion: View {
    let preview: Preview
    let complete: Bool
    let issue: Bool
    var body: some View {
        let route = RouteGeometry(preview.activities)
        Circle().fill(Color.sprig)
            .overlay {
                if route.segments.isEmpty {
                    Image(systemName: preview.activities.first?.symbol ?? "figure.mixed.cardio")
                        .font(.system(size: 54)).foregroundStyle(D.green)
                } else {
                    Canvas { context, size in
                        let bounds = route.bounds
                        let fit = min(
                            size.width / max(1e-9, bounds.width), size.height / max(1e-9, bounds.height))
                        for segment in route.segments {
                            let points = segment.points.map { point in
                                CGPoint(
                                    x: size.width / 2 + (point.x - bounds.midX) * fit,
                                    y: size.height / 2 + (point.y - bounds.midY) * fit)
                            }
                            var line = Path()
                            line.addLines(points)
                            context.stroke(
                                line, with: .color(segment.colour),
                                style: StrokeStyle(lineWidth: 4, lineCap: .round, lineJoin: .round))
                            if let start = points.first {
                                let circle = Path(
                                    ellipseIn: CGRect(x: start.x - 4, y: start.y - 4, width: 8, height: 8))
                                context.fill(circle, with: .color(segment.colour))
                                context.stroke(circle, with: .color(.white), lineWidth: 2)
                            }
                        }
                    }.padding(21)
                }
            }
            .overlay(alignment: .bottomTrailing) {
                if complete {
                    SuccessSeal()
                } else if issue {
                    Image(systemName: "exclamationmark").font(.system(size: 20, weight: .bold))
                        .foregroundStyle(.white)
                        .frame(width: 40, height: 40).background(D.danger, in: Circle()).padding(4)
                }
            }.accessibilityHidden(true)
    }
}
