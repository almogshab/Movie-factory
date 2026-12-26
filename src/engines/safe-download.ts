import { lookup as dnsLookup } from 'node:dns';
import { createWriteStream } from 'node:fs';
import { open, rm } from 'node:fs/promises';
import http, { type IncomingMessage } from 'node:http';
import https from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { detectExtension, MAX_MB, MIME } from '@/lib/assets';

export type AssetKind = keyof typeof MAX_MB;

export type DownloadOptions = {
  allowPrivate?: boolean;
  maxBytes?: number;
  timeoutMs?: number;
  maxRedirects?: number;
  /** Replaceable so tests need no network. */
  lookup?: typeof dnsLookup;
  request?: typeof http.request;
};

// Two lists on purpose: an IPv4-mapped IPv6 rule in a shared BlockList would also match every IPv4 address.
const v4 = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3],
] as const) v4.addSubnet(net, bits, 'ipv4');
const v6 = new BlockList();
for (const [net, bits] of [
  ['::', 96], // unspecified, loopback and IPv4-compatible
  ['::ffff:0:0', 96], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['2002::', 16], // forms that embed an IPv4 address
  ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8],
] as const) v6.addSubnet(net, bits, 'ipv6');

export function isBlockedAddress(address: string) {
  const ip = address.split('%')[0];
  const family = isIP(ip);
  if (family === 4) return v4.check(ip, 'ipv4');
  return family !== 6 || v6.check(ip, 'ipv6');
}

const blocked = (what: string) => new Error(`כתובת פנימית חסומה: ${what}. לשירות מקומי מהימן הגדירו ALLOW_PRIVATE_ASSET_URLS=true`);

/** A DNS lookup that runs at connect time and refuses the host if any of its addresses is private. */
function guardedLookup(lookup: typeof dnsLookup): LookupFunction {
  return (hostname, options, callback) => {
    lookup(hostname, { ...options, all: true }, (error, addresses) => {
      if (error) return callback(error, '');
      const bad = addresses.find((a) => isBlockedAddress(a.address));
      if (bad) return callback(blocked(`${hostname} (${bad.address})`), '');
      if (!addresses.length) return callback(new Error(`לא נמצאה כתובת עבור ${hostname}`), '');
      if (options.all) callback(null, addresses);
      else callback(null, addresses[0].address, addresses[0].family);
    });
  };
}

function get(url: URL, signal: AbortSignal, allowPrivate: boolean, options: DownloadOptions) {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error(`פרוטוקול לא נתמך: ${url.protocol}`);
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  // Node skips the lookup for IP literals, so they are checked here.
  if (!allowPrivate && (/(^|\.)localhost$/i.test(host) || (isIP(host) && isBlockedAddress(host)))) throw blocked(host);
  const request = options.request ?? (url.protocol === 'https:' ? https.request : http.request);
  return new Promise<IncomingMessage>((resolve, reject) => {
    const req = request(url, {
      signal,
      agent: false, // never reuse a socket that was opened without these checks
      headers: { 'accept-encoding': 'identity', 'user-agent': 'movie-factory' },
      lookup: allowPrivate ? options.lookup : guardedLookup(options.lookup ?? dnsLookup),
    }, resolve);
    req.on('error', reject);
    req.end();
  });
}

/**
 * The only way remote assets enter the app. Downloads to `dest` and returns the detected extension.
 * Every redirect hop is validated again, and the content must really be media of the wanted kind.
 */
export async function downloadAsset(source: string, dest: string, kind: AssetKind, options: DownloadOptions = {}) {
  const allowPrivate = options.allowPrivate ?? process.env.ALLOW_PRIVATE_ASSET_URLS === 'true';
  const maxBytes = options.maxBytes ?? MAX_MB[kind] * 1024 * 1024;
  const maxRedirects = options.maxRedirects ?? 5;
  const signal = AbortSignal.timeout(options.timeoutMs ?? (kind === 'video' ? 5 * 60_000 : 60_000));
  const tooBig = () => new Error(`הקובץ גדול מ-${Math.round(maxBytes / 1024 / 1024)}MB: ${source}`);

  try {
    let url = new URL(source);
    for (let hop = 0; ; hop++) {
      const response = await get(url, signal, allowPrivate, options);
      const status = response.statusCode ?? 0;
      if ([301, 302, 303, 307, 308].includes(status) && response.headers.location) {
        response.destroy();
        if (hop >= maxRedirects) throw new Error(`יותר מדי הפניות: ${source}`);
        url = new URL(response.headers.location, url);
        continue;
      }
      if (status !== 200) {
        response.destroy();
        throw new Error(`ההורדה נכשלה (${status}): ${source}`);
      }
      if (Number(response.headers['content-length'] ?? 0) > maxBytes) {
        response.destroy();
        throw tooBig();
      }
      let size = 0;
      const limit = new Transform({
        transform(chunk: Buffer, _encoding, done) {
          size += chunk.length;
          done(size > maxBytes ? tooBig() : null, chunk);
        },
      });
      await pipeline(response, limit, createWriteStream(dest), { signal });
      break;
    }
    return await assertMediaKind(dest, kind, source);
  } catch (error) {
    await rm(dest, { force: true });
    if (signal.aborted) throw new Error(`ההורדה ארכה יותר מדי: ${source}`);
    throw error;
  }
}

/** Checks magic bytes, so playlists (m3u8, pls) and other disguised files never reach FFmpeg. */
export async function assertMediaKind(file: string, kind: AssetKind, label: string) {
  const handle = await open(file, 'r');
  const head = Buffer.alloc(16);
  try {
    await handle.read(head, 0, 16, 0);
  } finally {
    await handle.close();
  }
  const ext = detectExtension(head);
  // An MP4 or WebM container is also a normal carrier for audio.
  const ok = ext && (MIME[ext].startsWith(`${kind}/`) || (kind === 'audio' && (ext === 'mp4' || ext === 'webm')));
  if (!ok) throw new Error(`תוכן הקובץ אינו ${{ image: 'תמונה', video: 'וידאו', audio: 'אודיו' }[kind]} נתמך: ${label}`);
  return ext;
}
