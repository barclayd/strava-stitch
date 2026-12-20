import MapLibre
import SwiftUI

/// Only the two local example tracks are installed as style layers. The bundled
/// basemap supplies context, while the tracks remain available without tiles.
struct SampleMap: UIViewRepresentable {
    let selected: Set<Int64>
    let insets: UIEdgeInsets
    let reset: Int
    let select: (Activity) -> Void
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> MLNMapView {
        let map = StitchBasemap.make()
        map.delegate = context.coordinator
        map.isPitchEnabled = false
        map.isRotateEnabled = false
        map.accessibilityIdentifier = "sample-map"
        map.accessibilityLabel = "Map of two sample rides"
        let tap = UITapGestureRecognizer(
            target: context.coordinator, action: #selector(Coordinator.choose(_:)))
        for case let other as UITapGestureRecognizer in map.gestureRecognizers ?? []
        where other.numberOfTapsRequired > 1 {
            tap.require(toFail: other)
        }
        map.addGestureRecognizer(tap)
        return map
    }

    func updateUIView(_ map: MLNMapView, context: Context) {
        let camera = context.coordinator
        camera.select = select
        camera.insets = insets
        camera.updateSelection(selected)
        camera.fit(map, reset: reset, animated: !reduceMotion)
    }

    @MainActor final class Coordinator: NSObject, @preconcurrency MLNMapViewDelegate {
        var select: ((Activity) -> Void)?
        var insets = UIEdgeInsets.zero
        private var selected: Set<Int64> = []
        private var paths: [Int64: (MLNLineStyleLayer, MLNLineStyleLayer)] = [:]
        private var frameSize = CGSize.zero
        private var lastReset = 0
        private var exploring = false
        private let rides = Preview.demo.activities
        private lazy var coordinates = rides.map { ride in
            ride.coordinates.map { CLLocationCoordinate2D(latitude: $0[0], longitude: $0[1]) }
        }

        func mapView(_ map: MLNMapView, didFinishLoading style: MLNStyle) {
            paths.removeAll()
            for (index, ride) in rides.enumerated() {
                let id = "stitch-sample-\(ride.id)"
                let points = coordinates[index]
                let track = MLNPolylineFeature(coordinates: points, count: UInt(points.count))
                track.attributes = ["part": index]
                let source = MLNShapeSource(identifier: id, shape: track)
                style.addSource(source)
                func stroke(_ suffix: String, _ colour: UIColor, _ width: Double) -> MLNLineStyleLayer {
                    let layer = MLNLineStyleLayer(identifier: id + suffix, source: source)
                    layer.lineColor = NSExpression(forConstantValue: colour)
                    layer.lineWidth = NSExpression(forConstantValue: width)
                    layer.lineJoin = NSExpression(forConstantValue: "round")
                    layer.lineCap = NSExpression(forConstantValue: "round")
                    style.addLayer(layer)
                    return layer
                }
                _ = stroke("-casing", .white, 8)
                let outline = stroke("-outline", UIColor(Color.stitchText), 3)
                outline.lineDashPattern = NSExpression(forConstantValue: [1.6, 2.2])
                let solid = stroke("-selected", UIColor(D.routes[index]), 5)
                paths[ride.id] = (outline, solid)
            }
            refresh()
            fit(map, reset: lastReset, animated: false)
        }

        func updateSelection(_ ids: Set<Int64>) {
            guard selected != ids else { return }
            selected = ids
            refresh()
        }

        private func refresh() {
            for (id, (outline, solid)) in paths {
                solid.isVisible = selected.contains(id)
                outline.isVisible = !solid.isVisible
            }
        }

        @objc func choose(_ tap: UITapGestureRecognizer) {
            guard let map = tap.view as? MLNMapView else { return }
            let point = tap.location(in: map)
            let area = CGRect(x: point.x - 22, y: point.y - 22, width: 44, height: 44)
            let ids = Set(paths.values.flatMap { [$0.0.identifier, $0.1.identifier] })
            let features = map.visibleFeatures(in: area, styleLayerIdentifiers: ids)
            let parts = Set(features.compactMap { ($0.attributes["part"] as? NSNumber)?.intValue })
            // At the shared ends a tap can touch both outlines. Let the user
            // choose from the rows instead of silently choosing the top layer.
            guard parts.count == 1, let part = parts.first, rides.indices.contains(part) else { return }
            select?(rides[part])
        }

        func mapView(_ map: MLNMapView, regionWillChangeWith reason: MLNCameraChangeReason, animated: Bool) {
            if !reason.isDisjoint(with: [
                .gesturePan, .gesturePinch, .gestureZoomIn, .gestureZoomOut, .gestureOneFingerZoom,
            ]) {
                exploring = true
            }
        }

        /// Never re-centre after a pan or pinch unless the user asks to refit.
        func fit(_ map: MLNMapView, reset: Int, animated: Bool) {
            let requested = reset != lastReset
            guard requested || (!exploring && (frameSize != map.bounds.size || insets != map.contentInset))
            else { return }
            let visible = map.bounds.inset(by: insets)
            guard visible.height > 44, visible.width > 44, map.window != nil else { return }
            map.layoutIfNeeded()
            frameSize = map.bounds.size
            lastReset = reset
            exploring = false
            map.contentInset = insets
            let points = coordinates.flatMap { $0 }
            map.setVisibleCoordinates(
                points, count: UInt(points.count),
                edgePadding: UIEdgeInsets(top: 14, left: 26, bottom: 14, right: 26),
                animated: requested && animated)
        }
    }
}
