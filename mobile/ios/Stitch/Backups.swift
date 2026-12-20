import ImageIO
import SwiftUI
import UniformTypeIdentifiers
import ZIPFoundation

struct PhotoManifest: Decodable {
    struct Item: Decodable {
        let key: String
        let source: Int64
    }
    let expected: Int?
    let complete: Bool
    let items: [Item]
}

struct PhotoCollection {
    struct Photo: Identifiable {
        let id: String
        let part: Int
        let data: Data
        let ext: String
        let thumbnail: UIImage
        init?(key: String, part: Int, data: Data) {
            guard let source = CGImageSourceCreateWithData(data as CFData, nil),
                let type = CGImageSourceGetType(source),
                let ext = UTType(type as String)?.preferredFilenameExtension,
                ["jpg", "jpeg", "png", "webp"].contains(ext),
                let thumb = Self.decode(source, size: 180)
            else { return nil }
            self.id = key
            self.part = part
            self.data = data
            self.ext = ext
            thumbnail = thumb
        }
        static func decode(_ source: CGImageSource, size: Int) -> UIImage? {
            let options =
                [
                    kCGImageSourceCreateThumbnailFromImageAlways: true,
                    kCGImageSourceCreateThumbnailWithTransform: true,
                    kCGImageSourceThumbnailMaxPixelSize: size,
                ] as CFDictionary
            guard let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options) else { return nil }
            return UIImage(cgImage: image)
        }
        var large: UIImage {
            guard let source = CGImageSourceCreateWithData(data as CFData, nil) else { return thumbnail }
            return Self.decode(source, size: 1800) ?? thumbnail
        }
    }

    let id: String
    var photos: [Photo] = []
    var expected: Int?
    var complete = false
    var attempted = false
    var loading = false
    var message: String?
    var bytes: Int { photos.reduce(0) { $0 + $1.data.count } }

    func zip() throws -> Data {
        guard !photos.isEmpty else { throw StitchError("Save your photos first.") }
        let archive = try Archive(accessMode: .create)
        func append(_ data: Data, _ path: String) throws {
            try archive.addEntry(with: path, type: .file, uncompressedSize: Int64(data.count)) {
                start, length in
                data.subdata(in: Int(start)..<min(data.count, Int(start) + length))
            }
        }
        for (index, photo) in photos.enumerated() {
            try append(photo.data, "part-\(photo.part)/photo-\(index+1).\(photo.ext)")
        }
        struct Manifest: Encodable {
            let expected: Int?
            let saved: Int
            let complete: Bool
        }
        try append(
            JSONEncoder().encode(Manifest(expected: expected, saved: photos.count, complete: complete)),
            "manifest.json")
        let note = complete ? "All available photos saved." : "Incomplete photo backup. Keep your originals."
        try append(
            Data(
                "\(note)\nVideos are not included. Check every photo before removing anything in Strava.".utf8
            ), "README.txt")
        guard let data = archive.data else { throw StitchError("Couldn’t prepare the ZIP.") }
        return data
    }
}

struct ExportFile: FileDocument {
    static var readableContentTypes: [UTType] { [.data] }
    var data: Data
    let name: String
    var type: UTType { UTType(filenameExtension: (name as NSString).pathExtension) ?? .data }
    init(_ data: Data, name: String) {
        self.data = data
        self.name = name
    }
    init(configuration: ReadConfiguration) throws {
        guard let bytes = configuration.file.regularFileContents else {
            throw CocoaError(.fileReadCorruptFile)
        }
        data = bytes
        name = configuration.file.preferredFilename ?? "stitch"
    }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: data)
    }
}

struct ExportModifier: ViewModifier {
    @Binding var file: ExportFile?
    var onFailure: (_ backup: Bool) -> Void
    func body(content: Content) -> some View {
        let backup = file?.name.hasSuffix(".zip") == true
        return content.fileExporter(
            isPresented: Binding(get: { file != nil }, set: { if !$0 { file = nil } }),
            document: file, contentType: file?.type ?? .data, defaultFilename: file?.name
        ) { result in
            if case .failure = result { onFailure(backup) }
            file = nil
        }
    }
}
