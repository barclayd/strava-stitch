import SwiftUI

struct FinishView: View {
    @EnvironmentObject private var model: StitchModel
    @Environment(\.openURL) private var openURL
    @FocusState private var editing: Bool
    var body: some View {
        VStack(alignment: .leading, spacing: 22) {
            if model.demo {
                VStack(alignment: .leading, spacing: 14) {
                    Heading(text: "Your title and story, together.", size: 24)
                    Copy(
                        text:
                            "Both original titles are combined for you. The descriptions come along too. Try editing them, just as you can before uploading your own stitch to Strava."
                    )
                    fields
                    Copy(text: "Demo edits aren’t saved or included in the sample download.")
                    Button("Reset example") {
                        model.title = Preview.demo.title
                        model.story = Preview.demo.description
                    }.font(D.font(13, 600))
                }
            }
            VStack(alignment: .leading, spacing: 16) {
                let state = model.status.state
                let active = model.sending || state.waiting
                ZStack {
                    Circle().fill(D.note)
                    if active {
                        ProgressView()
                    } else {
                        Image(systemName: state == .complete ? "checkmark" : "arrow.up.right").font(.title3)
                            .foregroundStyle(D.green)
                    }
                }.frame(width: 46, height: 46)
                Heading(text: model.sending ? "Checking your activities…" : state.heading, size: 25)
                if model.demo {
                    Copy(
                        text:
                            "Download the sample GPX to see the combined recording. This example won’t upload anything to Strava."
                    )
                    DownloadButton(format: "gpx")
                    Heading(text: "Try it with your own activities", size: 18)
                    Copy(
                        text:
                            "Connect Strava to preview, edit and combine your own activities. Free to use, always."
                    )
                    Connect(source: .example)
                } else if active {
                    Copy(
                        text: model.statusMessage
                            ?? "This can take a few minutes. We’ll update this page automatically.")
                } else if state == .complete, let id = model.status.activityId {
                    Copy(text: "\(model.title) is now on Strava.")
                    ActionButton(title: "View on Strava", icon: "arrow.up.right") {
                        model.track(.view_on_strava_click, .preview)
                        openURL(URL(string: "https://www.strava.com/activities/\(id)")!)
                    }
                    Copy(text: "Add your saved photos in Strava with Edit Activity → Media.")
                    DownloadButton(format: model.preview.format)
                } else if state == .unknown || state == .complete {
                    Warning(message: model.status.error ?? "Check Strava before starting another upload.")
                    Link(
                        "Check Strava ↗︎", destination: URL(string: "https://www.strava.com/athlete/training")!
                    )
                } else if !model.preview.canUpload {
                    Copy(
                        text:
                            "Allow uploads in Strava to send this activity. Reopen your preview after connecting."
                    )
                    Connect(source: .preview)
                } else {
                    if state == .duplicate {
                        Warning(
                            message: "Strava found a duplicate. Review your originals before trying again.")
                    }
                    if let error = model.status.error { Warning(message: error) }
                    Copy(
                        text:
                            "Uploads to Strava as \(model.preview.activities.first?.sportName ?? "your chosen sport")."
                    )
                    fields
                    Consent(
                        label:
                            "I’ve reviewed the gaps. Keep the original times and leave unrecorded sections blank.",
                        checked: $model.reviewed)
                    Consent(
                        label: "Upload this stitched activity using my Strava account’s default visibility.",
                        checked: $model.confirmed)
                    ActionButton(
                        title: model.status.removalConfirmed == true
                            ? (state != .ready ? "Retry upload" : "Upload to Strava") : "Continue to upload",
                        icon: "arrow.up.right", disabled: !canSubmit || model.busy
                    ) {
                        editing = false
                        Task { await model.upload() }
                    }.accessibilityIdentifier("upload-submit")
                }
            }.panel(background: D.finish, padding: 24)
            if !model.demo { BackupView() }
        }
        .task(id: model.preview.id) { await model.capturePhotos() }
        .toolbar {
            ToolbarItemGroup(placement: .keyboard) {
                Spacer()
                Button("Done") { editing = false }
            }
        }
    }

    private var canSubmit: Bool {
        Upload(
            title: model.title, description: model.story, reviewed: model.reviewed,
            confirmed: model.confirmed, removed: false, state: model.status.state) != nil
    }

    private var fields: some View {
        VStack(alignment: .leading, spacing: 9) {
            HStack {
                Text("Activity title").font(D.font(13, 600))
                Spacer()
                Text("\(model.title.utf16.count)/100").font(D.font(11)).foregroundStyle(
                    model.title.utf16.count > 100 ? D.danger : D.caption)
            }
            TextField("Activity title", text: $model.title, axis: .vertical)
                .focused($editing).lineLimit(1...5).entryField()
            Text("Description").font(D.font(13, 600)).padding(.top, 8)
            TextField("Tell the story of this activity", text: $model.story, axis: .vertical)
                .focused($editing).lineLimit(5...12).entryField()
            Text("Edit or clear the combined descriptions.").font(D.font(11)).foregroundStyle(D.caption)
        }.font(D.font(15))
    }
}

struct RemovalView: View {
    @EnvironmentObject private var model: StitchModel
    @State private var removed = false
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                HStack {
                    Heading(text: "Your stitch is ready.", size: 24)
                    Spacer()
                    Button {
                        model.dismissRemoval()
                    } label: {
                        Image(systemName: "xmark").frame(width: 44, height: 44)
                    }
                    .accessibilityLabel("Close upload guidance")
                }
                if let error = model.status.error ?? model.problem { Warning(message: error) }
                if model.status.preparation == "removed" {
                    Copy(text: "Your originals are no longer on Strava. Confirm below to upload your stitch.")
                } else if model.status.preparation == "present" {
                    Copy(
                        text:
                            "Strava can’t overwrite existing activities. Keep a backup before you remove your originals yourself in Strava."
                    )
                } else {
                    Warning(message: "Couldn’t check the originals. Check your account before continuing.")
                }
                BackupView()
                Heading(text: "Check the originals in Strava", size: 18)
                Copy(
                    text:
                        "Check the stitch isn’t already on Strava. Only delete the activities listed here. Stitch never deletes them for you."
                )
                ForEach(Array(model.preview.activities.enumerated()), id: \.element.id) { i, a in
                    ActivityLink(id: a.id, name: "Part \(i+1) · \(a.name) · View on Strava ↗︎")
                }
                Copy(text: "Strava keeps deleted activities for 30 days. Kudos and comments don’t come back.")
                Link(
                    "How to restore ↗︎",
                    destination: URL(
                        string:
                            "https://support.strava.com/en-us/articles/15401877-how-do-i-restore-a-deleted-activity"
                    )!)
                Heading(text: "Upload your stitch", size: 18)
                Copy(text: "Uses your default Strava visibility. Previews expire after 24 hours.")
                Consent(label: "I’ve deleted these originals in Strava.", checked: $removed)
                ActionButton(
                    title: model.sending ? "Verifying and uploading…" : "Verify and upload to Strava",
                    icon: "arrow.up.right", pending: model.sending, disabled: !removed || model.busy
                ) {
                    Task {
                        await model.upload(removed: true)
                        removed = false
                    }
                }
                Button("Back to preview") { model.dismissRemoval() }.frame(minHeight: 44)
            }.padding(22).disabled(model.sending)
        }
        .tint(D.green).foregroundStyle(D.ink).font(D.font(13))
        .modifier(
            ExportModifier(file: $model.file) { backup in
                if backup { model.storageFailure() }
                model.problem = "Couldn’t save the backup. Keep your originals."
            })
    }
}
