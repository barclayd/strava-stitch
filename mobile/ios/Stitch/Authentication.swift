import AuthenticationServices
import CryptoKit
import Security

enum SessionKeychain {
    private static var query: [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "com.danbarclay.stitch", kSecAttrAccount as String: "session",
        ]
    }
    static func load() -> Session? {
        var lookup = query
        lookup[kSecReturnData as String] = true
        var value: CFTypeRef?
        guard SecItemCopyMatching(lookup as CFDictionary, &value) == errSecSuccess,
            let data = value as? Data,
            let session = try? JSONDecoder().decode(Session.self, from: data)
        else { return nil }
        guard session.valid else {
            clear()
            return nil
        }
        return session
    }

    static func store(_ session: Session) throws {
        let changes: [String: Any] = [
            kSecValueData as String: try JSONEncoder().encode(session),
            kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
        ]
        // Never remove the previous session if a renewal fails while the device is locked.
        var status = SecItemUpdate(query as CFDictionary, changes as CFDictionary)
        if status == errSecItemNotFound {
            let item = query.merging(changes) { _, new in new }
            status = SecItemAdd(item as CFDictionary, nil)
        }
        guard status == errSecSuccess else {
            throw StitchError("Couldn’t securely store your sign-in. Please try again.")
        }
    }

    static func clear() { SecItemDelete(query as CFDictionary) }
}

struct SignIn {
    // Both clients use the same callback scheme issued by the Stitch server.
    static let scheme = "com.barksoft.stitch"
    let state: String
    let verifier: String
    let challenge: String
    private(set) var url: URL

    private static func encode(_ data: Data) -> String {
        data.base64EncodedString().replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }

    private static func nonce() throws -> String {
        var bytes = [UInt8](repeating: 0, count: 32)
        guard SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess else {
            throw StitchError("Couldn’t start the secure connection.")
        }
        return encode(Data(bytes))
    }

    init(excluded: Bool, source: String) throws {
        state = try Self.nonce()
        verifier = try Self.nonce()
        challenge = Self.encode(Data(SHA256.hash(data: Data(verifier.utf8))))
        url = StitchAPI.base.appending(path: "authorize").appending(queryItems: [
            URLQueryItem(name: "platform", value: "ios"), URLQueryItem(name: "state", value: state),
            URLQueryItem(name: "challenge", value: challenge),
            URLQueryItem(name: "analytics", value: excluded ? "0" : "1"),
            URLQueryItem(name: "source", value: source),
        ])
    }
    mutating func addBikeTicket(_ ticket: String) throws {
        guard ticket.wholeMatch(of: #/[A-Za-z0-9_-]{43}/#) != nil else {
            throw StitchError("Couldn’t open your bike list.")
        }
        url.append(queryItems: [URLQueryItem(name: "bikes", value: ticket)])
    }

    func code(from url: URL) throws -> String {
        guard let c = URLComponents(url: url, resolvingAgainstBaseURL: false), c.scheme == Self.scheme,
            c.percentEncodedHost == "auth", c.percentEncodedPath == "/callback", c.port == nil, c.user == nil,
            c.password == nil, c.fragment == nil, let items = c.queryItems, items.count == 2,
            items.first(where: { $0.name == "state" })?.value == state
        else {
            throw StitchError("This connection was cancelled or expired. Please try again.")
        }
        if items.contains(where: { $0.name == "error" && $0.value == "cancelled" }) {
            throw CancellationError()
        }
        guard let code = items.first(where: { $0.name == "code" })?.value,
            code.wholeMatch(of: #/[A-Za-z0-9_-]{43}/#) != nil
        else {
            throw StitchError("This connection was cancelled or expired. Please try again.")
        }
        return code
    }
}

@MainActor
final class SystemSignIn: NSObject, ASWebAuthenticationPresentationContextProviding {
    private var browser: ASWebAuthenticationSession?
    private var window: UIWindow?

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        window!
    }

    func start(_ request: SignIn) async throws -> String {
        guard browser == nil,
            let active = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene })
                .first(where: { $0.activationState == .foregroundActive })?.keyWindow
        else {
            throw StitchError("Open Stitch and try connecting again.")
        }
        window = active
        defer {
            browser = nil
            window = nil
        }
        return try await withCheckedThrowingContinuation { continuation in
            let auth = ASWebAuthenticationSession(url: request.url, callbackURLScheme: SignIn.scheme) {
                url, error in
                if let url {
                    continuation.resume(with: Result { try request.code(from: url) })
                } else if (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin {
                    continuation.resume(throwing: CancellationError())
                } else {
                    continuation.resume(throwing: StitchError("Can’t reach Strava. Please try again."))
                }
            }
            auth.presentationContextProvider = self
            browser = auth
            if !auth.start() {
                continuation.resume(throwing: StitchError("Couldn’t open the connection window."))
            }
        }
    }
}
