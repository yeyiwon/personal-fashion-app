import Foundation
#if canImport(FoundationModels)
import FoundationModels

// One agent turn: either ask for one registered tool or answer. Guided generation keeps the
// output in this shape; the web registry still validates the tool name and arguments.
@available(macOS 26, *)
@Generable struct AgentStep {
    @Guide(description: "tool to call a tool, answer to reply to the person", .anyOf(["tool", "answer"]))
    var action: String
    @Guide(description: "Name of the tool to call when action is tool, otherwise empty")
    var tool: String
    @Guide(description: "Tool arguments as one JSON object string when action is tool, otherwise {}")
    var arguments: String
    @Guide(description: "Short Korean reply when action is answer, otherwise empty")
    var answer: String
}
#endif

// stdin: {"system": String, "messages": [{role, content, name?}], "tools": [{name, description, parameters}]}
// stdout: one JSON object per line: {type:text,delta} | {type:tool_call,name,arguments} | {type:done,finish} | {type:error}
@main enum StylingAgent {
    static func emit(_ object: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: object) else { return }
        FileHandle.standardOutput.write(data)
        FileHandle.standardOutput.write(Data([10]))
    }
    static func main() async {
        #if canImport(FoundationModels)
        if #available(macOS 26, *), SystemLanguageModel.default.availability == .available {
            if CommandLine.arguments.contains("--status") { emit(["available": true]); return }
            let bytes = FileHandle.standardInput.readDataToEndOfFile()
            guard bytes.count <= 65536,
                  let body = try? JSONSerialization.jsonObject(with: bytes) as? [String: Any],
                  let system = body["system"] as? String,
                  let messages = body["messages"] as? [[String: Any]],
                  let tools = body["tools"] as? [[String: Any]]
            else { emit(["type": "error"]); return }
            let catalogue = tools.map { tool -> String in
                let params = (try? JSONSerialization.data(withJSONObject: tool["parameters"] ?? [:])).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
                return "- \(tool["name"] as? String ?? ""): \(tool["description"] as? String ?? "") 인자 스키마: \(params)"
            }.joined(separator: "\n")
            let instructions = system + "\n\n사용 가능한 도구:\n" + catalogue +
                "\n\n한 번에 도구 하나만 요청하거나 답한다. 도구 결과가 있으면 그 결과만 근거로 답한다."
            let transcript = messages.map { m -> String in
                let content = m["content"] as? String ?? ""
                switch m["role"] as? String {
                case "user": return "사용자: " + content
                case "tool": return "도구 결과(\(m["name"] as? String ?? "")): " + content
                case "assistant":
                    if let calls = m["toolCalls"] as? [[String: Any]], !calls.isEmpty {
                        return "도우미가 도구 요청: " + calls.map { "\($0["name"] as? String ?? "") \($0["arguments"] as? String ?? "{}")" }.joined(separator: "; ")
                    }
                    return "도우미: " + content
                default: return content
                }
            }.joined(separator: "\n")
            let session = LanguageModelSession(instructions: instructions)
            var sent = ""
            var action = "", tool = "", arguments = "{}"
            do {
                let stream = session.streamResponse(to: transcript + "\n다음 단계:", generating: AgentStep.self)
                for try await snapshot in stream {
                    let step = snapshot.content
                    if let a = step.action { action = a }
                    if let t = step.tool { tool = t }
                    if let g = step.arguments { arguments = g }
                    if action == "answer", let answer = step.answer, answer.count > sent.count, answer.hasPrefix(sent) {
                        emit(["type": "text", "delta": String(answer.dropFirst(sent.count))])
                        sent = answer
                    }
                }
            } catch { emit(["type": "error"]); return }
            // Unknown tool names are passed through; the web registry rejects them and tells the model.
            if action == "tool" {
                emit(["type": "tool_call", "name": tool, "arguments": arguments])
                emit(["type": "done", "finish": "tool_calls"])
            } else {
                emit(["type": "done", "finish": "stop"])
            }
            return
        }
        #endif
        emit(["available": false])
    }
}
