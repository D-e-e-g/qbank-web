import { useEffect, useMemo, useState } from "react";
import { Button } from "../components/Button";
import { Icon } from "../components/Icon";
import { TextField } from "../components/TextField";
import type { HotspotPoint } from "../practice/hotspot";
import { MarkCanvas, type Selection } from "./MarkCanvas";
import { startDraft, type FileHotspot } from "./fill";
import { emptyPlace, MAX_PLACES, questionFile, sizeText, type MarkDraft, type Place, type Tool } from "./marking";
import { PictureError, preparePicture, type PreparedPicture } from "./shrink";

/** The picture being marked: as the file will carry it, what an img draws, and what the tool did to it. */
type ToolPicture = Pick<PreparedPicture, "source" | "url" | "note">;

const TOOLS: readonly { value: Tool; label: string }[] = [
  { value: "ellipse", label: "Oval" },
  { value: "rect", label: "Box" },
  { value: "polygon", label: "Free outline" },
];

const SHAPE_WORDS: Record<Tool, string> = { ellipse: "oval", rect: "box", polygon: "free outline" };

/**
 * Import's third way to add a question: Mark a picture. Choose any picture, draw the right area of
 * each place on it as an oval, a box or a free outline, and name each place and say why. The tool
 * shrinks the picture to the sharpest size under 300 KB and makes one hot spot question, which
 * Check file then runs through the usual import check. Opened from the check result on a hot spot
 * question of the file being imported (`start`), it begins with that question's picture, words and
 * places. `onDraft` gets the question as it changes.
 */
