import SwiftUI

struct WelcomeView: View {
    @EnvironmentObject private var model: StitchModel
    var body: some View {
        GeometryReader { proxy in
            let width = min(480, proxy.size.width - 44)
            let compact = proxy.size.height < 620
            ScrollView {
                VStack(spacing: 0) {
                    SampleRoute(cover: true)
                        .frame(width: width, height: min(width * 0.708, compact ? 183 : 270))
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel("Two sample rides, 13.53 and 12.98 kilometres.")
                        .padding(.top, 8)
                    Spacer(minLength: compact ? 16 : 36)
                    VStack(spacing: compact ? 10 : 16) {
                        VStack(spacing: -6) {
                            Text("Two recordings.")
                            Text("One activity.")
                        }
                        .font(D.font(compact ? 31 : 36, 720)).tracking(-1.45)
                        .fixedSize(horizontal: false, vertical: true).accessibilityElement(children: .combine)
                        .accessibilityAddTraits(.isHeader)
                        Text("Pick your activities, check the route and send one merged activity to Strava.")
                            .font(D.font(16, 420)).lineSpacing(3).tracking(-0.2).foregroundStyle(
                                Color.stitchText
                            )
                            .frame(maxWidth: 325).fixedSize(horizontal: false, vertical: true)
                    }.multilineTextAlignment(.center)
                    Spacer(minLength: compact ? 20 : 62)
                    Connect(source: .home, width: min(325, width)).padding(.bottom, 12)
                    Button("Try with sample rides") { model.startSample() }
                        .font(D.font(17, 650)).tracking(-0.35).foregroundStyle(D.green).frame(minHeight: 44)
                        .disabled(model.busy).accessibilityIdentifier("try-sample")
                    Text("No account needed").font(D.font(13, 450)).foregroundStyle(Color.stitchText)
                        .padding(.bottom, 14)
                }.frame(width: width).frame(minHeight: proxy.size.height).frame(maxWidth: .infinity)
            }.scrollBounceBehavior(.basedOnSize)
        }
        .background(Color.stitchPaper.ignoresSafeArea())
    }
}

