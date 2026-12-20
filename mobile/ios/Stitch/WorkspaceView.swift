import SwiftUI

struct WorkspaceView: View {
    @EnvironmentObject private var model: StitchModel
    @State private var search = ""

    private var activities: [Activity] {
        model.demo ? Preview.demo.activities : model.workspace?.activities ?? []
    }
    private var matches: [Activity] {
        if search.isEmpty { return activities }
        return activities.filter {
            "\($0.name) \($0.day) \($0.sportName)".localizedCaseInsensitiveContains(search)
        }
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 22) {
            route
            picker
            if let recent = model.workspace?.recent, !recent.isEmpty {
                VStack(alignment: .leading, spacing: 12) {
                    Heading(text: "Pick up where you left off")
                    ForEach(recent) { item in
                        Button {
                            Task { await model.review(recent: item.id) }
                        } label: {
                            HStack {
                                Text(item.title).font(D.font(14, 600)).multilineTextAlignment(.leading)
                                Spacer()
                                Text(
                                    item.state == .complete
                                        ? "Uploaded" : item.state == .ready ? "Ready to review" : "Continue"
                                )
                                .font(D.font(11)).foregroundStyle(D.green)
                                Image(systemName: "arrow.right")
                            }.frame(minHeight: 44)
                        }.buttonStyle(Press()).disabled(model.busy)
                        Divider()
                    }
                }
            }
        }
        .onChange(of: model.workspace?.page) { search = "" }
        .task(id: search) {
            guard !model.demo, !search.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return }
            do { try await Task.sleep(for: .milliseconds(500)) } catch { return }
            if matches.isEmpty { model.once(.selection_empty_search) }
        }
    }

    private var route: some View {
        VStack(alignment: .leading, spacing: 0) {
            RouteMap(activities: model.chosen)
            Totals(
                distance: model.chosen.reduce(0) { $0 + $1.distance },
                moving: model.chosen.reduce(0) { $0 + $1.moving }
            )
            .padding(.top, 23).padding(.bottom, 20)
            Divider()
            VStack(alignment: .leading, spacing: 12) {
                if !model.chosen.isEmpty {
                    LazyVGrid(
                        columns: [GridItem(.adaptive(minimum: 56), alignment: .leading)], alignment: .leading
                    ) {
                        ForEach(Array(model.chosen.indices), id: \.self) { index in
                            HStack(spacing: 5) {
                                Circle().fill(D.routes[index]).frame(width: 6, height: 6)
                                Text("Part \(index+1)").font(D.font(10))
                            }
                        }
                    }
                }
                Text(
                    model.demo
                        ? "Illustrative sample · no account needed" : "Preview uses Strava’s route summaries."
                )
                .font(D.font(10))
            }.foregroundStyle(D.caption).padding(.top, 14)
        }
    }
    private var instruction: String {
        guard let first = model.chosen.first,
            activities.contains(where: { $0.unavailable == nil && $0.sport != first.sport })
        else { return "Choose two to eight activities of the same sport. We’ll put them in order." }
        return "Only \(first.sportName) activities can be added. Clear your selection to switch sports."
    }
    private var picker: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Heading(
                    text: model.demo ? "Try it with a sample ride" : "Your activities", size: D.headingSize)
                Spacer()
                Text("\(activities.count)").font(D.font(10)).foregroundStyle(D.label)
                    .padding(5).background(D.badge, in: RoundedRectangle(cornerRadius: 4))
            }
            Text(instruction).font(D.font(12)).foregroundStyle(D.caption).lineSpacing(4)
                .fixedSize(horizontal: false, vertical: true)
            if model.demo {
                HStack {
                    Text("EXAMPLE ACTIVITIES").tracking(1)
                    Spacer()
                    Text("Peak District, UK")
                }.font(D.font(10, 600)).foregroundStyle(D.label)
                    .padding(12).background(D.demoBackground, in: RoundedRectangle(cornerRadius: D.rowRadius))
                    .overlay(RoundedRectangle(cornerRadius: D.rowRadius).strokeBorder(D.demoBorder))
            } else {
                HStack {
                    Image(systemName: "magnifyingglass")
                    TextField("Search by name, date, or sport…", text: $search).autocorrectionDisabled()
                    if !search.isEmpty {
                        Button {
                            search = ""
                        } label: {
                            Image(systemName: "xmark.circle.fill")
                        }
                        .accessibilityLabel("Clear search")
                    }
                }.font(D.font(13)).foregroundStyle(D.body).padding(.horizontal, 12).frame(minHeight: 44)
                    .background(D.search, in: RoundedRectangle(cornerRadius: D.searchRadius))
            }
            if matches.isEmpty {
                if model.busy {
                    ProgressView("Reading your activities…")
                } else if !model.demo && model.workspace == nil {
                    Button("Reload activities") { Task { await model.refresh() } }.frame(minHeight: 44)
                } else {
                    Copy(
                        text: activities.isEmpty
                            ? "No activities here yet. Try another page or record an activity in Strava."
                            : "No matches. Try a different name, date or sport.")
                }
            } else if model.demo {
                rows
            } else {
                ScrollView { rows }.frame(height: min(390, CGFloat(matches.count) * 144))
            }
            if let workspace = model.workspace, workspace.hasMore || workspace.page > 1 {
                HStack {
                    if workspace.page > 1 { Button("← Newer") { page(workspace.page - 1) } }
                    Spacer()
                    Text("Page \(workspace.page)")
                    Spacer()
                    if workspace.hasMore { Button("Older →") { page(workspace.page + 1) } }
                }.font(D.font(12, 600)).frame(minHeight: 44).disabled(model.busy)
            }
            Divider()
            HStack {
                Text(
                    model.chosen.count == 1
                        ? "1 activity selected" : "\(model.chosen.count) activities selected"
                )
                .font(D.font(12)).foregroundStyle(D.caption)
                Spacer()
                if !model.chosen.isEmpty {
                    Button("Clear selection") { model.chosen = [] }.font(D.font(12, 550)).disabled(model.busy)
                }
            }.frame(minHeight: 44)
            ActionButton(
                title: model.demo ? "Review this join" : "Preview stitched activity",
                pending: model.busy, disabled: model.chosen.count < 2
            ) {
                Task { await model.review() }
            }.accessibilityIdentifier("review-selection")
        }.panel()
    }
    private func page(_ page: Int) {
        Task {
            await model.refresh(page)
            model.track(.page_view)
        }
    }
    private var rows: some View {
        LazyVStack(spacing: 4) {
            ForEach(matches) { activity in
                let index = model.chosen.firstIndex(where: { $0.id == activity.id })
                let block = activity.blocked(by: model.chosen)
                Button {
                    model.toggle(activity)
                } label: {
                    ActivityRow(activity: activity, index: index, block: block)
                }
                .buttonStyle(Press())
                .accessibilityValue(index != nil ? "Selected" : block?.caption ?? "Not selected")
                .accessibilityHint(
                    block != nil ? "Unavailable for this selection." : "Double tap to change selection."
                )
                .accessibilityAddTraits(index != nil ? .isSelected : [])
                .disabled(model.busy)
            }
        }.padding(.horizontal, -10)
    }
}