export function MarkPicture({ start = null, onDraft }: { start?: FileHotspot | null; onDraft: (draft: MarkDraft) => void }) {
  const [picture, setPicture] = useState<ToolPicture | null>(() => (start?.picture ? { ...start.picture, note: "from the file" } : null));
  const [fileName, setFileName] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [begin] = useState(() => (start ? startDraft(start) : null));
  const [alt, setAlt] = useState(begin?.alt ?? "");
  const [credit, setCredit] = useState(begin?.credit ?? "");
  const [topic, setTopic] = useState(begin?.topic ?? "");
  const [ask, setAsk] = useState(begin?.ask ?? "");
  const [rationale, setRationale] = useState(begin?.rationale ?? "");
  const [places, setPlaces] = useState<Place[]>(() => begin?.places ?? [emptyPlace()]);
  // The first place with no area yet, which is the one a question from the file was opened to mark.
  const [active, setActive] = useState(() => Math.max(0, start?.places.findIndex((place) => place.areas.length === 0) ?? 0));
  const [selected, setSelected] = useState<Selection | null>(null);
  const [tool, setTool] = useState<Tool>("ellipse");
  const [outline, setOutline] = useState<HotspotPoint[]>([]);
  // The file as it was when copied, so the button says Copied only until the file changes.
  const [copied, setCopied] = useState<string | null>(null);

  const draft = useMemo<MarkDraft>(() => ({ topic, ask, rationale, alt, credit, picture: picture?.source ?? null, places }), [topic, ask, rationale, alt, credit, picture, places]);
  useEffect(() => {
    onDraft(draft);
  }, [draft, onDraft]);
  // A new question can be copied as a file of its own; one from the file is already in its file.
  const file = start ? null : questionFile(draft);

  const choose = (chosen: File) => {
    setProblem(null);
    setOpening(true);
    void preparePicture(chosen)
      .then((prepared) => {
        setPicture(prepared);
        setFileName(chosen.name);
        // Areas drawn on another picture do not belong on this one.
        setPlaces((last) => last.map((place) => ({ ...place, areas: [] })));
        setSelected(null);
        setOutline([]);
      })
      .catch((caught: unknown) => {
        setProblem(caught instanceof PictureError ? caught.message : "This picture could not be opened here.");
      })
      .finally(() => {
        setOpening(false);
      });
  };

  const editPlace = (index: number, change: Partial<Place>) => {
    setPlaces((last) => last.map((place, at) => (at === index ? { ...place, ...change } : place)));
  };

  const select = (selection: Selection | null) => {
    setSelected(selection);
    if (selection) setActive(selection.place);
  };

  const selectedArea = selected ? places[selected.place]?.areas[selected.area] : undefined;
  return (
    <div className="mark-tool">
      <div className="mark-picture">
        <span className="field-label">Picture</span>
        {picture ? (
          <MarkCanvas
            url={picture.url}
            alt={alt}
            places={places}
            active={active}
            selected={selected}
            tool={tool}
            outline={outline}
            onPlaces={setPlaces}
            onSelect={select}
            onOutline={setOutline}
          />
        ) : null}
        {picture ? (
          <>
            <div className="mark-tools" role="radiogroup" aria-label="Shape to draw">
              {TOOLS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  role="radio"
                  aria-checked={tool === item.value}
                  className="mark-tool-chip"
                  onClick={() => {
                    setTool(item.value);
                    setOutline([]);
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="field-hint mark-note">
              {[fileName, picture.note, selectedArea ? `the area is ${sizeText(selectedArea)}` : null].filter(Boolean).join(" · ")}
            </p>
            {selected && selectedArea ? (
              <button
                type="button"
                className="mark-link mark-remove-area"
                onClick={() => {
                  setPlaces((last) => last.map((place, at) => (at === selected.place ? { ...place, areas: place.areas.filter((_, part) => part !== selected.area) } : place)));
                  setSelected(null);
                }}
              >
                Remove this area
              </button>
            ) : null}
          </>
        ) : null}
        <PicturePick hasPicture={picture !== null} opening={opening} onChoose={choose} />
        {problem ? <p className="form-error">{problem}</p> : null}
      </div>
      <div className="mark-fields">
        <TextField label="Question" value={ask} hint="What to mark, and for several places how many." onChange={setAsk} />
        {places.map((place, index) => (
          <section
            key={index}
            className={index === active ? "mark-place mark-place-active" : "mark-place"}
            aria-label={`Place ${String(index + 1)}`}
            onFocusCapture={() => {
              setActive(index);
            }}
            onPointerDown={() => {
              setActive(index);
            }}
          >
            <div className="mark-place-head">
              <span className="mark-place-title">
                <span className="mark-place-number">{index + 1}</span>
                Place {index + 1}
              </span>
              {places.length > 1 ? (
                <button
                  type="button"
                  className="mark-link"
                  onClick={(event) => {
                    event.stopPropagation();
                    setPlaces((last) => last.filter((_, at) => at !== index));
                    setActive((last) => Math.max(0, last >= index ? last - 1 : last));
                    setSelected(null);
                  }}
                >
                  Remove place
                </button>
              ) : null}
            </div>
            <TextField
              label="Name of this place"
              value={place.label}
              onChange={(value) => {
                editPlace(index, { label: value });
              }}
            />
            <TextField
              label="Why it is right"
              value={place.why}
              onChange={(value) => {
                editPlace(index, { why: value });
              }}
            />
            <p className="field-hint">{areasLine(place, index === active)}</p>
          </section>
        ))}
        {places.length < MAX_PLACES ? (
          <Button
            variant="secondary"
            className="mark-add-place"
            onClick={() => {
              setPlaces((last) => [...last, emptyPlace()]);
              setActive(places.length);
              setSelected(null);
            }}
          >
            <Icon name="plus" size={18} />
            Another place
          </Button>
        ) : null}
        <TextField label="Picture description" value={alt} hint="Read aloud by screen readers. Required." onChange={setAlt} />
        <TextField label="Credit" value={credit} hint="Optional. Shown under the picture." onChange={setCredit} />
        <TextField label="Topic" value={topic} hint="Optional. Shown above the question, and names the set." onChange={setTopic} />
        <TextField label="Rationale" value={rationale} hint="Optional. Shown after the answer is checked." multiline onChange={setRationale} />
        {file ? (
          <Button
            variant="secondary"
            onClick={() => {
              void navigator.clipboard.writeText(file).then(() => {
                setCopied(file);
              });
            }}
          >
            <Icon name="copy" size={18} />
            {copied === file ? "Copied" : "Copy the question JSON"}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function PicturePick({ hasPicture, opening, onChoose }: { hasPicture: boolean; opening: boolean; onChoose: (file: File) => void }) {
  return (
    <label className={hasPicture ? "file-pick mark-pick mark-pick-again" : "file-pick mark-pick"}>
      <Icon name="image" size={24} />
      <span className="file-pick-copy">
        <span className="file-pick-name">{opening ? "Opening the picture" : hasPicture ? "Choose another picture" : "Choose a picture"}</span>
        <span className="field-hint">{hasPicture ? "The areas start over on a new picture." : "Any picture. It is shrunk to fit 300 KB."}</span>
      </span>
      <input
        className="file-input"
        type="file"
        accept="image/*,.svg"
        aria-label="Picture to mark"
        disabled={opening}
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          event.target.value = "";
          if (chosen) onChoose(chosen);
        }}
      />
    </label>
  );
}

/** What a place has drawn so far, and where a new area goes. */
function areasLine(place: Place, active: boolean): string {
  if (place.areas.length === 0) return active ? "No area yet. Draw one on the picture." : "No area yet. Select this place, then draw on the picture.";
  const shapes = place.areas.map((area) => `${SHAPE_WORDS[area.shape]}, ${sizeText(area)}`).join("; ");
  return `${String(place.areas.length)} ${place.areas.length === 1 ? "area" : "areas"}: ${shapes}`;
}
