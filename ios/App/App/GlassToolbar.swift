import SwiftUI

final class GlassState: ObservableObject {
    @Published var pinned = false
    @Published var expanded = false
}

// One BELLO garment control in native Liquid Glass: a pin bead that morphs open into
// swap and save when tapped. Falls back to a material capsule before iOS 26.
struct GlassToolbar: View {
    @ObservedObject var state: GlassState
    var send: (String) -> Void
    @Namespace private var glass

    var body: some View {
        Group {
            if #available(iOS 26, *) {
                GlassEffectContainer(spacing: 14) {
                    HStack(spacing: 10) {
                        bead("pin", system: state.pinned ? "pin.fill" : "pin", label: state.pinned ? "고정 해제" : "고정")
                        if state.expanded {
                            bead("swap", system: "arrow.triangle.2.circlepath", label: "교체")
                            bead("save", system: "bookmark", label: "저장")
                        }
                    }
                }
            } else {
                HStack(spacing: 10) {
                    fallback("pin", system: state.pinned ? "pin.fill" : "pin", label: state.pinned ? "고정 해제" : "고정")
                    if state.expanded {
                        fallback("swap", system: "arrow.triangle.2.circlepath", label: "교체")
                        fallback("save", system: "bookmark", label: "저장")
                    }
                }
                .padding(6)
                .background(.ultraThinMaterial, in: Capsule())
            }
        }
        .padding(8)
    }

    @available(iOS 26, *)
    private func bead(_ id: String, system: String, label: String) -> some View {
        Button {
            tap(id)
        } label: {
            Image(systemName: system).font(.system(size: 18, weight: .medium)).frame(width: 44, height: 44)
        }
        .buttonStyle(.plain)
        .glassEffect(.regular.interactive(), in: .circle)
        .glassEffectID(id, in: glass)
        .accessibilityLabel(label)
    }

    private func fallback(_ id: String, system: String, label: String) -> some View {
        Button { tap(id) } label: {
            Image(systemName: system).font(.system(size: 18, weight: .medium)).frame(width: 44, height: 44)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
    }

    private func tap(_ id: String) {
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        withAnimation(.bouncy) {
            if id == "pin" {
                if state.expanded { state.pinned.toggle() } else { state.expanded = true }
            } else {
                state.expanded = false
            }
        }
        send(id)
    }
}
