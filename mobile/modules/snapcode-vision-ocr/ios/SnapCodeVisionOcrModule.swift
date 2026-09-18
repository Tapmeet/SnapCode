import ExpoModulesCore
import Foundation
import ImageIO
import UIKit
import Vision

private extension UIImage.Orientation {
  var cgImagePropertyOrientation: CGImagePropertyOrientation {
    switch self {
    case .up: return .up
    case .down: return .down
    case .left: return .left
    case .right: return .right
    case .upMirrored: return .upMirrored
    case .downMirrored: return .downMirrored
    case .leftMirrored: return .leftMirrored
    case .rightMirrored: return .rightMirrored
    @unknown default: return .up
    }
  }
}

public class SnapCodeVisionOcrModule: Module {
  public func definition() -> ModuleDefinition {
    Name("SnapCodeVisionOcr")

    AsyncFunction("recognizeText") { (uri: String) -> String in
      let fileURL: URL
      if let parsed = URL(string: uri), parsed.isFileURL {
        fileURL = parsed
      } else {
        fileURL = URL(fileURLWithPath: uri)
      }

      guard let image = UIImage(contentsOfFile: fileURL.path),
            let cgImage = image.cgImage else {
        throw NSError(
          domain: "SnapCodeVisionOcr",
          code: 1,
          userInfo: [NSLocalizedDescriptionKey: "Unable to read camera frame for OCR"]
        )
      }

      let request = VNRecognizeTextRequest()
      request.recognitionLevel = .fast
      request.usesLanguageCorrection = false
      request.recognitionLanguages = ["en-US"]
      // Ignore a small border around the camera frame so browser chrome,
      // taskbars and room/background text are less likely to trigger detection.
      request.regionOfInterest = CGRect(x: 0.04, y: 0.08, width: 0.92, height: 0.84)

      let handler = VNImageRequestHandler(
        cgImage: cgImage,
        orientation: image.imageOrientation.cgImagePropertyOrientation,
        options: [:]
      )

      try handler.perform([request])

      let observations = request.results ?? []
      let ordered = observations.sorted { left, right in
        let verticalDifference = abs(left.boundingBox.midY - right.boundingBox.midY)
        if verticalDifference > 0.02 {
          return left.boundingBox.midY > right.boundingBox.midY
        }
        return left.boundingBox.minX < right.boundingBox.minX
      }

      return ordered
        .compactMap { $0.topCandidates(1).first?.string }
        .joined(separator: "\n")
    }
  }
}