struct SampleView: View {
    @EnvironmentObject private var model: StitchModel
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.dynamicTypeSize) private var type
    @Environment(\.horizontalSizeClass) private var horizontal
    @Environment(\.verticalSizeClass) private var vertical
    @GestureState private var panelDrag: CGFloat = 0
    @State private var detent: PresentationDetent = .height(385)
    @State private var showSheet = false
    @State private var reset = 0

    private let collapsed = PresentationDetent.height(70)

    var body: some View {
        GeometryReader { proxy in
            let safe = proxy.safeAreaInsets
            let height = proxy.size.height
            let floating = horizontal == .regular || vertical == .compact
            let width = min(405, max(270, proxy.size.width - 326))
            let medium = min(395, max(230, height - 205))
            let resting = PresentationDetent.height(medium)
            let target = type.isAccessibilitySize ? PresentationDetent.large : resting
            // The native sheet floats above the home button on compact devices.
            let gutter = detent == collapsed ? max(0, 26 - safe.bottom) : 0
            let covered = floating ? 0 : (detent == collapsed ? 70.0 : medium) + gutter
            let side = floating && detent != collapsed ? width + 26 : 0
            ZStack(alignment: .top) {
                SampleMap(
                    selected: Set(model.chosen.map(\.id)),
                    insets: UIEdgeInsets(
                        top: safe.top + 50, left: safe.leading + side, bottom: safe.bottom + covered + 35,
                        right: safe.trailing),
                    reset: reset, select: model.toggle
                )
                .ignoresSafeArea()
                LinearGradient(
                    colors: [.white.opacity(0.86), .white.opacity(0.55), .clear], startPoint: .top,
                    endPoint: .bottom
                )
                .frame(height: safe.top + 24).ignoresSafeArea().allowsHitTesting(false)
                VStack {
                    HStack {
                        Button {
                            model.open(.choose)
                        } label: {
                            Label("Exit sample", systemImage: "chevron.left")
                                .font(D.font(15, 650)).lineLimit(1).minimumScaleFactor(0.6).padding(
                                    .horizontal, 16
                                ).frame(minHeight: 44)
                                .background(.regularMaterial, in: Capsule())
                        }.accessibilityIdentifier("exit-sample")
                        Spacer()
                        Button {
                            reset += 1
                        } label: {
                            Image(systemName: "viewfinder")
                                .font(.system(size: 18, weight: .semibold)).frame(width: 44, height: 44)
                                .background(.regularMaterial, in: Circle())
                        }.accessibilityLabel("Fit both rides").accessibilityIdentifier("reset-sample-map")
                    }.foregroundStyle(D.green).buttonStyle(.plain).padding(.horizontal, 16)
                        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
                    Spacer(minLength: 0)
                    StitchBasemap.attribution.clipShape(Capsule())
                        .frame(maxWidth: .infinity, alignment: .trailing).padding(.trailing, 14)
                }.padding(.top, 5).padding(.bottom, covered + 6)
            }
            // Regular-width system sheets are centred over the map. Keep the same
            // ride controls docked beside it on iPad and landscape phones.
            .overlay(alignment: .bottomLeading) {
                if floating {
                    floatingList(resting: resting, height: height, width: width)
                }
            }
            .sheet(isPresented: $showSheet) {
                sampleList(resting: resting)
                    .background(Color.stitchPaper.ignoresSafeArea())
                    .presentationBackground(Color.stitchPaper)
                    .presentationDetents([collapsed, resting, .large], selection: $detent)
                    .presentationDragIndicator(.visible)
                    .presentationBackgroundInteraction(.enabled)
                    .presentationCompactAdaptation(.sheet)
                    .interactiveDismissDisabled()
            }
            .onAppear {
                detent = target
                showSheet = !floating && model.screen == .sample
            }
            .onChange(of: target) { detent = target }
            .onChange(of: floating) { showSheet = !floating && model.screen == .sample }
            .onChange(of: model.screen) { showSheet = !floating && model.screen == .sample }
        }
        .toolbar(.hidden, for: .navigationBar)
        .sensoryFeedback(.selection, trigger: model.chosen.map(\.id))
        .background(D.map.ignoresSafeArea())
    }

    private func floatingList(resting: PresentationDetent, height: CGFloat, width: CGFloat) -> some View {
        let maximum = max(185, height - 66)
        let base = detent == collapsed ? 70.0 : detent == .large ? maximum : min(maximum, 412)
        return sampleList(resting: resting, compact: maximum < 340)
            .frame(width: width, height: min(maximum, max(70, base - panelDrag)))
            .background(Color.stitchPaper)
            .clipShape(RoundedRectangle(cornerRadius: 26))
            .shadow(color: .black.opacity(0.11), radius: 9, y: 3)
            .overlay(alignment: .top) {
                Capsule().fill(.tertiary).frame(width: 40, height: 5).padding(.top, 8)
                    .frame(maxWidth: .infinity, alignment: .center).frame(height: 28)
                    .contentShape(Rectangle())
                    .gesture(
                        DragGesture().updating($panelDrag) { value, state, _ in
                            state = value.translation.height
                        }.onEnded { value in
                            let offset = value.predictedEndTranslation.height
                            guard abs(offset) > 35 else { return }
                            withAnimation(reduceMotion ? nil : .snappy) {
                                detent = offset > 0 ? collapsed : type.isAccessibilitySize ? .large : resting
                            }
                        }
                    )
                    .accessibilityHidden(true)
            }
            .padding(.leading, 13).padding(.bottom, 9)
    }

    private func sampleList(resting: PresentationDetent, compact: Bool = false) -> some View {
        let small = detent == collapsed
        return VStack(spacing: 0) {
            Button {
                withAnimation(reduceMotion ? nil : .snappy) {
                    detent = small ? type.isAccessibilitySize ? .large : resting : collapsed
                }
            } label: {
                HStack {
                    Text(small && type.isAccessibilitySize ? "Show rides" : "Select both rides")
                        .font(D.font(small || compact ? 20 : 25, 700)).tracking(-0.85)
                        .lineLimit(small || compact ? 1 : 2).minimumScaleFactor(0.46)
                        .multilineTextAlignment(.leading)
                        .accessibilityAddTraits(.isHeader)
                    Spacer()
                    Image(systemName: small ? "chevron.up" : "chevron.down")
                        .font(.system(size: 14, weight: .semibold)).foregroundStyle(D.green)
                }.frame(minHeight: 44).contentShape(Rectangle())
            }.buttonStyle(.plain).padding(.top, 17).padding(.horizontal, 22)
                .dynamicTypeSize(...DynamicTypeSize.xxLarge)
                .accessibilityLabel(
                    small ? "Select both rides, show rides" : "Select both rides, show more of the map"
                )
                .accessibilityIdentifier("sample-sheet")
            if !small {
                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        Text("Tap a route or a ride below.").font(D.font(14, 500))
                            .foregroundStyle(Color.stitchText).padding(.bottom, 8)
                        VStack(spacing: 0) {
                            ForEach(Array(model.activities.enumerated()), id: \.element.id) { index, item in
                                if index > 0 { Divider() }
                                PickerRow(activity: item, sample: true)
                            }
                        }.padding(.horizontal, 14).background(.white, in: RoundedRectangle(cornerRadius: 21))
                        Text("Sample only · Nothing goes to Strava.")
                            .font(D.font(14, 450)).foregroundStyle(Color.stitchText)
                            .frame(maxWidth: .infinity).multilineTextAlignment(.center)
                            .padding(.vertical, 12)
                    }.padding(.horizontal, 22)
                }.scrollBounceBehavior(.basedOnSize)
                SelectionDock(compact: compact)
            }
        }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
    }
}

