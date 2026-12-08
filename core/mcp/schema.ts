// YEIWON CORE · Minimal JSON-Schema validation for tool inputs and outputs (object/string/number/
// boolean/array, required, enum, maxLength, maxItems, minimum/maximum, no extra properties).
export type JsonSchema =
  | { type: 'object'; properties: Record<string, JsonSchema>; required?: string[]; additionalProperties?: boolean; description?: string }
  | { type: 'string'; enum?: string[]; maxLength?: number; description?: string }
  | { type: 'number' | 'integer'; minimum?: number; maximum?: number; description?: string }
  | { type: 'boolean'; description?: string }
  | { type: 'array'; items: JsonSchema; maxItems?: number; description?: string };

export function check(schema: JsonSchema, value: unknown, path = '$'): string | null {
  switch (schema.type) {
    case 'object': {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return `${path}: 객체가 필요합니다`;
      const v = value as Record<string, unknown>;
      for (const k of schema.required ?? []) if (v[k] === undefined) return `${path}.${k}: 필수 항목 누락`;
      for (const k of Object.keys(v)) {
        if (!schema.properties[k]) { if (schema.additionalProperties === true) continue; return `${path}.${k}: 알 수 없는 항목`; }
        const e = check(schema.properties[k], v[k], `${path}.${k}`); if (e) return e;
      }
      return null;
    }
    case 'string':
      if (typeof value !== 'string') return `${path}: 문자열이 필요합니다`;
      if (schema.maxLength !== undefined && value.length > schema.maxLength) return `${path}: 너무 깁니다`;
      if (schema.enum && !schema.enum.includes(value)) return `${path}: ${schema.enum.join(', ')} 중 하나여야 합니다`;
      return null;
    case 'number': case 'integer':
      if (typeof value !== 'number' || !Number.isFinite(value) || (schema.type === 'integer' && !Number.isInteger(value))) return `${path}: 숫자가 필요합니다`;
      if (schema.minimum !== undefined && value < schema.minimum) return `${path}: ${schema.minimum} 이상이어야 합니다`;
      if (schema.maximum !== undefined && value > schema.maximum) return `${path}: ${schema.maximum} 이하여야 합니다`;
      return null;
    case 'boolean': return typeof value === 'boolean' ? null : `${path}: true/false가 필요합니다`;
    case 'array': {
      if (!Array.isArray(value)) return `${path}: 배열이 필요합니다`;
      if (schema.maxItems !== undefined && value.length > schema.maxItems) return `${path}: 최대 ${schema.maxItems}개`;
      for (let i = 0; i < value.length; i++) { const e = check(schema.items, value[i], `${path}[${i}]`); if (e) return e; }
      return null;
    }
  }
}
