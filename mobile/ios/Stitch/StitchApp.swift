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
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        GeometryReader { proxy in
            ScrollViewReader { scroll in
                ScrollView {
                    VStack(spacing: 0) {
                        header(width: proxy.size.width).id("home")
                        Divider()
                        VStack(alignment: .leading, spacing: 0) {
                            if model.screen == .files {
                                FileMergeView()
                            } else {
                                if model.demo || model.screen == .choose {
                                    introduction
                                } else {
                                    Button("← Choose activities") { model.open(.choose) }
                                        .font(D.font(13, 550)).padding(.vertical, 16)
                                    Heading(text: model.title, size: D.reviewSize)
                                    Text(
                                        "\(model.preview.activities.first?.sportName ?? "") · \(model.preview.activities.count) activities"
                                    )
                                    .font(D.font(13)).foregroundStyle(D.caption).padding(.vertical, 12)
                                }
                                steps.id("steps")
                                if let message = model.problem {
                                    Warning(message: message).id("error").padding(.bottom, 16)
                                }
                                Group {
                                    switch model.screen {
                                    case .choose: WorkspaceView()
                                    case .review: ReviewView()
                                    case .finish: FinishView()
                                    case .files: EmptyView()
                                    }
                                }.transition(.opacity.combined(with: .offset(y: reduceMotion ? 0 : 6)))
                                if model.screen == .choose {
                                    if model.demo { connectPanel.padding(.top, 32) }
                                    guides
                                }
                            }
                            footer
                        }
                        .padding(.horizontal, proxy.size.width <= 460 ? D.gutter : 24)
                        .frame(maxWidth: 720)
                    }
                }
                .scrollDismissesKeyboard(.interactively)
                .onChange(of: model.screen) {
                    let destination = model.screen == .choose || model.screen == .files ? "home" : "steps"
                    withAnimation(reduceMotion ? nil : D.ease) { scroll.scrollTo(destination, anchor: .top) }
                    notice = nil
                }
                .onChange(of: model.problem) {
                    if model.problem != nil && model.screen != .files {
                        scroll.scrollTo("error", anchor: .center)
                    }
                }
                .onChange(of: model.sending) {
                    if model.sending && model.screen == .finish { scroll.scrollTo("steps", anchor: .top) }
                }
                .onChange(of: model.demo) { scroll.scrollTo("home", anchor: .top) }
                .onChange(of: model.workspace?.page) {
                    if !model.demo { scroll.scrollTo("steps", anchor: .top) }
                }
                .overlay(alignment: .bottom) {
                    if let notice {
                        toast(notice).transition(
                            reduceMotion ? .opacity : .move(edge: .bottom).combined(with: .opacity))
                    }
                }
                .animation(reduceMotion ? nil : (notice == nil ? D.toastOut : D.toastIn), value: notice)
            }
        }
        .background(D.paper)
        .foregroundStyle(D.ink)
        .font(D.font(13))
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
        .modifier(
            ExportModifier(
                file: Binding(
                    get: { model.showRemoval ? nil : model.file },
                    set: { if !model.showRemoval { model.file = $0 } })
            ) { backup in
                if backup { model.storageFailure() }
                model.problem = "Couldn’t save this file. Check the free space on your device."
            }
        )
        .task {
            guard !started else { return }
            started = true
            await model.start()
            do {
                try await Task.sleep(for: .seconds(5))
                if !model.testing,
                    model.screen == .choose, scenePhase == .active, let recent = try await model.api.recent(),
                    model.screen == .choose, !model.busy
                {
                    notice = recent
                    try await Task.sleep(for: .milliseconds(6500))
                    notice = nil
                }
            } catch { /* The community notice is optional. */  }
        }
        .task(id: model.nextExpiry) {
            guard let expiry = model.nextExpiry else { return }
            let wait = max(0, expiry / 1000 - Date().timeIntervalSince1970)
            do {
                try await Task.sleep(for: .seconds(wait))
                model.expireIfNeeded()
            } catch {}
        }
        .onChange(of: scenePhase) {
            if scenePhase == .active { model.expireIfNeeded() }
        }
        .privacySensitive(!model.demo)
        .overlay { if !model.demo && scenePhase == .background { D.paper.ignoresSafeArea() } }
    }

    private func header(width: CGFloat) -> some View {
        HStack(spacing: 12) {
            Button {
                model.open(.choose)
            } label: {
                HStack(spacing: 8) {
                    Image("StitchMark").resizable().scaledToFit().frame(width: 24, height: 32)
                    Text("stitch").font(D.font(D.brandSize, 650)).tracking(-1.8)
                        .lineLimit(1).minimumScaleFactor(0.8).dynamicTypeSize(...DynamicTypeSize.xxLarge)
                }.frame(minHeight: 44)
            }.buttonStyle(Press()).accessibilityLabel("Stitch home").accessibilityIdentifier("home")
            Spacer(minLength: 0)
            if model.demo {
                Connect(source: .header, width: min(208, max(156, width * 0.48)))
            } else {
                Menu {
                    Button("Privacy preferences") { showSettings = true }
                    Button("Sign out") { Task { await model.signOut(disconnect: false) } }
                    Button("Remove connection", role: .destructive) { disconnect = true }
                } label: {
                    HStack(spacing: 7) {
                        Text(String((model.workspace?.firstname ?? "S").prefix(1)))
                            .frame(width: 29, height: 29).background(D.note, in: Circle())
                        Text(model.workspace?.firstname ?? "Account").lineLimit(1)
                        Image(systemName: "chevron.down")
                    }.font(D.font(12, 550)).frame(minHeight: 44)
                }.disabled(model.busy || model.sending)
            }
        }.padding(.horizontal, width <= 460 ? D.gutter : 24).frame(minHeight: D.headerHeight)
    }

    private var introduction: some View {
        VStack(alignment: .leading, spacing: 22) {
            ViewThatFits(in: .horizontal) {
                VStack(alignment: .leading, spacing: -9) {
                    Text("Combine your")
                    Text("Strava activities in").foregroundStyle(D.accent)
                    Text("seconds").foregroundStyle(D.accent)
                }.fixedSize().accessibilityElement(children: .combine)
                (Text("Combine your\n") + Text("Strava activities in seconds").foregroundColor(D.accent))
                    .fixedSize(horizontal: false, vertical: true)
            }.font(D.font(D.heroSize, 500)).tracking(-1.8).accessibilityAddTraits(.isHeader)
                .dynamicTypeSize(...DynamicTypeSize.accessibility1)
            (Text(
                "A split run. A paused ride. An accidental finish.\nStitch activities of the same sport into one merged Strava activity. "
            ) + Text("Free to use, always.").font(D.font(D.introSize, 700))
                + Text(" Privacy first, from preview to upload."))
                .font(D.font(D.introSize, 450)).foregroundStyle(D.intro).lineSpacing(5)
                .fixedSize(horizontal: false, vertical: true)
        }.frame(maxWidth: .infinity, alignment: .leading).padding(.top, 40).padding(.bottom, 36)
    }

    private var steps: some View {
        VStack(alignment: .leading, spacing: 8) {
            let layout =
                typeSize > .accessibility3
                ? AnyLayout(VStackLayout(alignment: .leading, spacing: 4))
                : AnyLayout(HStackLayout(alignment: .top, spacing: D.stepGap))
            layout {
                tab(1, "Choose activities", .choose)
                tab(2, "Review the join", .review)
                tab(3, "Bring it together", .finish)
            }
            if model.demo {
                Text("These are sample activities. No account is needed.")
                    .font(D.font(11)).foregroundStyle(D.step)
            }
        }.padding(.bottom, 24)
    }

    private func tab(_ index: Int, _ label: String, _ destination: StitchModel.Screen) -> some View {
        let active = destination == model.screen
        let allowed = model.demo || destination == .choose || model.screen != .choose
        return Button {
            if allowed { model.open(destination) }
        } label: {
            let layout =
                typeSize > .accessibility3
                ? AnyLayout(HStackLayout(spacing: 8))
                : AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
            layout {
                Text("\(index)").font(D.font(11, 500))
                    .frame(minWidth: D.stepSize, minHeight: D.stepSize)
                    .background(active ? D.stepBackground : D.white, in: Circle())
                    .overlay(Circle().strokeBorder(active ? D.stepBackground : D.stepBorder))
                Text(label).font(D.font(D.stepFontSize, active ? 600 : 500))
                    .fixedSize(horizontal: false, vertical: true)
                    .minimumScaleFactor(0.9).multilineTextAlignment(.leading)
            }.padding(.vertical, 9).frame(maxWidth: .infinity, alignment: .leading)
                .foregroundStyle(active ? D.green : D.step)
                .overlay(alignment: .bottom) { Rectangle().fill(active ? D.green : .clear).frame(height: 2) }
                .contentShape(Rectangle())
        }.buttonStyle(Press()).disabled(!allowed || model.sending)
            .accessibilityIdentifier("step-\(index)").accessibilityAddTraits(active ? .isSelected : [])
    }

    private var connectPanel: some View {
        VStack(alignment: .leading, spacing: 14) {
            Heading(text: "Ready for your own activities?")
            Copy(
                text:
                    "Connect Strava to stitch your own runs, rides, swims and more. Choose activities of the same sport and preview the join."
            )
            Copy(
                text:
                    "Only you see your previews in Stitch. Nothing uploads until you confirm, and your originals stay untouched."
            )
            Connect(source: .home)
            Text("Free to use, always.").font(D.font(12, 600))
        }.panel(background: D.finish)
    }

    private var guides: some View {
        VStack(alignment: .leading, spacing: 16) {
            Heading(text: "How to combine\nStrava activities into one", size: 29)
            Copy(
                text:
                    "Choose two to eight recorded activities of the same sport. Review the route and pauses, then save the merged file or confirm an upload to Strava."
            )
            Button("Merge GPX files on this device →") { model.open(.files) }.accessibilityIdentifier(
                "merge-files")
            resource("Watch the video (1:02)", "videos/merge-strava-activities", .video_click)
            resource("Read the merge guide", "guides/merge-strava-activities", .guide_click)
            resource("Fix an accidentally stopped run", "guides/combine-strava-runs", .guide_click)
            resource("Combine a split ride", "guides/combine-strava-rides", .guide_click)
            resource("Resolve a duplicate upload", "guides/strava-duplicate-upload", .guide_click)
        }.font(D.font(14, 600)).padding(.vertical, 38)
    }
    private func resource(
        _ title: String, _ path: String, _ event: StitchAPI.Event, _ placement: StitchAPI.Placement = .home
    ) -> some View {
        Link(title + " ↗︎", destination: StitchAPI.origin.appending(path: path))
            .simultaneousGesture(TapGesture().onEnded { model.track(event, placement) })
    }

    private var footer: some View {
        VStack(alignment: .leading, spacing: 16) {
            Divider()
            Link(destination: URL(string: "https://www.strava.com")!) {
                Image("StravaPoweredBy").resizable().scaledToFit().frame(width: 132)
            }.accessibilityLabel("Powered by Strava")
            resource("How to merge activities", "guides/merge-strava-activities", .guide_click, .footer)
            Button("Privacy preferences") { showSettings = true }
            Link("Privacy & your data", destination: StitchAPI.origin.appending(path: "privacy"))
            Link("Terms of service", destination: StitchAPI.origin.appending(path: "terms"))
            Link("AI assistants", destination: StitchAPI.origin.appending(path: "agents"))
            Link("Support", destination: URL(string: "https://stravastitch.com/privacy#support")!)
            if !model.demo {
                Button("Sign out") { Task { await model.signOut(disconnect: false) } }
                    .disabled(model.busy || model.sending)
                Button("Remove connection", role: .destructive) { disconnect = true }
                    .disabled(model.busy || model.sending)
            }
            if typeSize.isAccessibilitySize {
                Text("Free merging. Forever.").font(D.font(14, 650)).foregroundStyle(D.green)
            }
        }.font(D.font(13, 500)).padding(.vertical, 28)
            .overlay(alignment: .bottomTrailing) {
                if !typeSize.isAccessibilitySize {
                    VStack(spacing: 1) {
                        Text("Free merging. Forever.").font(D.font(14, 650)).tracking(-0.2)
                        Text("Merge in seconds").font(D.font(11, 500)).tracking(0.6)
                    }.foregroundStyle(.white).frame(width: 310, height: 57)
                        .overlay(
                            Rectangle().strokeBorder(
                                .white.opacity(0.55), style: StrokeStyle(lineWidth: 1, dash: [4, 4])
                            ).padding(.vertical, 7)
                        )
                        .background(D.green).rotationEffect(.degrees(-45))
                        .offset(x: 24, y: 29).frame(width: 184, height: 184).clipped().offset(x: D.gutter)
                        .allowsHitTesting(false)
                }
            }
    }
    private var settings: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Heading(text: "Privacy preferences")
                Toggle("Exclude this device from interaction counts", isOn: $model.excluded).disabled(
                    model.testing
                )
                .font(D.font(15, 600))
                Copy(
                    text:
                        "We count interactions, time ranges and outcomes using fixed labels. Analytics never include your name, search terms, photos, activity details or GPS routes. This setting stays in place after sign-out."
                )
                Copy(
                    text:
                        "Stitch’s map requests show the area being viewed to our hosting provider. Files you export remain where you save them after signing out."
                )
                Link("Read the privacy notice ↗︎", destination: StitchAPI.origin.appending(path: "privacy"))
                ActionButton(title: "Done") { showSettings = false }
            }.padding(24)
        }.presentationDetents(typeSize.isAccessibilitySize ? [.large] : [.medium, .large])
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
