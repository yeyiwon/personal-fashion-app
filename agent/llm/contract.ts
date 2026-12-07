// BELLO AI execution contract (docs/ai/agent-contract.md).
// A model may only *ask* for tools. Every call is validated against the registry and the
// current wardrobe before it runs, and the UI renders garment IDs from verified tool
// results, never from model text.

/** Where a model runs. Only `device` and `rules` may see personal wardrobe data. */
/** `external` exists only behind the person's consent and BELLO's server proxy (api/llm.js). */
export type ModelLocality = 'rules' | 'device' | 'external';

export type ChatRole = 'system' | 'user' | 'assistant' | 'tool';
export interface ChatMessage {
  role: ChatRole;
  content: string;
  /** assistant turns that requested tools */
  toolCalls?: ToolCall[];
  /** tool turns: which call this answers */
  toolCallId?: string;
  name?: string;
}

export interface ToolCall {
  id: string;
  name: string;
  /** raw JSON text from the model; parsed and validated by the registry */
  arguments: string;
}

/** Minimal JSON-schema subset the registry validates and adapters forward to models. */
export type FieldSchema =
  | { type: 'string'; description?: string; enum?: readonly string[]; maxLength?: number }
  | { type: 'boolean'; description?: string }
  | { type: 'array'; description?: string; items: { type: 'string'; enum?: readonly string[]; maxLength?: number }; maxItems: number };
export interface ToolSchema {
  type: 'object';
  properties: Record<string, FieldSchema>;
  required?: readonly string[];
}

/**
 * read    — returns data, changes nothing
 * propose — returns a verified outfit proposal; the UI decides whether to apply it
 * write   — persists user data; runs only with an approval issued by the UI for this exact payload
 */
export type ToolKind = 'read' | 'propose' | 'write';

export interface ToolSpec {
  name: string;
  description: string;
  kind: ToolKind;
  parameters: ToolSchema;
}

/** Events a model adapter streams for one model turn. */
export type ModelEvent =
  | { type: 'text'; delta: string }
  | { type: 'tool_call'; call: ToolCall }
  | { type: 'done'; finish: 'stop' | 'tool_calls' | 'length' };

export interface ModelRequest {
  system: string;
  messages: ChatMessage[];
  tools: ToolSpec[];
}

export interface ModelAdapter {
  id: string;
  /** shown to the person next to the answer, e.g. "Mac 기기 언어 모델" */
  label: string;
  locality: ModelLocality;
  available(signal: AbortSignal): Promise<boolean>;
  run(request: ModelRequest, signal: AbortSignal): AsyncIterable<ModelEvent>;
}

export class AgentError extends Error {
  constructor(
    readonly code:
      | 'unavailable'
      | 'timeout'
      | 'cancelled'
      | 'bad_output'
      | 'tool_rejected'
      | 'step_limit'
      | 'not_local',
    message: string,
  ) {
    super(message);
  }
}
