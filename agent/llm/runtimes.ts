// The runtimes this build can reach, in priority order (docs/ai/llm-step03.md).
// 1. device-native  Apple Foundation Models in the iOS shell: not in this build (needs the native plugin method)
// 2. mac-local      Mac Foundation Models via the dev server, or an OpenAI-compatible local server
//                   (Ollama · MLX LM · llama.cpp). Loopback only, so only on the Mac itself.
// 3. external       BELLO's server proxy (api/llm/[...route].js), only with the person's consent and server config
// otherwise null → the limited rule mode, labelled as such.
import { foundationModelsAdapter, openAICompatibleAdapter } from './adapters';
import { ModelRouter, type ModelProfile } from './router';

export type LocalModelSetting = { base: string; model: string } | null;
const onThisMac = () => typeof location !== 'undefined' && ['localhost', '127.0.0.1'].includes(location.hostname);

export function browserRouter(options: { localModel: LocalModelSetting; externalConsent: boolean }) {
  const profiles: ModelProfile[] = [];
  if (onThisMac()) {
    try {
      profiles.push({ kind: 'mac-local', adapter: foundationModelsAdapter(), capabilities: { tools: true, streaming: true, contextTokens: 4096 }, cost: 'free', external: false, priority: 20 });
    } catch { /* not on the Mac dev server */ }
    // Best first, measured on the Korean suites (docs/ai/llm-step03.md); only an installed one is ever used.
    const local = options.localModel ?? { base: 'http://127.0.0.1:11434/v1', model: 'qwen3-vl:8b-instruct' };
    const alternatives = options.localModel ? undefined : ['qwen3:8b', 'qwen3:4b'];
    try {
      profiles.push({ kind: 'mac-local', adapter: openAICompatibleAdapter({ ...local, alternatives }), capabilities: { tools: true, streaming: true, contextTokens: 8192 }, cost: 'free', external: false, priority: 10 });
    } catch { /* not a loopback address */ }
  }
  profiles.push({ kind: 'external', adapter: openAICompatibleAdapter({ base: '/api/llm', model: 'server', label: '외부 언어 모델', consentedProxy: true }),
    capabilities: { tools: true, streaming: true, contextTokens: 16000 }, cost: 'free', external: true, priority: 30 });
  return new ModelRouter(profiles, { externalConsent: options.externalConsent });
}
