import SwiftUI

struct WorkspaceView: View {
    @EnvironmentObject private var model: StitchModel
    @State private var query = ""
    @FocusState private var searching: Bool
    @State private var showRecent = false
    @State private var resumeID: String?

    private var groups: [Activity.Group] {
        Activity.groups(model.activities, matching: query)
    }

    var body: some View {
        List {
            VStack(alignment: .leading, spacing: 13) {
                Text("Your activities").font(D.font(30, 700)).tracking(-1.1)
                    .accessibilityAddTraits(.isHeader)
                HStack(spacing: 10) {
                    Image(systemName: "magnifyingglass").accessibilityHidden(true)
                    TextField("Search by name, date or sport", text: $query)
                        .focused($searching).autocorrectionDisabled()
                        .submitLabel(.search)
                    if !query.isEmpty {
                        Button {
                            query = ""
                        } label: {
                            Image(systemName: "xmark.circle.fill").frame(width: 44, height: 44).contentShape(
                                Rectangle()
                            ).padding(-11)
                        }
                        .accessibilityLabel("Clear search").buttonStyle(.plain)
                    }
                }.font(D.font(16)).foregroundStyle(Color.stitchText)
                    .padding(.horizontal, 14).padding(.vertical, 11).frame(minHeight: 44)
                    .background(D.green.opacity(0.06), in: RoundedRectangle(cornerRadius: 14))
                if !searching, let recent = model.workspace?.recent, !recent.isEmpty {
                    recentButton(recent)
                }
            }
            .listRowInsets(EdgeInsets(top: 2, leading: 0, bottom: 0, trailing: 0))
            .listRowBackground(Color.clear)
            if groups.isEmpty { emptyState }
            ForEach(groups) { group in
                Section {
                    ForEach(group.activities) { activity in
                        PickerRow(activity: activity)
                            .listRowInsets(EdgeInsets(top: 0, leading: 14, bottom: 0, trailing: 14))
                    }
                } header: {
                    Text(group.title).font(D.font(14, 600)).foregroundStyle(Color.stitchText).textCase(nil)
                        .accessibilityAddTraits(.isHeader)
                }
            }
            if let workspace = model.workspace, workspace.hasMore || workspace.page > 1 {
                HStack {
                    if workspace.page > 1 { Button("Newer") { page(workspace.page - 1) } }
                    Spacer()
                    Text("Page \(workspace.page)").foregroundStyle(D.caption)
                    Spacer()
                    if workspace.hasMore { Button("Older") { page(workspace.page + 1) } }
                }.buttonStyle(.borderless).frame(minHeight: 40).disabled(model.busy)
            }
        }
        .listStyle(.insetGrouped).contentMargins(.top, 8, for: .scrollContent)
        .listSectionSpacing(10)
        .scrollContentBackground(.hidden).background(Color.stitchPaper.ignoresSafeArea())
        .scrollDismissesKeyboard(.interactively)
        .refreshable { await model.refresh(model.workspace?.page ?? 1) }
        .safeAreaInset(edge: .bottom, spacing: 0) { if !searching { SelectionDock() } }
        .toolbar {
            ToolbarItemGroup(placement: .keyboard) {
                Spacer()
                Button("Done") { searching = false }
            }
        }
        .sensoryFeedback(.selection, trigger: model.chosen.map(\.id))
        .onChange(of: model.workspace?.page) {
            query = ""
            searching = false
        }
        .task(id: query) {
            guard !query.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return }
            do { try await Task.sleep(for: .milliseconds(500)) } catch { return }
            if groups.isEmpty { model.once(.selection_empty_search) }
        }
        .sheet(
            isPresented: $showRecent,
            onDismiss: {
                if let id = resumeID {
                    resumeID = nil
                    Task { await model.review(recent: id) }
                }
            }
        ) {
            NavigationStack {
                List(model.workspace?.recent ?? []) { item in
                    Button {
                        resumeID = item.id
                        showRecent = false
                    } label: {
                        HStack(spacing: 13) {
                            Image(
                                systemName: item.state == .complete
                                    ? "checkmark.circle.fill" : "clock.arrow.circlepath")
                            VStack(alignment: .leading, spacing: 4) {
                                Text(item.title).font(D.font(16, 650))
                                Text(item.state == .ready ? "Resume review" : item.state.heading)
                                    .font(D.font(14)).foregroundStyle(Color.stitchText)
                            }
                            Spacer()
                            Image(systemName: "chevron.right").font(.footnote)
                        }.padding(.vertical, 5)
                    }
                }.navigationTitle("Recent stitches").toolbar { Button("Done") { showRecent = false } }
            }.presentationDetents([.medium, .large])
        }
    }

    private func recentButton(_ items: [Workspace.Recent]) -> some View {
        let phases: [(String, Int)] = [
            ("processing", items.filter { $0.state.waiting }.count),
            ("ready to review", items.filter { $0.state == .ready }.count),
            ("complete", items.filter { $0.state == .complete }.count),
            (
                "need attention",
                items.filter { !$0.state.waiting && $0.state != .ready && $0.state != .complete }.count
            ),
        ]
        return Button {
            showRecent = true
        } label: {
            HStack(spacing: 12) {
                Image(systemName: "clock.arrow.circlepath").font(.system(size: 21, weight: .medium))
                VStack(alignment: .leading, spacing: 2) {
                    Text("Recent stitches").font(D.font(16, 650))
                    Text(phases.filter { $0.1 > 0 }.map { "\($0.1) \($0.0)" }.joined(separator: " · "))
                        .font(D.font(13, 450)).foregroundStyle(Color.stitchText)
                }
                Spacer()
                Image(systemName: "chevron.right").font(.footnote.weight(.semibold))
            }
            .foregroundStyle(D.green).padding(.horizontal, 14).padding(.vertical, 9)
            .background(Color.sprig, in: RoundedRectangle(cornerRadius: 17))
        }.buttonStyle(.plain).disabled(model.busy).accessibilityIdentifier("recent-stitches")
    }

    @ViewBuilder private var emptyState: some View {
        if model.busy {
            HStack {
                Spacer()
                ProgressView("Loading activities")
                Spacer()
            }.padding(.vertical, 22)
        } else if !query.isEmpty {
            ContentUnavailableView.search(text: query)
        } else {
            VStack(spacing: 16) {
                ContentUnavailableView(
                    "No activities here", systemImage: "figure.outdoor.cycle",
                    description: Text("Refresh this page or try a different date."))
                Button("Reload activities") { page(model.workspace?.page ?? 1) }
            }.padding(.bottom, 15)
        }
    }
    private func page(_ number: Int) {
        Task {
            await model.refresh(number)
            model.track(.page_view)
        }
    }
}

