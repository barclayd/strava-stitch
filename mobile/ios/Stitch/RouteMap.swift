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

enum StitchBasemap {
    static func make() -> MLNMapView {
        let map = MLNMapView(
            frame: CGRect(x: 0, y: 0, width: 360, height: 300),
            styleURL: Bundle.main.url(forResource: "basemap", withExtension: "json")!)
        map.logoView.isHidden = true
        map.attributionButton.isHidden = true
        map.compassView.isHidden = true
        map.automaticallyAdjustsContentInset = false
        map.maximumZoomLevel = 18
        return map
    }

    static var attribution: some View {
        HStack(spacing: 5) {
            Link(
                "© OpenStreetMap contributors",
                destination: URL(string: "https://www.openstreetmap.org/copyright")!)
            Text("·")
            Link("Protomaps", destination: URL(string: "https://protomaps.com")!)
        }.font(.system(size: 11, weight: .medium)).foregroundStyle(.primary)
            .padding(.horizontal, 9).padding(.vertical, 5).background(.white.opacity(0.94))
    }
}

private struct Basemap: UIViewRepresentable {
    let center: CGPoint
    let zoom: Double

    func makeUIView(context: Context) -> MLNMapView {
        let map = StitchBasemap.make()
        map.isUserInteractionEnabled = false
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
    @State private var pan: CGSize = .zero
    @State private var zoom: Double = 0
    @GestureState private var drag: CGSize = .zero
    @GestureState private var magnification: CGFloat = 1
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        let route = RouteGeometry(activities)
        ZStack {
            D.map
            if route.segments.isEmpty {
                VStack(spacing: 12) {
                    Image(systemName: "location.slash").font(.system(size: 32)).foregroundStyle(D.green)
                    Heading(text: "No GPS recorded", size: 22)
                    Copy(
                        text:
                            "Check the times and gaps below. Stitch won’t add a route to an indoor activity.")
                }.padding(28)
            } else {
                GeometryReader { proxy in drawing(route, size: proxy.size) }
                GeometryReader { geo in
                    let compact = geo.size.height < 330
                    ZStack(alignment: .topTrailing) {
                        if !compact {
                            HStack(alignment: .top) {
                                Label {
                                    Text("Route preview").font(D.font(10, 550))
                                } icon: {
                                    Circle().fill(D.dot).frame(width: 6, height: 6)
                                }.padding(.horizontal, 10).padding(.vertical, 5)
                                    .background(.white.opacity(0.94), in: RoundedRectangle(cornerRadius: 5))
                                Spacer()
                                VStack(spacing: 2) {
                                    Text("N").font(D.font(10, 550))
                                    Image(systemName: "arrow.up")
                                }
                                .padding(8).background(
                                    .white.opacity(0.94), in: RoundedRectangle(cornerRadius: 5))
                            }.padding(.horizontal, 16).padding(.top, 18).allowsHitTesting(false)
                        }
                        VStack(spacing: 0) {
                            Spacer(minLength: 0)
                            let stack =
                                compact
                                ? AnyLayout(VStackLayout(spacing: 1)) : AnyLayout(HStackLayout(spacing: 1))
                            stack {
                                control("plus", "Zoom in") { zoom = min(16, zoom + 1) }
                                control("minus", "Zoom out") { zoom = max(-5, zoom - 1) }
                                control("arrow.counterclockwise", "Reset map") { reset() }
                            }.background(D.line).clipShape(RoundedRectangle(cornerRadius: 7)).padding(
                                .trailing, 15
                            ).padding(.bottom, 8)
                                .frame(maxWidth: .infinity, alignment: .trailing)
                            StitchBasemap.attribution
                                .frame(maxWidth: .infinity, alignment: .trailing)
                        }
                    }
                }
            }
        }
        .clipped().onChange(of: activities.map(\.id)) { reset() }
    }
    private func control(_ symbol: String, _ name: String, action: @escaping () -> Void) -> some View {
        Button {
            withAnimation(reduceMotion ? nil : .snappy, action)
        } label: {
            Image(systemName: symbol).font(.system(size: 17, weight: .semibold)).frame(width: 44, height: 44)
                .background(.white)
        }.foregroundStyle(D.green).buttonStyle(.plain).accessibilityLabel(name)
    }
    private func reset() {
        pan = .zero
        zoom = 0
    }

    private func drawing(_ route: RouteGeometry, size: CGSize) -> some View {
        let bounds = route.bounds
        let fit = min(
            max(1, size.width - 138) / max(bounds.width, 1e-9),
            max(1, size.height - 122) / max(bounds.height, 1e-9))
        let level = min(18, max(1, min(15, log2(fit / 512)) + zoom + log2(magnification)))
        let scale = 512 * pow(2.0, level)
        let cx = bounds.midX - pan.width - drag.width / scale
        let cy = min(1, max(0, bounds.midY - pan.height - (drag.height - 17) / scale))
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
                state = value.translation
            }.onEnded { value in
                pan.width += value.translation.width / scale
                pan.height += value.translation.height / scale
            })
    }
}