private struct ActivityRow: View {
    let activity: Activity
    let index: Int?
    let block: Activity.Block?
    var body: some View {
        HStack(alignment: .center, spacing: 12) {
            if block != nil {
                Image(systemName: "lock").font(.footnote).frame(width: 17).foregroundStyle(D.unavailable)
            } else {
                Checkmark(checked: index != nil)
            }
            VStack(alignment: .leading, spacing: 7) {
                HStack {
                    Text("\(activity.day) · \(activity.time)")
                    Spacer()
                    Text(index.map { "PART \($0 + 1)" } ?? activity.sportName)
                        .font(D.font(10, 600)).tracking(0.4)
                        .foregroundStyle(index.map { D.labels[$0] } ?? D.label)
                }.font(D.font(10)).foregroundStyle(D.caption)
                Text(activity.name).font(D.font(D.rowTitleSize, 600))
                if index != nil { Text(activity.sportName).font(D.font(11)).foregroundStyle(D.label) }
                HStack(spacing: 14) {
                    Text("\(km(activity.distance)) km")
                    Text(duration(activity.moving))
                    Text("\(Int(activity.elevation.rounded())) m ↗︎")
                }.font(D.font(11)).foregroundStyle(D.caption)
                if let block, block != .sport {
                    Text(block.caption).font(D.font(11, 500)).foregroundStyle(D.reason)
                }
            }.frame(maxWidth: .infinity, alignment: .leading)
        }.padding(D.rowPadding).multilineTextAlignment(.leading)
            .opacity(block == nil ? 1 : 0.66)
            .background(index == nil ? D.white : D.selected, in: RoundedRectangle(cornerRadius: D.rowRadius))
            .overlay(
                RoundedRectangle(cornerRadius: D.rowRadius).strokeBorder(
                    index == nil ? .clear : D.selectedBorder)
            )
            .contentShape(Rectangle())
    }
}
