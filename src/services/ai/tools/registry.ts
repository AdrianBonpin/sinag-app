import type { ToolHandler, ToolDefinition, ToolCallRequest, ToolCallResult } from './types';

const handlers = new Map<string, ToolHandler>();

export function registerTool(handler: ToolHandler): void {
  if (handlers.has(handler.definition.name)) {
    console.warn(`[ToolRegistry] Overwriting tool: ${handler.definition.name}`);
  }
  handlers.set(handler.definition.name, handler);
}

export function getToolDefinitions(allowNetwork: boolean): ToolDefinition[] {
  const defs: ToolDefinition[] = [];
  for (const handler of handlers.values()) {
    if (!allowNetwork && handler.definition.requiresNetwork) continue;
    defs.push(handler.definition);
  }
  return defs;
}

export async function executeToolCall(
  request: ToolCallRequest,
): Promise<ToolCallResult> {
  const handler = handlers.get(request.name);
  if (!handler) {
    return {
      tool_call_id: request.id,
      role: 'tool',
      content: JSON.stringify({ error: `Unknown tool: ${request.name}` }),
    };
  }

  try {
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Tool execution timed out')), 10_000),
    );

    const result = await Promise.race([handler.execute(request.arguments), timeoutPromise]);
    const sanitized = result.slice(0, 2000); // Cap at 2000 chars
    return { tool_call_id: request.id, role: 'tool', content: sanitized };
  } catch (error: any) {
    return {
      tool_call_id: request.id,
      role: 'tool',
      content: JSON.stringify({ error: error?.message ?? 'Tool execution failed' }),
    };
  }
}

export function getRegisteredToolNames(): string[] {
  return Array.from(handlers.keys());
}