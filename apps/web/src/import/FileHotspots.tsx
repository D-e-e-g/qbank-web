import { useRef } from "react";
import type { ImportReport } from "../api";
import { useSize } from "../practice/hotspot-view";
import type { FileHotspot } from "./fill";
import type { Place } from "./marking";
import { PlacesLayer } from "./PlacesLayer";

/**
 * The check result's hot spot pictures: each hot spot question of the file with its places drawn
 * over its picture, so areas a writer typed as numbers can be seen before importing. A question with
 * a place still to mark (the check's `hotspot_spot_unmarked`) offers Mark the places, any other
 * Change the places; either opens the marking tool on that question of the file.
 */
export function FileHotspots({ questions, report, onMark }: { questions: readonly FileHotspot[]; report: ImportReport; onMark: (question: FileHotspot) => void }) {
  if (questions.length === 0) return null;
  return (
    <section className="file-hotspots" aria-label="Hot spot pictures">
      <span className="field-label">Hot spot pictures</span>
      {questions.map((question) => {
        const name = `Question ${String(question.index + 1)}`;
        const unmarked =
          report.issues.some((issue) => issue.code === "hotspot_spot_unmarked" && issue.question?.index === question.index) ||
          question.places.some((place) => place.areas.length === 0);
        return (
          <article key={question.index} className="file-hotspot" aria-label={name}>
            <div className="file-hotspot-head">
              <span className="file-hotspot-name">{question.id === null ? name : `${name} · ${question.id}`}</span>
              <button
                type="button"
                className="mark-link"
                onClick={() => {
                  onMark(question);
                }}
              >
                {unmarked ? "Mark the places" : "Change the places"}
              </button>
            </div>
            {question.ask.trim() ? <p className="file-hotspot-ask">{question.ask}</p> : null}
            {question.picture ? (
              <PreviewPicture url={question.picture.url} alt={question.alt} places={question.places} />
            ) : (
              <p className="field-hint">Its picture cannot be drawn. The errors above say why.</p>
            )}
            <p className="field-hint">{placesLine(question.places)}</p>
          </article>
        );
      })}
    </section>
  );
}

function PreviewPicture({ url, alt, places }: { url: string; alt: string; places: readonly Place[] }) {
  const stage = useRef<HTMLDivElement>(null);
  const size = useSize(stage);
  return (
    <div ref={stage} className="file-hotspot-stage" role="img" aria-label={alt || "The picture"}>
      <img className="mark-image file-hotspot-image" src={url} alt="" draggable={false} />
      {size ? <PlacesLayer places={places} width={size.width} height={size.height} /> : null}
    </div>
  );
}

/** "2 places: Temple, left; Temple, right, no area yet". */
function placesLine(places: readonly Place[]): string {
  if (places.length === 0) return "No places yet.";
  const named = places.map((place, index) => {
    const label = place.label.trim() || `Place ${String(index + 1)}`;
    return place.areas.length === 0 ? `${label}, no area yet` : label;
  });
  return `${String(places.length)} ${places.length === 1 ? "place" : "places"}: ${named.join("; ")}`;
}