struct SampleBadge: ToolbarContent {
    var body: some ToolbarContent {
        if #available(iOS 26, *) {
            ToolbarItem(placement: .topBarTrailing) { DemoTag().fixedSize() }.sharedBackgroundVisibility(
                .hidden)
        } else {
            ToolbarItem(placement: .topBarTrailing) { DemoTag() }
        }
    }
}

struct SampleResult: View {
    @EnvironmentObject private var model: StitchModel
    @State private var editing = false
    var body: some View {
        GeometryReader { proxy in
            let width = min(480, proxy.size.width - 44)
            let short = proxy.size.height < 650
            ScrollView {
                VStack(spacing: 0) {
                    SampleRoute(complete: true).frame(width: short ? 126 : 177, height: short ? 126 : 177)
                        .padding(.top, short ? 8 : 18)
                    Text("Sample rides merged").font(D.font(30, 700)).tracking(-1.1).multilineTextAlignment(
                        .center
                    )
                    .padding(.top, short ? 14 : 25).accessibilityAddTraits(.isHeader)
                    Text("Nothing was uploaded to Strava.").font(D.font(15, 450)).foregroundStyle(
                        Color.stitchText
                    )
                    .multilineTextAlignment(.center).padding(.top, 8)
                    ResultCard(
                        preview: .demo,
                        title: model.title == Preview.demo.title ? "Sunday in the Peaks" : model.title
                    )
                    .padding(.top, short ? 15 : 23)
                    Spacer(minLength: short ? 18 : 52)
                    Text("Ready to merge your own?").font(D.font(21, 650)).tracking(-0.5)
                        .multilineTextAlignment(.center).padding(.bottom, 16)
                    Connect(source: .example, width: min(325, width))
                    Button("Try again") { model.startSample() }
                        .font(D.font(17, 650)).foregroundStyle(D.green).frame(minHeight: 48)
                        .padding(.top, 8).disabled(model.busy).accessibilityIdentifier("try-again")
                }.frame(width: width).frame(minHeight: proxy.size.height).frame(maxWidth: .infinity)
            }.scrollBounceBehavior(.basedOnSize)
        }.navigationBarBackButtonHidden()
            .toolbar {
                WordmarkToolbar()
                if #available(iOS 26, *) {
                    ToolbarItem(placement: .topBarTrailing) { options }.sharedBackgroundVisibility(.hidden)
                } else {
                    ToolbarItem(placement: .topBarTrailing) { options }
                }
            }
            .background(Color.stitchPaper.ignoresSafeArea())
            .sheet(isPresented: $editing) {
                NavigationStack {
                    Form {
                        TextField("Activity title", text: $model.title, axis: .vertical)
                        TextField("Description", text: $model.story, axis: .vertical)
                        Text("Demo edits stay on this device and aren’t included in the sample GPX.")
                        Button("Reset example") {
                            model.title = Preview.demo.title
                            model.story = Preview.demo.description
                        }
                    }.navigationTitle("Sample details").toolbar { Button("Done") { editing = false } }
                }
            }
    }
    private var options: some View {
        Menu {
            Button("Edit sample details", systemImage: "pencil") { editing = true }
            Button("Download sample GPX", systemImage: "arrow.down.circle") {
                Task { await model.download("gpx") }
            }
            Button("Return to start", systemImage: "house") { model.open(.choose) }
        } label: {
            HStack(spacing: 5) {
                Text("Sample").font(D.font(13, 650))
                Image(systemName: "chevron.down").font(.system(size: 10, weight: .bold))
            }.padding(.horizontal, 11).padding(.vertical, 6).fixedSize().dynamicTypeSize(
                ...DynamicTypeSize.xxLarge
            )
            .foregroundStyle(D.green).background(Color.sprig, in: Capsule())
        }.accessibilityLabel("Sample options").disabled(model.busy)
    }
}