struct SelectionDock: View {
    var compact = false
    @EnvironmentObject private var model: StitchModel
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.dynamicTypeSize) private var typeSize
    var body: some View {
        let n = model.chosen.count
        let distance = km(model.chosen.reduce(0) { $0 + $1.distance })
        let time = shortDuration(model.chosen.reduce(0) { $0 + $1.moving })
        let stack =
            typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 3)) : AnyLayout(HStackLayout())
        return ActionDock {
            if !compact {
                stack {
                    Text("\(n) selected").font(D.font(15, 650)).contentTransition(.numericText())
                    if !typeSize.isAccessibilitySize { Spacer(minLength: 0) }
                    if n > 0 {
                        Text("\(distance) km · \(time)").font(D.font(15, 600)).contentTransition(
                            .numericText())
                        if !model.demo {
                            Button {
                                model.chosen = []
                            } label: {
                                Image(systemName: "xmark.circle.fill").font(.title3).frame(
                                    width: 44, height: 44
                                )
                                .contentShape(Rectangle()).padding(-9)
                            }
                            .accessibilityLabel("Clear selection").disabled(model.busy)
                        }
                    } else if !model.demo {
                        Text("Choose 2–8 of one sport").font(D.font(14, 450))
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading).foregroundStyle(D.green)
                .animation(reduceMotion ? nil : .snappy, value: n)
            }
            ActionButton(
                title: model.busy ? "Please wait…" : "Review stitch", pending: model.busy,
                disabled: n < 2 && !model.busy
            ) {
                Task { await model.review() }
            }.accessibilityIdentifier("review-selection")
        }
    }
}

private struct ActivityPress: ButtonStyle {
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.opacity(enabled && configuration.isPressed ? 0.72 : 1)
    }
}

struct PickerRow: View {
    @EnvironmentObject private var model: StitchModel
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let activity: Activity
    var sample = false
    var body: some View {
        let block = activity.blocked(by: model.chosen, demo: sample)
        let picked = model.chosen.firstIndex { $0.id == activity.id }
        let order = sample ? Preview.demo.activities.firstIndex { $0.id == activity.id } : picked
        let tint =
            picked != nil
            ? D.labels[(order ?? 0) % D.labels.count] : block == nil ? Color.stitchText : D.unavailable
        return Button {
            model.toggle(activity)
        } label: {
            HStack(spacing: 11) {
                if !typeSize.isAccessibilitySize { SportIcon(activity: activity, colour: tint) }
                VStack(alignment: .leading, spacing: 4) {
                    Text(activity.name).font(D.font(16, 640)).tracking(-0.3)
                        .foregroundStyle(block == nil ? Color.stitchInk : Color.stitchText)
                    Text(subtitle(block)).font(D.font(13, 460)).foregroundStyle(Color.stitchText)
                }.fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
                ZStack {
                    if let picked {
                        Circle().fill(tint)
                        if sample && model.chosen.count == 1 {
                            Image(systemName: "checkmark").font(.system(size: 14, weight: .bold))
                                .foregroundStyle(.white)
                        } else {
                            Text("\(picked+1)").font(D.font(14, 700)).foregroundStyle(.white)
                        }
                    } else if block != nil {
                        Image(systemName: "lock").font(.system(size: 15, weight: .medium)).foregroundStyle(
                            D.unavailable)
                    } else {
                        Circle().stroke(Color.stitchText.opacity(0.65), lineWidth: 1.3)
                    }
                }.frame(width: 27, height: 27).accessibilityHidden(true)
                    .animation(reduceMotion ? nil : .spring(duration: 0.23, bounce: 0.20), value: picked)
            }.padding(.vertical, 10).frame(minHeight: sample ? 79 : 70).contentShape(Rectangle())
        }
        .buttonStyle(ActivityPress())
        .accessibilityIdentifier("activity-\(activity.id)")
        .accessibilityValue(
            picked.map { sample && model.chosen.count == 1 ? "Selected" : "Selected, part \($0+1)" } ?? block?
                .caption ?? "Not selected"
        )
        .accessibilityHint(
            block != nil ? "Unavailable for this selection." : "Double tap to change selection."
        )
        .accessibilityAddTraits(picked != nil ? .isSelected : [])
        .disabled(model.busy || model.sending || block != nil)
        .overlay {
            if block != nil {
                Color.clear.contentShape(Rectangle())
                    .onTapGesture { model.toggle(activity) }
                    .accessibilityHidden(true)
            }
        }
    }
    private func subtitle(_ block: Activity.Block?) -> String {
        if let block {
            return (block == .sport ? activity.sportName : activity.time) + " · " + block.caption
        }
        return "\(activity.time) · \(activity.sportName) · \(km(activity.distance)) km"
    }
}
