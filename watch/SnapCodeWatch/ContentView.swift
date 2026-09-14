import SwiftUI

struct ContentView: View {
    @StateObject private var session = WatchSessionManager()
    @State private var crownValue = 0.0
    @FocusState private var crownFocused: Bool

    var body: some View {
        VStack(spacing: 8) {
            Text("SnapCode")
                .font(.headline)

            Text("\(session.photoCount) photo\(session.photoCount == 1 ? "" : "s")")
                .font(.caption)
                .foregroundStyle(.secondary)

            Button {
                session.capture()
                crownFocused = true
            } label: {
                Label("Capture", systemImage: "camera.fill")
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(.borderedProminent)

            Button {
                session.submit()
                crownFocused = true
            } label: {
                Label("Submit", systemImage: "paperplane.fill")
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(.borderedProminent)
            .tint(.green)

            HStack {
                Button("Undo") {
                    session.undo()
                    crownFocused = true
                }

                Button("Clear") {
                    session.clear()
                    crownFocused = true
                }
            }
            .font(.caption)

            HStack(spacing: 4) {
                Image(systemName: "digitalcrown.horizontal.arrow.counterclockwise")
                Text("Crown: Scroll")
            }
            .font(.caption2)
            .foregroundStyle(.secondary)

            Text(session.status)
                .font(.caption2)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
        }
        .padding(.horizontal, 8)
        .focusable(true)
        .focused($crownFocused)
        .digitalCrownRotation(
            $crownValue,
            from: -10_000,
            through: 10_000,
            by: 0.25,
            sensitivity: .medium,
            isContinuous: true,
            isHapticFeedbackEnabled: false
        )
        .onChange(of: crownValue) { oldValue, newValue in
            let delta = newValue - oldValue
            guard abs(delta) > 0.001 else { return }
            session.scroll(delta: delta)
        }
        .onAppear {
            crownFocused = true
        }
    }
}