struct WordmarkToolbar: ToolbarContent {
    var body: some ToolbarContent {
        if #available(iOS 26, *) {
            ToolbarItem(placement: .topBarLeading) { Wordmark() }.sharedBackgroundVisibility(.hidden)
        } else {
            ToolbarItem(placement: .topBarLeading) { Wordmark() }
        }
    }
}

struct ResultCard: View {
    let preview: Preview
    let title: String
    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            HStack {
                Text(title).font(D.font(18, 650)).tracking(-0.5)
                Spacer()
                if let activity = preview.activities.first {
                    Image(systemName: activity.symbol).font(.system(size: 20, weight: .medium))
                }
            }
            if let first = preview.activities.first {
                Text("\(first.sampleDay) · \(first.sportName)").font(D.font(13, 450)).foregroundStyle(
                    Color.stitchText)
            }
            Stats(preview: preview).fixedSize(horizontal: false, vertical: true).padding(.top, 14)
        }.padding(18).frame(maxWidth: .infinity, alignment: .leading).fixedSize(
            horizontal: false, vertical: true
        ).background(.white, in: RoundedRectangle(cornerRadius: 22))
    }
}

struct Stats: View {
    let preview: Preview
    @Environment(\.dynamicTypeSize) private var typeSize
    var body: some View {
        let stack =
            typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 10))
            : AnyLayout(HStackLayout(alignment: .top, spacing: 2))
        stack {
            metric(km(preview.distance) + " km", "Distance").layoutPriority(2)
            if !typeSize.isAccessibilitySize { Spacer(minLength: 0) }
            metric(duration(preview.moving), "Moving time").layoutPriority(2)
            if !typeSize.isAccessibilitySize { Spacer(minLength: 0) }
            metric("\(Int(preview.elevation.rounded())) m", "Climbing")
        }
    }
    private func metric(_ value: String, _ label: String) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(value).font(D.font(20, 680)).tracking(-0.7).lineLimit(1).minimumScaleFactor(0.76).fixedSize(
                horizontal: false, vertical: true)
            Text(label).font(D.font(13, 450)).foregroundStyle(Color.stitchText)
        }.accessibilityElement(children: .combine)
    }
}
