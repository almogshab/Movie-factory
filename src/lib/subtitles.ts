import { z } from 'zod';
import { CaptionSegmentSchema } from './schema/project';

export type CaptionSegment = z.infer<typeof CaptionSegmentSchema>;

// SRT: 00:00:01,000   VTT: 00:00:01.000 or 00:01.000
const TIME = String.raw`(?:(\d{1,3}):)?([0-5]?\d):([0-5]\d)[.,](\d{1,3})`;
const TIMING = new RegExp(String.raw`^\s*${TIME}\s*-->\s*${TIME}(?:\s+.*)?$`);
const TAGS = /<\/?(?:i|b|u|c|v|lang|ruby|rt|font)(?:[.\s][^>]*)?>|<\d[\d:.]*>|\{\\[^}]*\}/gi;
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', nbsp: '\u00a0', lrm: '\u200e', rlm: '\u200f' };

const seconds = (h = '0', m: string, s: string, ms: string) =>
  (Number(h) * 3_600_000 + Number(m) * 60_000 + Number(s) * 1000 + Number(ms.padEnd(3, '0'))) / 1000;

/** Parses SRT or WebVTT. Throws an Error with a readable message on malformed input. */
export function parseSubtitles(content: string): CaptionSegment[] {
  const text = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  const vtt = /^WEBVTT(?=$|[ \t\n])/.test(text);
  const blocks = text.split(/\n[ \t]*\n/).map((b) => b.trim()).filter(Boolean);
  if (vtt) blocks.shift(); // header block

  const segments: CaptionSegment[] = [];
  for (const [i, block] of blocks.entries()) {
    if (vtt && /^(NOTE|STYLE|REGION)(\s|$)/.test(block)) continue;
    const lines = block.split('\n');
    const at = lines[0].includes('-->') ? 0 : 1; // an optional cue number / identifier comes first
    const match = TIMING.exec(lines[at] ?? '');
    if (!match) throw new Error(`פורמט כתוביות לא תקין בבלוק ${i + 1}: "${block.slice(0, 40)}"`);
    let body = lines.slice(at + 1).join('\n').replace(TAGS, '');
    if (vtt) body = body.replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g, (_, name: string) => ENTITIES[name]);
    body = body.trim();
    if (!body) continue;
    const parsed = CaptionSegmentSchema.safeParse({
      start: seconds(match[1], match[2], match[3], match[4]),
      end: seconds(match[5], match[6], match[7], match[8]),
      text: body,
    });
    if (!parsed.success) throw new Error(`כתובית לא תקינה בבלוק ${i + 1}: ${parsed.error.issues[0].message}`);
    segments.push(parsed.data);
  }
  if (!segments.length) throw new Error('לא נמצאו כתוביות. ודאו שהתוכן בפורמט SRT או VTT.');
  return segments;
}
