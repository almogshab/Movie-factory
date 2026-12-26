import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import type http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { after, before, test } from 'node:test';
import { downloadAsset, isBlockedAddress } from '@/engines/safe-download';

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const v4 = (...parts: number[]) => parts.join('.');
const web = (host: string, p = '/a') => `http://${host}${p}`;
let dir = '';
before(async () => { dir = await mkdtemp(path.join(tmpdir(), 'ssrf-')); });
after(() => rm(dir, { recursive: true, force: true }));
const dest = () => path.join(dir, 'file');

type Reply = { status?: number; headers?: Record<string, string>; body?: Buffer };

/** A fake DNS + transport. Like Node, it resolves names through options.lookup when "connecting". */
function network(dns: Record<string, string>, replies: Record<string, Reply>) {
  const visited: string[] = [];
  const request = ((url: URL, options: http.RequestOptions, onResponse: (r: unknown) => void) => {
    const req = Object.assign(new EventEmitter(), {
      end() {
        const reply = () => {
          visited.push(url.href);
          const r = replies[url.href] ?? { status: 404 };
          onResponse(Object.assign(Readable.from(r.body ? [r.body] : []), { statusCode: r.status ?? 200, headers: r.headers ?? {} }));
        };
        if (!dns[url.hostname] || !options.lookup) return reply();
        options.lookup(url.hostname, { all: true }, (error) => (error ? req.emit('error', error) : reply()));
      },
    });
    return req;
  }) as unknown as typeof http.request;
  const lookup = ((host: string, _options: unknown, callback: (e: null, a: { address: string; family: number }[]) => void) =>
    callback(null, [{ address: dns[host], family: dns[host].includes(':') ? 6 : 4 }])) as never;
  return { visited, options: { request, lookup, allowPrivate: false } };
}

const PUBLIC = v4(93, 184, 216, 34);
const PRIVATE = [v4(0, 0, 0, 0), v4(127, 0, 0, 1), v4(169, 254, 1, 1), v4(10, 1, 2, 3), v4(172, 16, 0, 1), v4(172, 31, 255, 255), v4(192, 168, 1, 1), v4(100, 64, 0, 1)];

test('classifies private and public addresses', () => {
  const v6 = ['::1', '::', 'fc00::1', 'fd12::1', 'fe80::1', `::ffff:${v4(127, 0, 0, 1)}`, '::ffff:7f00:1', 'not-an-ip'];
  for (const ip of [...PRIVATE, ...v6]) assert.equal(isBlockedAddress(ip), true, ip);
  for (const ip of [PUBLIC, v4(172, 32, 0, 1), v4(100, 128, 0, 1), '2606:4700:4700::1111']) assert.equal(isBlockedAddress(ip), false, ip);
});

test('blocks localhost, private literals, IPv6 and non-http protocols before connecting', async () => {
  const net = network({}, {});
  const hosts = ['localhost', 'app.localhost.', '2130706433', '[::1]', '[fe80::1]', `[::ffff:${v4(192, 168, 0, 1)}]`, ...PRIVATE];
  for (const host of hosts) await assert.rejects(downloadAsset(web(host), dest(), 'image', net.options), /חסומה/, host);
  await assert.rejects(downloadAsset('ftp://ok.example/a', dest(), 'image', net.options), /פרוטוקול/);
  assert.deepEqual(net.visited, []);
});

test('blocks a public-looking name that resolves to a private address', async () => {
  const net = network({ 'inner.example': PRIVATE[6] }, { [web('inner.example')]: { body: PNG } });
  await assert.rejects(downloadAsset(web('inner.example'), dest(), 'image', net.options), /חסומה/);
  assert.deepEqual(net.visited, []);
});

test('blocks a redirect to an internal address, by literal and by DNS', async () => {
  for (const target of [web(PRIVATE[2]), web('inner.example'), 'ftp://ok.example/a']) {
    const net = network({ 'ok.example': PUBLIC, 'inner.example': '::1' }, {
      [web('ok.example')]: { status: 302, headers: { location: target } },
      [web('inner.example')]: { body: PNG },
    });
    await assert.rejects(downloadAsset(web('ok.example'), dest(), 'image', net.options), /חסומה|פרוטוקול/, target);
    assert.deepEqual(net.visited, [web('ok.example')]);
  }
});

test('downloads a public file and follows a safe redirect', async () => {
  const net = network({ 'ok.example': PUBLIC }, {
    [web('ok.example')]: { status: 301, headers: { location: '/b' } },
    [web('ok.example', '/b')]: { body: PNG },
  });
  assert.equal(await downloadAsset(web('ok.example'), dest(), 'image', net.options), 'png');
  assert.deepEqual(await readFile(dest()), PNG);
});

test('limits redirects and size, and rejects playlists', async () => {
  const net = network({ 'ok.example': PUBLIC }, {
    [web('ok.example', '/loop')]: { status: 302, headers: { location: '/loop' } },
    [web('ok.example', '/big')]: { body: PNG },
    [web('ok.example', '/list.m3u8')]: { body: Buffer.from('#EXTM3U\nsegment0.ts\n') },
  });
  await assert.rejects(downloadAsset(web('ok.example', '/loop'), dest(), 'image', net.options), /הפניות/);
  await assert.rejects(downloadAsset(web('ok.example', '/big'), dest(), 'image', { ...net.options, maxBytes: 4 }), /גדול/);
  await assert.rejects(downloadAsset(web('ok.example', '/list.m3u8'), dest(), 'video', net.options), /תוכן הקובץ/);
  await assert.rejects(readFile(dest()));
});

test('allowPrivate is an explicit opt-out', async () => {
  const net = network({}, { [web(PRIVATE[1])]: { body: PNG } });
  assert.equal(await downloadAsset(web(PRIVATE[1]), dest(), 'image', { ...net.options, allowPrivate: true }), 'png');
});
