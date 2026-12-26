import { computeTotalDuration, VideoProjectConfigSchema, type Scene, type VideoProjectConfig } from './schema/project';

export const WORDS_PER_SECOND = 2.5;
export const MIN_SCENE_SECONDS = 2.5;
export const MAX_SCENE_SECONDS = 12;

const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length;
const estimate = (text: string) => Math.max(MIN_SCENE_SECONDS, Math.ceil((countWords(text) / WORDS_PER_SECOND) * 10) / 10);

/** Splits a long paragraph between sentences. A single over-long sentence stays whole, so no text is cut. */
function splitParagraph(paragraph: string) {
  const limit = MAX_SCENE_SECONDS * WORDS_PER_SECOND;
  if (countWords(paragraph) <= limit) return [paragraph];
  const parts: string[] = [];
  for (const sentence of paragraph.split(/(?<=[.!?…]["'”’)\]]?)\s+/)) {
    const last = parts.at(-1);
    if (last !== undefined && countWords(last) + countWords(sentence) <= limit) parts[parts.length - 1] = `${last} ${sentence}`;
    else parts.push(sentence);
  }
  return parts;
}

let counter = 0;
// Not crypto.randomUUID: it is unavailable when the editor is opened over plain http on a LAN.
const sceneId = () => `s${Date.now().toString(36)}-${(counter++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function scriptToScenes(rawText: string): Scene[] {
  return rawText
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split(/^[ \t]*(?:-{3,}[ \t]*)?$/m)
    .map((p) => p.trim())
    .filter(Boolean)
    .flatMap(splitParagraph)
    .map((text) => ({ id: sceneId(), type: 'text' as const, text, durationInSeconds: estimate(text), transition: 'fade' as const }));
}

/** Validates a full project JSON and keeps the fields that belong to the existing project. */
export function importProjectJson(current: VideoProjectConfig, raw: string): VideoProjectConfig {
  let data: unknown;
  try {
    // AI assistants often wrap JSON in a Markdown code fence.
    data = JSON.parse(raw.replace(/^\uFEFF/, '').trim().replace(/^```(?:json)?\s*|\s*```$/g, ''));
  } catch (e) {
    throw new Error(`ה-JSON לא תקין: ${(e as Error).message}`);
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('ה-JSON חייב להיות אובייקט של פרויקט');

  const { id, status, outputPath, renderError, createdAt, updatedAt } = current;
  const merged = { ...data, id, status, outputPath, renderError, createdAt, updatedAt, durationInSeconds: 1 };
  const result = VideoProjectConfigSchema.safeParse(merged);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new Error(`ה-JSON לא תואם למבנה הפרויקט (${issue.path.join('.') || 'שורש'}): ${issue.message}`);
  }
  return { ...result.data, durationInSeconds: computeTotalDuration(result.data.scenes) };
}
