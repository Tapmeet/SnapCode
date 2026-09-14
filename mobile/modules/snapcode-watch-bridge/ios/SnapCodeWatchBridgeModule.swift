import ExpoModulesCore
import Foundation
import WatchConnectivity

private final class PhoneWatchSession: NSObject, WCSessionDelegate {
  var onCommand: ((String, Double?) -> Void)?

  func activate() {
    guard WCSession.isSupported() else { return }
    let session = WCSession.default
    session.delegate = self
    session.activate()
  }

  func updateState(photoCount: Int, status: String) {
    guard WCSession.isSupported() else { return }
    let session = WCSession.default
    guard session.activationState == .activated else { return }

    do {
      try session.updateApplicationContext([
        "photoCount": photoCount,
        "status": status
      ])
    } catch {
      // Best-effort state sync. The iPhone UI remains authoritative.
    }
  }

  // MARK: - WCSessionDelegate lifecycle

  func session(
    _ session: WCSession,
    activationDidCompleteWith activationState: WCSessionActivationState,
    error: Error?
  ) {}

  func sessionDidBecomeInactive(_ session: WCSession) {}

  func sessionDidDeactivate(_ session: WCSession) {
    session.activate()
  }

  // MARK: - Fire-and-forget commands (used for crown scrolling)

  func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
    guard let command = message["command"] as? String else { return }
    let delta = message["delta"] as? Double

    DispatchQueue.main.async { [weak self] in
      self?.onCommand?(command, delta)
    }
  }

  // MARK: - Commands that expect acknowledgement

  func session(
    _ session: WCSession,
    didReceiveMessage message: [String: Any],
    replyHandler: @escaping ([String: Any]) -> Void
  ) {
    guard let command = message["command"] as? String else {
      replyHandler(["accepted": false])
      return
    }

    let delta = message["delta"] as? Double
    replyHandler(["accepted": true])

    DispatchQueue.main.async { [weak self] in
      self?.onCommand?(command, delta)
    }
  }
}

public class SnapCodeWatchBridgeModule: Module {
  private var watchSession: PhoneWatchSession?

  public func definition() -> ModuleDefinition {
    Name("SnapCodeWatchBridge")

    Events("onWatchCommand")

    OnCreate {
      let watchSession = PhoneWatchSession()

      watchSession.onCommand = { [weak self] command, delta in
        var payload: [String: Any] = ["command": command]
        if let delta {
          payload["delta"] = delta
        }
        self?.sendEvent("onWatchCommand", payload)
      }

      self.watchSession = watchSession
      watchSession.activate()
    }

    Function("activate") {
      self.watchSession?.activate()
    }

    Function("updateState") { (photoCount: Int, status: String) in
      self.watchSession?.updateState(photoCount: photoCount, status: status)
    }
  }
}
