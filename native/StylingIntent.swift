import Foundation
#if canImport(FoundationModels)
import FoundationModels

#endif
@main enum StylingIntent {
    static func emit(_ object: [String: Any]) throws {
        FileHandle.standardOutput.write(try JSONSerialization.data(withJSONObject: object))
    }
    static func main() async throws {
        #if canImport(FoundationModels)
        if #available(macOS 26, *), SystemLanguageModel.default.availability == .available {
            if CommandLine.arguments.contains("--status") { try emit(["available": true]); return }
            let bytes = FileHandle.standardInput.readDataToEndOfFile()
            guard bytes.count <= 12288, let text = String(data: bytes, encoding: .utf8), !text.isEmpty else { return }
            if CommandLine.arguments.contains("--summary") {
                let session = LanguageModelSession(instructions: """
                Choose the single supplied Korean sentence best answering the request. Copy it exactly, with no quotation marks or introductions. Use only the supplied sentences.
                """)
                do {
                    for try await snapshot in session.streamResponse(to: text) {
                        try emit(["text": snapshot.content])
                        FileHandle.standardOutput.write(Data([10]))
                    }
                    try emit(["done": true])
                    FileHandle.standardOutput.write(Data([10]))
                } catch { return }
                return
            }
            let session = LanguageModelSession(instructions: """
            Classify the Korean fashion request. Return one compact JSON object only. Keys: tools (array of literal strings outfit, palette, shopping, weather; empty for unrelated requests), occasion (everyday, work, date, travel or unspecified). Office and formal attire are work. Do not invent garment IDs.
            """)
            do {
                let response = try await session.respond(to: text).content
                guard let start = response.firstIndex(of: "{"), let end = response.lastIndex(of: "}"), start < end,
                      let obj = try JSONSerialization.jsonObject(with: Data(response[start...end].utf8)) as? [String: Any],
                      let tools = obj["tools"] as? [String], tools.count <= 4,
                      tools.allSatisfy({["outfit","palette","shopping","weather"].contains($0)}),
                      let occasion = obj["occasion"] as? String, ["everyday","work","date","travel","unspecified"].contains(occasion)
                else { try emit(["available": false]); return }
                try emit(["tools": tools, "occasion": occasion])
            } catch { try emit(["available": false]); return }
            return
        }
        #endif
        try emit(["available": false])
    }
}
