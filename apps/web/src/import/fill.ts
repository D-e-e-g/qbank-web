// The hot spot questions of a question file being imported: read for the check result, which draws
// each one's picture with its areas, and written back when the marking tool marks a question's
// places in the file itself. A question-writing setup can leave a place's areas empty for a person
// to mark here. The file is read as the import check reads it: one Markdown code fence around the
// JSON is set aside, and a file that is a bare list is the questions themselves.

import { pictureUrl, readArea, type HotspotArea } from "../practice/hotspot";
import { pictureOf, spotsOf, type MarkDraft, type Place, type PictureSource } from "./marking";

/** A hot spot question as the file writes it, as far as it can be read. */
export interface FileHotspot {
  /** Its place in the file's list of questions, from 0, as the check's issues name it. */
  index: number;
  /** Its `id` as the file writes it, when it has one. */
  id: string | null;
  ask: string;
  topic: string;
  rationale: string;
  /** The picture, when it can be drawn. */
  picture: { source: PictureSource; url: string } | null;
  alt: string;
  credit: string;
  /** Each place with the areas that can be drawn; none for a place still to mark. */
  places: Place[];
}

/** The text the import check parses: trimmed, with one leading and one trailing fence removed. */
function unwrap(raw: string): string {
  return raw
    .trim()
    .replace(/^```[a-zA-Z]*\s*/, "")
    .replace(/```\s*$/, "")
    .trim();
}

interface Parsed {
  root: unknown;
  list: unknown[];
}

function parse(raw: string): Parsed | null {
  let root: unknown;
  try {
    root = JSON.parse(unwrap(raw)) as unknown;
  } catch {
    return null;
  }
  if (Array.isArray(root)) return { root, list: root as unknown[] };
  if (isRecord(root) && Array.isArray(root.questions)) return { root, list: root.questions as unknown[] };
  return null;
}

/** Every hot spot question in the file, in file order; none when the file is not JSON. */
export function fileHotspots(raw: string): FileHotspot[] {
  const parsed = parse(raw);
  if (!parsed) return [];
  return parsed.list.flatMap((item, index) => {
    if (!isRecord(item) || item.type !== "hotspot") return [];
    const picture = isRecord(item.picture) ? item.picture : {};
    const url = pictureUrl(picture);
    const source: PictureSource | null = typeof picture.svg === "string" ? { svg: picture.svg } : typeof picture.src === "string" ? { src: picture.src } : null;
    const spots = Array.isArray(item.spots) ? (item.spots as unknown[]) : [];
    return [
      {
        index,
        id: typeof item.id === "string" || typeof item.id === "number" ? String(item.id) : null,
        ask: text(item.ask),
        topic: text(item.topic),
        rationale: text(item.rationale),
        picture: url !== null && source !== null ? { source, url } : null,
        alt: text(picture.alt),
        credit: text(picture.credit),
        places: spots.map((spot) => {
          const record = isRecord(spot) ? spot : {};
          const areas = Array.isArray(record.areas) ? (record.areas as unknown[]).map(readArea).filter((area): area is HotspotArea => area !== null) : [];
          return { label: text(record.label), why: text(record.why), areas };
        }),
      },
    ];
  });
}

/**
 * The file with the question at `index` as the marking tool now has it: its ask, topic, rationale,
 * picture and places. Every other field of the file and of the question stays as written. The file
 * comes back as plain JSON, its fence set aside; null when the question is not there.
 */
export function withQuestion(raw: string, index: number, draft: MarkDraft): string | null {
  const parsed = parse(raw);
  const original = parsed?.list[index];
  if (!parsed || !isRecord(original)) return null;
  const question: Record<string, unknown> = { ...original };
  setText(question, "ask", draft.ask);
  setText(question, "topic", draft.topic);
  setText(question, "rationale", draft.rationale);
  if (draft.picture) {
    // The picture's other fields stay; its source is the one the tool has, in "src" or "svg".
    const picture: Record<string, unknown> = isRecord(original.picture) ? { ...original.picture } : {};
    for (const key of ["src", "svg", "alt", "credit"]) Reflect.deleteProperty(picture, key);
    question.picture = { ...picture, ...pictureOf(draft.picture, draft) };
  }
  question.spots = spotsOf(draft.places);
  parsed.list[index] = question;
  return JSON.stringify(parsed.root, null, 2);
}

/** Sets a text field, or leaves it out when it is empty, as a file that never had it. */
function setText(record: Record<string, unknown>, key: string, value: string): void {
  if (value.trim() === "") Reflect.deleteProperty(record, key);
  else record[key] = value.trim();
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
