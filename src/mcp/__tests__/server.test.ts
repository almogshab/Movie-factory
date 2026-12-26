import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';

const root = process.cwd();
const sandbox = mkdtempSync(path.join(tmpdir(), 'mf-mcp-'));
process.chdir(sandbox);
after(() => {
  process.chdir(root);
  rmSync(sandbox, { recursive: true, force: true });
});

const text = (result: { content: unknown }) => JSON.parse((result.content as { text: string }[])[0].text);

test('the MCP handlers expose the nine tools and report errors as tool results', async () => {
  const { listTools, handleToolCall } = await import('@/mcp/app');
  const names = listTools().map((t) => t.name);
  assert.deepEqual(names, [
    'get_project_schema', 'list_projects', 'get_project', 'create_project', 'update_project',
    'duplicate_project', 'delete_project', 'render_project', 'get_render_status',
  ]);
  for (const tool of listTools()) assert.equal(tool.inputSchema.type, 'object', tool.name);

  const created = await handleToolCall('create_project', { title: 'MCP' });
  assert.equal(created.isError, undefined);
  assert.equal(text(created).project.title, 'MCP');

  const bad = await handleToolCall('create_project', { title: '' });
  assert.equal(bad.isError, true);
  assert.equal(text(bad).error.code, 'invalid_input');
});

test('HTTP mode refuses to start without a token', async () => {
  const { createHttpServer } = await import('@/mcp/http');
  for (const token of [undefined, '', '   ']) assert.throws(() => createHttpServer(token), /MCP_AUTH_TOKEN/);
});

test('HTTP mode answers 401 without a valid bearer token and serves MCP with it', async (t) => {
  const { createHttpServer } = await import('@/mcp/http');
  const server = createHttpServer('s3cret-token');
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise<void>((resolve) => { server.closeAllConnections(); server.close(() => resolve()); }));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`;
  const send = (headers: Record<string, string>) => fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
  });

  const rejected: Record<string, string>[] = [{}, { Authorization: 'Bearer wrong' }, { Authorization: 's3cret-token' }, { Authorization: 'Basic s3cret-token' }];
  for (const headers of rejected) assert.equal((await send(headers)).status, 401);

  const auth = { Authorization: 'Bearer s3cret-token' };
  assert.equal((await send({ ...auth, Origin: 'https://evil.example' })).status, 403);
  const ok = await send(auth);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).result.tools.length, 9);
});
