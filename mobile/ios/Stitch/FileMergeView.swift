import SwiftUI
import UniformTypeIdentifiers

struct FileMergeView: View {
    @EnvironmentObject private var model: StitchModel
    @State private var sport = "Ride"
    @State private var files: [URL] = []
    @State private var result: GPX?
    @State private var message: String?
    @State private var importing = false
    @State private var checking = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                Copy(
                    text:
                        "Choose two to eight recordings from the same sport, up to 24 MB in total. Stitch checks and combines them on this device. Your files stay here."
                )
                VStack(alignment: .leading, spacing: 15) {
                    Heading(text: "Choose your recordings")
                    HStack {
                        Text("Sport").font(D.font(14, 500))
                        Spacer()
                        Picker("Sport", selection: $sport) {
                            ForEach(GPX.sports, id: \.self) { Text(Activity.sportName($0)).tag($0) }
                        }.disabled(checking)
                            .onChange(of: sport) {
                                result = nil
                                message = nil
                            }
                    }.frame(minHeight: 44)
                    ActionButton(
                        title: files.isEmpty ? "Choose GPX files" : "\(files.count) files · Choose again",
                        icon: "folder", outline: true, disabled: checking
                    ) {
                        importing = true
                    }
                    Copy(
                        text:
                            "Select all the parts together. Stitch puts them in time order and keeps each track segment separate."
                    )
                    if let error = message ?? model.problem { Warning(message: error) }
                    if let result {
                        Heading(text: "\(km(result.distance)) km · \(result.segments) segments")
                        Copy(
                            text:
                                "\(result.count.formatted()) points in time order. Check the gaps before saving."
                        )
                        ForEach(Array(result.gaps.enumerated()), id: \.offset) { index, gap in
                            Copy(
                                text:
                                    "Parts \(index+1) and \(index+2) · \(gap.seconds.formatted()) s apart · \(Int(gap.metres ?? 0)) m unrecorded"
                            )
                        }
                    }
                }.panel()
            }.frame(maxWidth: 620).padding(20)
        }
        .navigationTitle("Merge GPX files").navigationBarTitleDisplayMode(.inline)
        .background(Color.stitchPaper.ignoresSafeArea())
        .safeAreaInset(edge: .bottom, spacing: 0) {
            ActionDock {
                if let result {
                    ActionButton(title: "Save merged GPX", icon: "arrow.down") {
                        model.file = ExportFile(result.data, name: "stitch-merged.gpx")
                    }
                } else {
                    ActionButton(
                        title: checking ? "Checking files…" : "Preview merge", pending: checking,
                        disabled: files.isEmpty
                    ) {
                        checkFiles()
                    }
                }
            }
        }
        .fileImporter(
            isPresented: $importing,
            allowedContentTypes: [UTType(filenameExtension: "gpx") ?? .xml, .xml],
            allowsMultipleSelection: true
        ) { selection in
            result = nil
            model.problem = nil
            message = nil
            do { files = try selection.get() } catch {
                files = []
                message = "Couldn’t open these files. Try choosing them again."
            }
        }
    }

    private func checkFiles() {
        let selection = files
        let type = sport
        message = nil
        checking = true
        Task {
            defer { checking = false }
            do {
                result = try await Task.detached(priority: .userInitiated) {
                    try GPX.merge(urls: selection, sport: type)
                }.value
            } catch {
                message =
                    (error as? StitchError)?.errorDescription
                    ?? "Couldn’t read those files. Check they’re available in Files."
            }
        }
    }
}
