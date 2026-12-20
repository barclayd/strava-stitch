import SwiftUI

@main
struct StitchApp: App {
    @StateObject private var model = StitchModel()
    var body: some Scene {
        WindowGroup { HomeView().environmentObject(model) }
    }
}

struct HomeView: View {
    @EnvironmentObject private var model: StitchModel
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.scenePhase) private var scenePhase
    @State private var disconnect = false
    @State private var notice: String?
    @State private var started = false
    @State private var showSettings = false
    @State private var showHelp = false

    var body: some View {
        NavigationStack(
            path: Binding(
                get: { model.path },
                set: { path in
                    guard path != model.path else { return }
                    model.open(path.last ?? .choose)
                })
        ) {
            Group {
                if model.demo { WelcomeView() } else { WorkspaceView() }
            }
            .navigationTitle("")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if #available(iOS 26, *) {
                    ToolbarItem(placement: .topBarLeading) { Wordmark() }.sharedBackgroundVisibility(.hidden)
                } else {
                    ToolbarItem(placement: .topBarLeading) { Wordmark() }
                }
                ToolbarItem(placement: .topBarTrailing) { menu }
            }
            .overlay(alignment: .top) {
                if let notice, model.screen == .choose {
                    toast(notice).transition(
                        reduceMotion ? .opacity : .move(edge: .top).combined(with: .opacity))
                }
            }
            .navigationDestination(for: StitchModel.Screen.self) { screen in
                switch screen {
                case .choose: EmptyView()
                case .review: ReviewView()
                case .sample: SampleView()
                case .result: SampleResult()
                case .finish: FinishView()
                case .upload: UploadView()
                case .files: FileMergeView()
                }
            }
        }
        .animation(reduceMotion ? nil : (notice == nil ? D.toastOut : D.toastIn), value: notice)
        .font(D.font(16))
        .foregroundStyle(Color.stitchInk)
        .tint(D.green)
        .confirmationDialog(
            "Remove your Stitch connection and previews?", isPresented: $disconnect, titleVisibility: .visible
        ) {
            Button("Remove connection", role: .destructive) { Task { await model.signOut(disconnect: true) } }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text(
                "All Stitch previews and local photo copies will be cleared. Your activities on Strava stay untouched."
            )
        }
        .sheet(isPresented: $model.showRemoval) {
            RemovalView().environmentObject(model).interactiveDismissDisabled()
        }
        .sheet(isPresented: $showSettings) { settings }
        .sheet(isPresented: $showHelp) { help }
        .modifier(
            ExportModifier(
                file: Binding(
                    get: { model.showRemoval || model.showBackup ? nil : model.file },
                    set: { if !model.showRemoval && !model.showBackup { model.file = $0 } })
            ) { backup in
                if backup { model.storageFailure() }
                model.problem = "Couldn’t save this file. Check the free space on your device."
            }
        )
        .alert(
            "Stitch",
            isPresented: Binding(
                get: {
                    model.problem != nil && !model.showRemoval && !model.showBackup && model.screen != .files
                }, set: { if !$0 { model.problem = nil } })
        ) {
            Button("OK", role: .cancel) { model.problem = nil }
        } message: {
            Text(model.problem ?? "")
        }
        .task {
            guard !started else { return }
            started = true
            await model.start()
            do {
                try await Task.sleep(for: .seconds(5))
                if !model.testing, model.screen == .choose, scenePhase == .active,
                    let recent = try await model.api.recent(), model.screen == .choose, !model.busy
                {
                    notice = recent
                    try await Task.sleep(for: .milliseconds(6500))
                    notice = nil
                }
            } catch {}
        }
        .task(id: model.nextExpiry) {
            guard let expiry = model.nextExpiry else { return }
            do {
                try await Task.sleep(for: .seconds(max(0, expiry / 1000 - Date().timeIntervalSince1970)))
                model.expireIfNeeded()
            } catch {}
        }
        .onChange(of: model.screen) { notice = nil }
        .onChange(of: scenePhase) {
            if scenePhase == .active { model.resume() }
            if scenePhase == .background { model.background() }
        }
        .privacySensitive(!model.demo)
        .overlay { if !model.demo && scenePhase == .background { D.paper.ignoresSafeArea() } }
    }

    private var menu: some View {
        Menu {
            Button("Merge GPX files", systemImage: "doc.on.doc") { model.open(.files) }
            Button("Help & guides", systemImage: "questionmark.circle") { showHelp = true }
            Button("Privacy preferences", systemImage: "hand.raised") { showSettings = true }
            if !model.demo {
                Section(model.workspace?.firstname ?? "Account") {
                    Button("Sign out", systemImage: "rectangle.portrait.and.arrow.right") {
                        Task { await model.signOut(disconnect: false) }
                    }
                    Button("Remove connection", systemImage: "link.badge.minus", role: .destructive) {
                        disconnect = true
                    }
                }
            }
        } label: {
            Image(systemName: "ellipsis")
        }.disabled(model.busy || model.sending)
            .accessibilityLabel(model.demo ? "More options" : "Account and options")
    }

    private var help: some View {
        NavigationStack {
            List {
                Section("Using Stitch") {
                    Copy(
                        text:
                            "Choose two to eight recordings of the same sport. Check the gaps, name your activity, then save a file or confirm an upload. Stitch never removes originals."
                    )
                    resource("Watch the video", "videos/merge-strava-activities", .video_click)
                    resource(
                        "How to merge activities", "guides/merge-strava-activities", .guide_click, .footer)
                    resource("Fix an accidentally stopped run", "guides/combine-strava-runs", .guide_click)
                    resource("Combine a split ride", "guides/combine-strava-rides", .guide_click)
                    resource("Resolve a duplicate", "guides/strava-duplicate-upload", .guide_click)
                }
                Section {
                    Link("Privacy & your data", destination: StitchAPI.origin.appending(path: "privacy"))
                    Link("Terms of service", destination: StitchAPI.origin.appending(path: "terms"))
                    Link("AI assistants", destination: StitchAPI.origin.appending(path: "agents"))
                    Link("Support", destination: URL(string: "https://stravastitch.com/privacy#support")!)
                }
                Section {
                    Link(destination: URL(string: "https://www.strava.com")!) {
                        Image("StravaPoweredBy").resizable().scaledToFit().frame(width: 132)
                    }.accessibilityLabel("Powered by Strava")
                }
            }.navigationTitle("Help & guides").toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Done") { showHelp = false } }
            }
        }
    }

    private func resource(
        _ title: String, _ path: String, _ event: StitchAPI.Event, _ placement: StitchAPI.Placement = .home
    ) -> some View {
        Link(title, destination: StitchAPI.origin.appending(path: path))
            .simultaneousGesture(TapGesture().onEnded { model.track(event, placement) })
    }

    private var settings: some View {
        NavigationStack {
            List {
                Section {
                    Toggle("Exclude this device from interaction counts", isOn: $model.excluded).disabled(
                        model.testing)
                } footer: {
                    Text(
                        "Stitch counts interactions, timing ranges and outcomes. Analytics exclude your name, activity details, searches, photos and GPS. This setting remains after sign-out."
                    )
                }
                Section {
                    Link("Privacy & your data", destination: StitchAPI.origin.appending(path: "privacy"))
                } footer: {
                    Text(
                        "Map requests show the viewed area to our hosting provider. Exported files stay where you save them."
                    )
                }
            }.navigationTitle("Privacy").toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Done") { showSettings = false } }
            }
        }.presentationDetents([.medium, .large])
    }
    private func toast(_ age: String) -> some View {
        HStack(spacing: 10) {
            Image("ToastPatch").resizable().frame(width: D.patchSize, height: D.patchSize)
                .rotationEffect(.degrees(-5)).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 4) {
                Text("Someone stitched a route").font(D.font(14, 750)).foregroundStyle(D.green)
                Text(age).font(D.font(12, 480)).foregroundStyle(D.toastTime)
            }
            Spacer()
            Button {
                notice = nil
            } label: {
                Image(systemName: "xmark").frame(width: 44, height: 44)
            }.accessibilityLabel("Dismiss notification")
        }.padding(12).background(D.toast, in: RoundedRectangle(cornerRadius: D.toastRadius))
            .overlay(RoundedRectangle(cornerRadius: D.toastRadius).strokeBorder(D.toastBorder))
            .shadow(color: .black.opacity(0.1), radius: 14, y: 4).padding(12)
    }
}
