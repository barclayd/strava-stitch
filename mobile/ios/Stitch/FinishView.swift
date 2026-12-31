import SwiftUI

struct FinishView: View {
    @EnvironmentObject private var model: StitchModel
    @FocusState private var editing: Field?
    @State private var explainBikes = false
    enum Field { case title, story }

    private var canSubmit: Bool {
        !model.demo && model.preview.canUpload && model.reviewed && model.confirmed && model.validTitle
            && model.status.state.canSubmit && !model.busy
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        fieldLabel("Activity name")
                        Spacer()
                        if editing == .title || !model.validTitle {
                            Text("\(model.title.utf16.count)/100").font(D.font(13, 500))
                                .foregroundStyle(model.validTitle ? Color.stitchText : D.danger)
                        }
                    }
                    TextField("Activity name", text: $model.title, axis: .vertical)
                        .lineLimit(1...5).focused($editing, equals: .title)
                }.padding(16).background(.white, in: RoundedRectangle(cornerRadius: 18))
                VStack(alignment: .leading, spacing: 8) {
                    fieldLabel("Description")
                    TextField("Tell the story of this activity", text: $model.story, axis: .vertical)
                        .lineLimit(2...10).focused($editing, equals: .story)
                }.padding(16).background(.white, in: RoundedRectangle(cornerRadius: 18))
                if model.preview.canUpload { bikeField }
                Button {
                    model.showBackup = true
                } label: {
                    HStack(spacing: 12) {
                        Image(systemName: "arrow.down.to.line").font(.system(size: 19, weight: .medium))
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Save a backup").font(D.font(16, 650))
                            Text("\(model.preview.format.uppercased()) file and photos · Optional").font(
                                D.font(13, 450)
                            ).foregroundStyle(Color.stitchText)
                        }
                        Spacer()
                        Image(systemName: "chevron.right").font(.footnote)
                    }.foregroundStyle(D.green).padding(16).background(
                        .white, in: RoundedRectangle(cornerRadius: 18))
                }.buttonStyle(.plain)
                if let error = model.status.error, !error.isEmpty { Warning(message: error) }
                if !model.preview.canUpload {
                    Copy(text: "Reconnect Strava and allow uploads. Reopen this preview after connecting.")
                } else {
                    Heading(text: "Before you upload", size: 21).padding(.top, 9)
                    VStack(spacing: 0) {
                        Consent(label: "I’ve reviewed the gaps and original times.", checked: $model.reviewed)
                        Divider()
                        Consent(label: "Upload this merged activity to Strava.", checked: $model.confirmed)
                    }.padding(.horizontal, 16).padding(.vertical, 8)
                        .background(.white, in: RoundedRectangle(cornerRadius: 18))
                    Text(
                        "Uploads use your default Strava visibility. Stitch never removes your originals. You’ll check them separately before the first upload."
                    )
                    .font(D.font(14, 450)).foregroundStyle(Color.stitchText).lineSpacing(3)
                }
            }.font(D.font(17)).frame(maxWidth: 620)
                .padding(.horizontal, 20).padding(.vertical, 12).frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .navigationTitle("Activity details").navigationBarTitleDisplayMode(.inline)
        .navigationBarBackButtonHidden(model.sending)
        .toolbar {
            ToolbarItemGroup(placement: .keyboard) {
                Spacer()
                Button("Done") { editing = nil }
            }
        }
        .background(Color.stitchPaper.ignoresSafeArea())
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if editing == nil {
                ActionDock {
                    if model.preview.canUpload {
                        ActionButton(title: buttonTitle, pending: model.sending, disabled: !canSubmit) {
                            Task { await model.upload() }
                        }.accessibilityIdentifier("upload-submit")
                    } else {
                        Connect(source: .preview)
                    }
                }
            }
        }
        .sheet(isPresented: $model.showBackup) {
            NavigationStack {
                ScrollView {
                    VStack(spacing: 15) {
                        DownloadButton(format: model.preview.format)
                        BackupView()
                        if let failure = model.problem { Warning(message: failure) }
                    }.padding(20)
                }
                .navigationTitle("Save a backup").navigationBarTitleDisplayMode(.inline)
                .toolbar { Button("Done") { model.showBackup = false } }
            }.modifier(
                ExportModifier(file: $model.file) { backup in
                    if backup { model.storageFailure() }
                    model.problem = "Couldn’t save this file. Check the free space on your device."
                })
        }
        .task(id: model.preview.id) { await model.capturePhotos() }
    }

    @ViewBuilder private var bikeField: some View {
        if let picker = model.bikes {
            if picker.access == "available" {
                let selected = picker.options.first { $0.value == model.bike }?.label ?? ""
                Menu {
                    Picker("Bike", selection: $model.bike) {
                        ForEach(picker.options, id: \.value) { option in
                            Text(option.label).tag(Optional(option.value))
                        }
                    }
                } label: {
                    HStack(spacing: 10) {
                        fieldLabel("Bike")
                        Spacer(minLength: 0)
                        Text(selected).font(D.font(16, 500)).multilineTextAlignment(.trailing)
                            .fixedSize(horizontal: false, vertical: true)
                        Image(systemName: "chevron.up.chevron.down").font(.footnote)
                    }.foregroundStyle(D.green).padding(16)
                        .background(.white, in: RoundedRectangle(cornerRadius: 18))
                }.accessibilityLabel("Bike").accessibilityValue(selected)
                    .disabled(model.busy || model.sending)
            } else if picker.access == "request" {
                Button {
                    editing = nil
                    explainBikes = true
                } label: {
                    HStack(spacing: 12) {
                        Image(systemName: "bicycle")
                        Text("Choose a bike").font(D.font(16, 650))
                        Spacer()
                        Text("Optional").font(D.font(13, 450)).foregroundStyle(Color.stitchText)
                        Image(systemName: "chevron.right").font(.footnote)
                    }.foregroundStyle(D.green).padding(16)
                        .background(.white, in: RoundedRectangle(cornerRadius: 18))
                }.buttonStyle(.plain).disabled(model.busy || model.sending)
                    .alert("Show your Strava bikes?", isPresented: $explainBikes) {
                        Button("Continue to Strava") { Task { await model.chooseBike() } }
                        Button("Cancel", role: .cancel) {}
                    } message: {
                        Text("Strava requires full profile access to list your bikes. Skip this to keep the automatic choice.")
                    }
            } else {
                Copy(text: "Couldn’t load your bikes. You can still upload with the automatic choice.")
            }
        }
        if let notice = model.bikeNotice { Copy(text: notice) }
    }

    private func fieldLabel(_ text: String) -> some View {
        Text(text).font(D.font(14, 650)).foregroundStyle(D.green)
    }
    private var buttonTitle: String {
        if model.sending { return "Checking originals…" }
        if model.status.removalConfirmed == true {
            return model.status.state == .ready ? "Upload to Strava" : "Retry upload"
        }
        return "Continue to upload"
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
            }.padding(22).disabled(model.sending)
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            ActionDock {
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
            }
        }
        .tint(D.green).foregroundStyle(D.ink).font(D.font(13))
        .modifier(
            ExportModifier(file: $model.file) { backup in
                if backup { model.storageFailure() }
                model.problem = "Couldn’t save the backup. Keep your originals."
            })
    }
}
