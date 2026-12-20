import MapLibre
import SwiftUI

/// Coordinates never enter the map style or its requests. MapLibre draws the same
/// first-party PMTiles as the website while Canvas draws a separate path per part.
struct RouteGeometry {
    struct Segment {
        let colour: Color
        let points: [CGPoint]
    }
    let segments: [Segment]
    let bounds: CGRect
    init(_ activities: [Activity]) {
        var anchor: Double?
        var extent = CGRect.null
        var tracks: [Segment] = []
        for (i, a) in activities.enumerated() where a.coordinates.count > 1 {
            guard a.coordinates.allSatisfy({ $0.count == 2 && abs($0[0]) <= 90 && abs($0[1]) <= 180 }) else {
                continue
            }
            let points = a.coordinates.map { pair -> CGPoint in
                if anchor == nil { anchor = pair[1] }
                let lon = pair[1] + 360 * ((anchor! - pair[1]) / 360).rounded()
                let latitude = max(-85.0511287, min(85.0511287, pair[0])) * .pi / 180
                let point = CGPoint(x: (lon + 180) / 360, y: (1 - asinh(tan(latitude)) / .pi) / 2)
                extent = extent.union(CGRect(origin: point, size: .zero))
                return point
            }
            tracks.append(Segment(colour: D.routes[i % D.routes.count], points: points))
        }
        bounds = extent
        segments = tracks
    }
}

private struct Basemap: UIViewRepresentable {
    let center: CGPoint
    let zoom: Double

    func makeUIView(context: Context) -> MLNMapView {
        let map = MLNMapView(
            frame: CGRect(x: 0, y: 0, width: 360, height: 300),
            styleURL: Bundle.main.url(forResource: "basemap", withExtension: "json")!)
        map.logoView.isHidden = true
        map.attributionButton.isHidden = true
        map.compassView.isHidden = true
        map.isUserInteractionEnabled = false
        map.automaticallyAdjustsContentInset = false
        map.maximumZoomLevel = 18
        return map
    }

    func updateUIView(_ map: MLNMapView, context: Context) {
        let lat = atan(sinh(.pi * (1 - 2 * center.y))) * 180 / .pi
        let lng = (center.x - floor(center.x)) * 360 - 180
        map.setCenter(CLLocationCoordinate2D(latitude: lat, longitude: lng), zoomLevel: zoom, animated: false)
    }
}

struct RouteMap: View {
    let activities: [Activity]
    var review = false
    @State private var pan: CGSize = .zero
    @State private var zoom: Double = 0
    @GestureState private var drag: CGSize = .zero
    @GestureState private var magnification: CGFloat = 1

    var body: some View {
        let route = RouteGeometry(activities)
        ZStack {
            D.map
            if route.segments.isEmpty {
                Canvas { context, size in
                    var grid = Path()
                    for x in stride(from: 0.0, through: size.width, by: 40.0) {
                        grid.move(to: CGPoint(x: x, y: 0))
                        grid.addLine(to: CGPoint(x: x, y: size.height))
                    }
                    for y in stride(from: 0.0, through: size.height, by: 40.0) {
                        grid.move(to: CGPoint(x: 0, y: y))
                        grid.addLine(to: CGPoint(x: size.width, y: y))
                    }
                    context.stroke(grid, with: .color(D.label.opacity(0.08)), lineWidth: 1)
                }
                VStack(spacing: 10) {
                    Image(systemName: "arrow.up.right").font(.title2).foregroundStyle(D.green)
                    Text(activities.isEmpty ? "Every part takes shape here." : "No GPS route to preview.")
                        .font(D.font(18, 600))
                    Text(
                        activities.isEmpty
                            ? "Select activities to see their routes together."
                            : "Indoor activities can still be stitched when Strava has recorded timestamps."
                    )
                    .font(D.font(12)).foregroundStyle(D.body)
                }.padding(24).multilineTextAlignment(.center)
            } else {
                GeometryReader { proxy in
                    drawing(route, size: proxy.size)
                }
                VStack(alignment: .trailing, spacing: 12) {
                    Spacer()
                    if route.segments.count < activities.count {
                        Text("Some selected activities have no route to preview.").font(D.font(10))
                            .padding(6).background(
                                .white.opacity(0.94), in: RoundedRectangle(cornerRadius: 4)
                            )
                            .padding(.horizontal, 16)
                    }
                    HStack(spacing: 1) {
                        mapButton("plus", "Zoom in") { zoom = min(16, zoom + 1) }
                        mapButton("minus", "Zoom out") { zoom = max(-5, zoom - 1) }
                        mapButton("arrow.counterclockwise", "Reset map") { reset() }
                    }.background(D.line).clipShape(RoundedRectangle(cornerRadius: 5)).padding(.trailing, 16)
                    HStack(spacing: 4) {
                        Link(
                            "© OpenStreetMap contributors",
                            destination: URL(string: "https://www.openstreetmap.org/copyright")!)
                        Text("·")
                        Link("Protomaps", destination: URL(string: "https://protomaps.com")!)
                    }
                    .font(.system(size: 10)).padding(.horizontal, 7).padding(.vertical, 4)
                    .background(.white.opacity(0.94))
                }.frame(maxWidth: .infinity, alignment: .trailing)
            }
            VStack {
                HStack(alignment: .top) {
                    HStack(spacing: 7) {
                        Circle().fill(D.dot).frame(width: 5, height: 5)
                        Text("Route preview").font(D.font(9, 500)).tracking(0.3)
                    }.padding(.horizontal, 8).padding(.vertical, 5)
                        .background(.white.opacity(0.94), in: RoundedRectangle(cornerRadius: 4))
                    Spacer()
                    VStack(spacing: 3) {
                        Text("N").font(D.font(9))
                        Image(systemName: "arrow.up")
                    }
                    .padding(7).background(.white.opacity(0.94), in: RoundedRectangle(cornerRadius: 4))
                }.padding(.horizontal, 16).padding(.top, 18)
                Spacer()
            }.allowsHitTesting(false)
        }
        .frame(height: review ? D.reviewMapHeight : D.mapHeight)
        .clipShape(RoundedRectangle(cornerRadius: D.panelRadius))
        .overlay(RoundedRectangle(cornerRadius: D.panelRadius).strokeBorder(D.mapBorder, lineWidth: 1))
        .onChange(of: activities.map(\.id)) { reset() }
    }

