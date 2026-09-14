import Foundation
import WatchConnectivity
import WatchKit

@MainActor
final class WatchSessionManager: NSObject, ObservableObject {
    @Published var status = "Connecting…"
    @Published var photoCount = 0
    @Published var reachable = false

    override init() {
        super.init()

        guard WCSession.isSupported() else {
            status = "Unsupported"
            return
        }

        let session = WCSession.default
        session.delegate = self
        session.activate()
    }

    func capture() { send("capture") }
    func submit() { send("submit") }
    func undo() { send("undo") }
    func clear() { send("clear") }

    // Digital Crown events are frequent, so use fire-and-forget messages.
    func scroll(delta: Double) {
        let session = WCSession.default
        guard session.activationState == .activated, session.isReachable else { return }

        session.sendMessage(
            [
                "command": "scroll",
                "delta": delta
            ],
            replyHandler: nil,
            errorHandler: nil
        )
    }

    private func send(_ command: String) {
        let session = WCSession.default

        guard session.activationState == .activated, session.isReachable else {
            status = "iPhone unavailable"
            WKInterfaceDevice.current().play(.failure)
            return
        }

        status = command == "submit" ? "Sending…" : "Working…"

        session.sendMessage(
            ["command": command],
            replyHandler: { [weak self] reply in
                Task { @MainActor in
                    let accepted = reply["accepted"] as? Bool ?? false
                    self?.status = accepted ? "Command sent" : "Not accepted"
                    WKInterfaceDevice.current().play(accepted ? .click : .failure)
                }
            },
            errorHandler: { [weak self] error in
                Task { @MainActor in
                    self?.status = error.localizedDescription
                    WKInterfaceDevice.current().play(.failure)
                }
            }
        )
    }
}

extension WatchSessionManager: WCSessionDelegate {
    nonisolated func session(
        _ session: WCSession,
        activationDidCompleteWith activationState: WCSessionActivationState,
        error: Error?
    ) {
        Task { @MainActor in
            self.reachable = session.isReachable
            self.status = error == nil ? "Ready" : "Connection error"
        }
    }

    nonisolated func sessionReachabilityDidChange(_ session: WCSession) {
        Task { @MainActor in
            self.reachable = session.isReachable
            self.status = session.isReachable ? "Ready" : "iPhone unavailable"
        }
    }

    nonisolated func session(
        _ session: WCSession,
        didReceiveApplicationContext applicationContext: [String: Any]
    ) {
        Task { @MainActor in
            if let count = applicationContext["photoCount"] as? Int {
                self.photoCount = count
            }

            if let newStatus = applicationContext["status"] as? String {
                self.status = newStatus
            }
        }
    }
}
