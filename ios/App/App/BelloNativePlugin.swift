import Foundation
import UIKit
import SwiftUI
import Vision
import Capacitor
#if canImport(FoundationModels)
import FoundationModels
#endif

// PoC bridge between the BELLO React app and on-device Apple frameworks.
// Every method is read-only toward BELLO data: wardrobe data stays in the web layer and the
// model can only reach it through `wardrobeQuery` events that React answers.
@objc(BelloNativePlugin)
public class BelloNativePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BelloNativePlugin"
    public let jsName = "BelloNative"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "structured", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "toolDemo", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "resolveWardrobeQuery", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "analyzeImage", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showGlassControl", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setGlassState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "hideGlassControl", returnType: CAPPluginReturnPromise),
    ]

    // MARK: 1. Availability and Korean support
    @objc func status(_ call: CAPPluginCall) {
        var result: [String: Any] = [
            "ios": UIDevice.current.systemVersion,
            "model": UIDevice.current.model,
            "glass": false,
            "foundationModels": "framework-missing",
            "korean": false,
            "languages": [String](),
        ]
        if #available(iOS 26, *) { result["glass"] = true }
        #if canImport(FoundationModels)
        if #available(iOS 26, *) {
            let model = SystemLanguageModel.default
            switch model.availability {
            case .available: result["foundationModels"] = "available"
            case .unavailable(let reason): result["foundationModels"] = "unavailable: \(reason)"
            }
            let languages = model.supportedLanguages.compactMap { $0.languageCode?.identifier }
            result["languages"] = Array(Set(languages)).sorted()
            result["korean"] = languages.contains("ko")
        } else {
            result["foundationModels"] = "requires-ios-26"
        }
        #endif
        call.resolve(result)
    }

    // MARK: 2. Structured response
    @objc func structured(_ call: CAPPluginCall) {
        guard let text = call.getString("text"), !text.isEmpty, text.count <= 280 else { return call.reject("text required (≤280)") }
        #if canImport(FoundationModels)
        if #available(iOS 26, *), SystemLanguageModel.default.availability == .available {
            Task {
                let started = Date()
                do {
                    let session = LanguageModelSession(instructions: "한국어 옷 요청을 분석한다. 옷장에 없는 옷 이름이나 id를 지어내지 않는다.")
                    let intent = try await session.respond(to: text, generating: StylingIntentPoC.self).content
                    call.resolve([
                        "occasion": intent.occasion,
                        "wantsOutfit": intent.wantsOutfit,
                        "garmentWords": intent.garmentWords,
                        "reply": intent.reply,
                        "ms": Int(Date().timeIntervalSince(started) * 1000),
                    ])
                } catch { call.reject("model error: \(error)") }
            }
            return
        }
        #endif
        call.reject("Foundation Models unavailable")
    }

    // MARK: 3. Tool calling — the tool asks React for wardrobe data and waits for the answer.
    private var pending: [String: CheckedContinuation<String, Never>] = [:]
    private let lock = NSLock()

    func askWardrobe(_ query: String) async -> String {
        let id = UUID().uuidString
        return await withCheckedContinuation { continuation in
            lock.lock(); pending[id] = continuation; lock.unlock()
            notifyListeners("wardrobeQuery", data: ["requestId": id, "query": query])
            // React must answer within 8 s; otherwise the tool reports that the wardrobe was unavailable.
            DispatchQueue.main.asyncAfter(deadline: .now() + 8) { [weak self] in self?.finish(id, "{\"error\":\"wardrobe timeout\"}") }
        }
    }
    private func finish(_ id: String, _ value: String) {
        lock.lock(); let c = pending.removeValue(forKey: id); lock.unlock()
        c?.resume(returning: value)
    }
    @objc func resolveWardrobeQuery(_ call: CAPPluginCall) {
        guard let id = call.getString("requestId"), let json = call.getString("json"), json.utf8.count <= 16_000 else { return call.reject("requestId and json required") }
        finish(id, json)
        call.resolve()
    }

    @objc func toolDemo(_ call: CAPPluginCall) {
        guard let text = call.getString("text"), !text.isEmpty, text.count <= 280 else { return call.reject("text required (≤280)") }
        #if canImport(FoundationModels)
        if #available(iOS 26, *), SystemLanguageModel.default.availability == .available {
            Task {
                let started = Date()
                let tool = WardrobeSearchTool(plugin: self)
                let session = LanguageModelSession(tools: [tool], instructions: "너는 BELLO 스타일리스트다. 옷은 searchWardrobe 결과에 있는 것만 말한다. 한국어로 짧게 답한다.")
                do {
                    let answer = try await session.respond(to: text).content
                    call.resolve(["answer": answer, "toolCalls": tool.log.calls, "ms": Int(Date().timeIntervalSince(started) * 1000)])
                } catch { call.reject("model error: \(error)") }
            }
            return
        }
        #endif
        call.reject("Foundation Models unavailable")
    }

    // MARK: 4. Vision — labels, foreground subjects and text from one photo.
    @objc func analyzeImage(_ call: CAPPluginCall) {
        guard let base64 = call.getString("base64"), let data = Data(base64Encoded: base64), data.count <= 12_000_000,
              let image = UIImage(data: data), let cg = image.cgImage else { return call.reject("base64 JPEG/PNG required (≤12MB)") }
        DispatchQueue.global(qos: .userInitiated).async {
            let started = Date()
            let classify = VNClassifyImageRequest()
            let text = VNRecognizeTextRequest()
            text.recognitionLanguages = ["ko-KR", "en-US"]
            text.recognitionLevel = .accurate
            var requests: [VNRequest] = [classify, text]
            var mask: VNRequest?
            if #available(iOS 17, *) { let m = VNGenerateForegroundInstanceMaskRequest(); requests.append(m); mask = m }
            do {
                try VNImageRequestHandler(cgImage: cg, orientation: CGImagePropertyOrientation(image.imageOrientation)).perform(requests)
                let labels = (classify.results ?? []).filter { $0.confidence > 0.1 }.prefix(8).map { ["label": $0.identifier, "confidence": Double($0.confidence)] }
                let lines = (text.results ?? []).compactMap { $0.topCandidates(1).first?.string }.prefix(12)
                var subjects = 0
                if #available(iOS 17, *), let m = mask as? VNGenerateForegroundInstanceMaskRequest { subjects = m.results?.first?.allInstances.count ?? 0 }
                call.resolve(["labels": Array(labels), "text": Array(lines), "subjects": subjects, "ms": Int(Date().timeIntervalSince(started) * 1000)])
            } catch { call.reject("vision error: \(error)") }
        }
    }

    // MARK: 5–6. One SwiftUI Liquid Glass control over the web view, state both ways.
    private var host: UIHostingController<GlassToolbar>?
    private let glass = GlassState()

    @objc func showGlassControl(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.glass.pinned = call.getBool("pinned") ?? false
            guard let root = self.bridge?.viewController?.view, self.host == nil else { return call.resolve() }
            let view = GlassToolbar(state: self.glass) { [weak self] action in
                self?.notifyListeners("glassAction", data: ["action": action, "pinned": self?.glass.pinned ?? false])
            }
            let host = UIHostingController(rootView: view)
            host.view.backgroundColor = .clear
            host.view.translatesAutoresizingMaskIntoConstraints = false
            root.addSubview(host.view)
            NSLayoutConstraint.activate([
                host.view.centerXAnchor.constraint(equalTo: root.centerXAnchor),
                host.view.bottomAnchor.constraint(equalTo: root.safeAreaLayoutGuide.bottomAnchor, constant: -96),
            ])
            self.host = host
            call.resolve()
        }
    }
    @objc func setGlassState(_ call: CAPPluginCall) {
        DispatchQueue.main.async { withAnimation(.bouncy) { self.glass.pinned = call.getBool("pinned") ?? self.glass.pinned }; call.resolve() }
    }
    @objc func hideGlassControl(_ call: CAPPluginCall) {
        DispatchQueue.main.async { self.host?.view.removeFromSuperview(); self.host = nil; call.resolve() }
    }
}

