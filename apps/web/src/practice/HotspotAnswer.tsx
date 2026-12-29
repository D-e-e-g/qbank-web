import { useState } from "react";
import { Icon } from "../components/Icon";
import { foundBy, marksLine, markStates, sameAs, type HotspotBody, type HotspotMarks } from "./hotspot";
import { HotspotPicture } from "./HotspotPicture";
import { HotspotViewer } from "./HotspotViewer";

/**
 * The answer area of a hot spot question: the picture under the ask. While the learner answers, a tap
 * places a mark and Zoom in opens the picture full screen to place it there. Once checked, the
 * picture shows the right areas and the marks as a check or a cross, with a legend and a note
 * for each place that names it and says why.
 */
export function HotspotAnswer({
  question,
  marks,
  revealed,
  wordsBeside = false,
  onMarks,
}: {
  question: HotspotBody;
  marks: HotspotMarks;
  revealed: boolean;
  wordsBeside?: boolean;
  onMarks: (marks: HotspotMarks) => void;
}) {
  const [zoomed, setZoomed] = useState(false);
  if (revealed) return <HotspotResult question={question} marks={marks} wordsBeside={wordsBeside} />;
  const placed = marks.filter((mark) => mark !== null).length;
  return (
    <div className="hotspot">
      <HotspotPicture picture={question.picture} spots={question.spots} marks={marks} onMarks={onMarks} />
      {question.picture.credit ? <p className="hotspot-credit">{question.picture.credit}</p> : null}
      <div className="hotspot-bar">
        <span className="hotspot-status">{marksLine(marks)}</span>
        <span className="hotspot-actions">
          {marks.length > 1 && placed > 0 ? (
            <button
              type="button"
              className="hotspot-action"
              onClick={() => {
                onMarks(marks.map(() => null));
              }}
            >
              Clear marks
            </button>
          ) : null}
          <button
            type="button"
            className="hotspot-action"
            onClick={() => {
              setZoomed(true);
            }}
          >
            <Icon name="zoom-in" size={18} />
            Zoom in
          </button>
        </span>
      </div>
      {zoomed ? (
        <HotspotViewer
          question={question}
          marks={marks}
          onMarks={onMarks}
          onClose={() => {
            setZoomed(false);
          }}
        />
      ) : null}
    </div>
  );
}

function HotspotResult({ question, marks, wordsBeside }: { question: HotspotBody; marks: HotspotMarks; wordsBeside: boolean }) {
  const { spots } = question;
  const finders = foundBy(spots, marks);
  const found = finders.map((finder) => finder !== null);
  const states = markStates(spots, marks);
  const several = marks.length > 1;
  const rightMarks = states.some((state, index) => state === "right" && marks[index] !== null);
  const wrongMarks = states.some((state, index) => state === "wrong" && marks[index] !== null);
  const missedAny = found.includes(false);
  return (
    <div className="hotspot">
      <HotspotPicture picture={question.picture} spots={spots} marks={marks} states={states} found={found} />
      {question.picture.credit ? <p className="hotspot-credit">{question.picture.credit}</p> : null}
      <ul className="hotspot-legend" aria-label="Legend">
        {several ? (
          <>
            {rightMarks ? <LegendItem kind="right" text="Your mark, right" /> : null}
            {wrongMarks ? <LegendItem kind="wrong" text="Your mark, not right" /> : null}
            {missedAny ? <LegendItem kind="missed" text="A right place you missed" /> : null}
          </>
        ) : (
          <>
            {marks[0] ? <LegendItem kind={states[0] === "right" ? "right" : "wrong"} text="Your mark" /> : null}
            <LegendItem kind={found[0] ? "found" : "missed"} text="The right place" />
          </>
        )}
      </ul>
      {wordsBeside ? null : <HotspotNotes question={question} marks={marks} />}
    </div>
  );
}

/** A note for each place and each mark that missed, by name, with the reason. */
export function HotspotNotes({ question, marks }: { question: HotspotBody; marks: HotspotMarks }) {
  const { spots } = question;
  const finders = foundBy(spots, marks);
  const states = markStates(spots, marks);
  const repeats = sameAs(spots, marks);
  const several = marks.length > 1;
  const wrongMarks = marks.flatMap((mark, index) => (mark !== null && states[index] === "wrong" ? [index] : []));
  return (
    <ul className="segment-notes hotspot-notes">
      {spots.map((spot, index) => {
        const finder = finders[index] ?? null;
        if (finder === null) return null;
        return (
          <li key={`spot-${String(index)}`} className="segment-note segment-note-correct">
            <span className="choice-text">{spot.label}</span>
            <span className="choice-tag">{several ? `Mark ${String(finder)} - Correct` : "Your mark - Correct"}</span>
            {spot.why ? <span className="choice-reason">{spot.why}</span> : null}
          </li>
        );
      })}
      {several
        ? wrongMarks.map((index) => (
            <li key={`mark-${String(index)}`} className="segment-note segment-note-wrong">
              <span className="choice-text">Mark {index + 1}</span>
              <span className="choice-tag">{repeats[index] ? `Same place as mark ${String(repeats[index])}, no extra point` : "Not on a right place"}</span>
            </li>
          ))
        : null}
      {spots.map((spot, index) => {
        if (finders[index] !== null) return null;
        return (
          <li key={`missed-${String(index)}`} className="segment-note segment-note-missed">
            <span className="choice-text">{spot.label}</span>
            <span className="choice-tag">Missed</span>
            {spot.why ? <span className="choice-reason">{spot.why}</span> : null}
          </li>
        );
      })}
    </ul>
  );
}

function LegendItem({ kind, text }: { kind: "right" | "wrong" | "found" | "missed"; text: string }) {
  return (
    <li className="hotspot-legend-item">
      {kind === "right" || kind === "wrong" ? (
        <span className={`hotspot-key-mark hotspot-key-mark-${kind}`} aria-hidden="true">
          <Icon name={kind === "right" ? "check" : "x"} size={10} strokeWidth={3.5} />
        </span>
      ) : (
        <span className={`hotspot-key-area hotspot-key-area-${kind}`} aria-hidden="true" />
      )}
      {text}
    </li>
  );
}