    private func mapButton(_ icon: String, _ title: String, action: @escaping () -> Void) -> some View {
        Button(action: action) { Image(systemName: icon).frame(width: 44, height: 44).background(.white) }
            .buttonStyle(.plain).foregroundStyle(D.body).accessibilityLabel(title)
    }
    private func reset() {
        pan = .zero
        zoom = 0
    }

    private func drawing(_ route: RouteGeometry, size: CGSize) -> some View {
        let bounds = route.bounds
        let fit = min(
            max(1, size.width - 110) / max(bounds.width, 1e-9),
            max(1, size.height - 110) / max(bounds.height, 1e-9))
        let level = min(18, max(1, min(15, log2(fit / 512)) + zoom + log2(magnification)))
        let scale = 512 * pow(2.0, level)
        let cx = bounds.midX - pan.width - drag.width / scale
        let cy = min(1, max(0, bounds.midY - pan.height - drag.height / scale))
        let center = CGPoint(x: cx, y: cy)
        return ZStack {
            Basemap(center: center, zoom: level).accessibilityHidden(true)
            Canvas { context, _ in
                for segment in route.segments {
                    let points = segment.points.map { p in
                        CGPoint(
                            x: size.width / 2 + (p.x - cx) * scale, y: size.height / 2 + (p.y - cy) * scale)
                    }
                    var line = Path()
                    line.addLines(points)
                    context.stroke(
                        line, with: .color(.white),
                        style: StrokeStyle(lineWidth: 8, lineCap: .round, lineJoin: .round))
                    context.stroke(
                        line, with: .color(segment.colour),
                        style: StrokeStyle(lineWidth: 4, lineCap: .round, lineJoin: .round))
                    for end in [false, true] {
                        let p = end ? points.last! : points.first!
                        let r: CGFloat = end ? 4 : 6
                        let circle = Path(
                            ellipseIn: CGRect(x: p.x - r, y: p.y - r, width: r * 2, height: r * 2))
                        context.fill(circle, with: .color(end ? .white : segment.colour))
                        context.stroke(circle, with: .color(end ? segment.colour : .white), lineWidth: 2.5)
                    }
                }
            }.accessibilityLabel("Separate colours show each activity. Gaps are unconnected.")
        }
        .contentShape(Rectangle())
        .simultaneousGesture(
            MagnifyGesture().updating($magnification) { value, state, _ in state = value.magnification }
                .onEnded { zoom = max(-5, min(16, zoom + log2($0.magnification))) }
        )
        .simultaneousGesture(
            DragGesture().updating($drag) { value, state, _ in
                if zoom > 0 { state = value.translation }
            }.onEnded { value in
                guard zoom > 0 else { return }
                pan.width += value.translation.width / scale
                pan.height += value.translation.height / scale
            })
    }
}