#if canImport(FoundationModels)
@available(iOS 26, *)
@Generable struct StylingIntentPoC {
    @Guide(description: "상황", .anyOf(["일상", "출근", "데이트", "여행", "기타"]))
    var occasion: String
    @Guide(description: "코디 추천을 원하는지")
    var wantsOutfit: Bool
    @Guide(description: "요청에 나온 옷 종류 단어(예: 니트, 청바지)", .maximumCount(5))
    var garmentWords: [String]
    @Guide(description: "한 문장 한국어 답")
    var reply: String
}

@available(iOS 26, *)
final class ToolLog: @unchecked Sendable { var calls: [String] = [] }

@available(iOS 26, *)
final class WardrobeSearchTool: Tool, @unchecked Sendable {
    let name = "searchWardrobe"
    let description = "사용자의 옷장에서 옷을 찾는다. 결과의 옷만 언급할 수 있다."
    private weak var plugin: BelloNativePlugin?
    let log = ToolLog()
    init(plugin: BelloNativePlugin) { self.plugin = plugin }

    @Generable struct Arguments {
        @Guide(description: "한국어 검색어, 예: 네이비 니트")
        var query: String
    }
    func call(arguments: Arguments) async throws -> String {
        log.calls.append(arguments.query)
        return await plugin?.askWardrobe(arguments.query) ?? "{\"error\":\"bridge unavailable\"}"
    }
}
#endif

extension CGImagePropertyOrientation {
    init(_ o: UIImage.Orientation) {
        switch o {
        case .up: self = .up
        case .down: self = .down
        case .left: self = .left
        case .right: self = .right
        case .upMirrored: self = .upMirrored
        case .downMirrored: self = .downMirrored
        case .leftMirrored: self = .leftMirrored
        case .rightMirrored: self = .rightMirrored
        @unknown default: self = .up
        }
    }
}
