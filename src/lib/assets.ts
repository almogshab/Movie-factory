import path from 'node:path';

export const assetDir = path.join(process.cwd(), 'data', 'assets');
export const MIME = {
  png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  mp4: 'video/mp4', webm: 'video/webm',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4',
} as const;
// <uuid 8-4-4-4-12>.<known extension>
export const ASSET_FILENAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|gif|webp|mp4|webm|mp3|wav|ogg|m4a)$/;
export const MAX_MB = { image: 10, audio: 30, video: 100 };

// The type is decided by the file's bytes, never by its name or declared MIME.
export function detectExtension(b: Buffer): keyof typeof MIME | null {
  const at = (from: number, to: number) => b.toString('latin1', from, to);
  if (at(0, 8) === '\x89PNG\r\n\x1a\n') return 'png';
  if (at(0, 3) === '\xff\xd8\xff') return 'jpg';
  if (at(0, 4) === 'GIF8') return 'gif';
  if (at(0, 4) === 'RIFF') return at(8, 12) === 'WEBP' ? 'webp' : at(8, 12) === 'WAVE' ? 'wav' : null;
  if (at(4, 8) === 'ftyp') {
    const brand = at(8, 12);
    if (brand.startsWith('M4A')) return 'm4a';
    return /^(isom|iso2|iso5|iso6|mp41|mp42|avc1|M4V |dash)$/.test(brand) ? 'mp4' : null;
  }
  if (at(0, 4) === '\x1a\x45\xdf\xa3') return 'webm';
  if (at(0, 4) === 'OggS') return 'ogg';
  if (at(0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe6) === 0xe2)) return 'mp3';
  return null;
}
