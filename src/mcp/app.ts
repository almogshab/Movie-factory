// The MCP protocol layer. All behaviour lives in src/lib/project-tools.ts.
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { CallToolRequestSchema, ListToolsRequestSchema, type CallToolResult, type Tool } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { callTool, ToolError, tools } from '@/lib/project-tools';

const READ_ONLY = new Set(['get_project_schema', 'list_projects', 'get_project', 'get_render_status']);

export const listTools = (): Tool[] =>
  Object.entries(tools).map(([name, t]) => ({
    name,
    description: t.description,
    inputSchema: z.toJSONSchema(t.input, { io: 'input' }) as Tool['inputSchema'],
    annotations: { readOnlyHint: READ_ONLY.has(name), destructiveHint: name === 'delete_project' },
  }));

export async function handleToolCall(name: string, args: unknown): Promise<CallToolResult> {
  try {
    return { content: [{ type: 'text', text: JSON.stringify(await callTool(name, args), null, 2) }] };
  } catch (e) {
    const error = e instanceof ToolError ? { code: e.code, message: e.message, issues: e.issues } : { code: 'internal', message: 'הפעולה נכשלה' };
    return { isError: true, content: [{ type: 'text', text: JSON.stringify({ error }, null, 2) }] };
  }
}

export function createMcpServer() {
  const server = new Server(
    { name: 'movie-factory', version: '0.1.0' },
    { capabilities: { tools: {} }, instructions: 'Call get_project_schema before creating or updating a video project.' },
  );
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: listTools() }));
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => handleToolCall(params.name, params.arguments));
  return server;
}
