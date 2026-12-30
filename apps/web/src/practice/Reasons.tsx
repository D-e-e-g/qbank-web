import type { ReactNode } from "react";
import { HotspotNotes } from "./HotspotAnswer";
import { choiceLetter, type Draft, type HighlightSegment, type Layout, type LoadedQuestion } from "./model";
import { markText, orderResult, reasonId, revealState, type Outcome } from "./reveal";

/** How each part of a checked answer came out and why, for the column beside answers drawn with wordsBeside. */
export function AnswerReasons({ loaded, layout, draft }: { loaded: LoadedQuestion; layout: Layout; draft: Draft }) {
  const notes = reasonNotes(loaded, layout, draft);
  if (notes === null) return null;
  return (
    <section>
      <h2 className="runner-kicker">Answers</h2>
      {notes}
    </section>
  );
}

function reasonNotes({ question }: LoadedQuestion, layout: Layout, draft: Draft): ReactNode {
  switch (question.type) {
    case "single":
    case "priority":
    case "sata": {
      if (layout.kind !== "options" || draft.type !== question.type) return null;
      const picked = draft.type === "sata" ? draft.picks : [draft.choice];
      return (
        <ul className="segment-notes">
          {layout.order.map((original, position) => {
            const option = question.options[original];
            if (!option) return null;
            const selected = picked.includes(original);
            const correct = option.ok === true;
            if (!option.why && !selected && !correct) return null;
            return (
              <Note key={original} outcome={revealState(selected, correct)} name={choiceLetter(position)} spokenName={option.t} why={option.why} whyId={reasonId(original)}>
                <ChoiceMark selected={selected} correct={correct} />
              </Note>
            );
          })}
        </ul>
      );
    }
    case "highlight":
      return draft.type === "highlight" ? <HighlightNotes segments={question.segments} picks={draft.picks} /> : null;
    case "order":
      if (draft.type !== "order") return null;
      return (
        <ul className="segment-notes">
          {draft.positions.map((original, index) => {
            const item = question.items[original];
            if (!item) return null;
            return (
              <Note key={original} outcome={original === index ? "correct" : "wrong"} name={item.t} why={item.why}>
                <span className="choice-tag">{orderResult(original, index)}</span>
              </Note>
            );
          })}
        </ul>
      );
    case "match":
      if (draft.type !== "match") return null;
      return (
        <ul className="segment-notes">
          {question.pairs.map((pair, row) => {
            const right = draft.choices[row] === pair.r;
            return (
              <Note key={row} outcome={right ? "correct" : "wrong"} name={pair.l} why={pair.why}>
                {right ? <span className="choice-tag">Correct</span> : <CorrectAnswer text={pair.r} label="Correct match" />}
              </Note>
            );
          })}
        </ul>
      );
    case "matrix":
    case "matrixmulti": {
      if (draft.type !== question.type) return null;
      const picked: readonly (readonly (string | null)[])[] = draft.type === "matrixmulti" ? draft.choices : draft.choices.map((choice) => [choice]);
      return (
        <ul className="segment-notes">
          {question.rows.map((row, index) => {
            const answers = Array.isArray(row.ans) ? row.ans : [row.ans];
            const marks = picked[index] ?? [];
            const right = marks.length === answers.length && answers.every((answer) => marks.includes(answer));
            return (
              <Note key={index} outcome={right ? "correct" : "wrong"} name={row.t} why={row.why}>
                {right ? <span className="choice-tag">Correct</span> : <CorrectAnswer text={answers.join(", ")} label="Correct" />}
              </Note>
            );
          })}
        </ul>
      );
    }
    case "cloze":
      return draft.type === "cloze" ? <ClozeNotes blanks={question.cloze.blanks} selected={draft.choices} withAnswers /> : null;
    case "hotspot":
      return draft.type === "hotspot" ? <HotspotNotes question={question} marks={draft.marks} /> : null;
  }
}

function Note({
  outcome,
  name,
  spokenName,
  why,
  whyId,
  children,
}: {
  outcome: Outcome;
  name: string;
  /** Said in place of the name, where the name is a letter a screen reader has not heard. */
  spokenName?: string;
  why?: string | undefined;
  whyId?: string;
  children: ReactNode;
}) {
  return (
    <li className={`segment-note segment-note-${outcome}`}>
      <span className="choice-text" aria-hidden={spokenName ? true : undefined}>
        {name}
      </span>
      {spokenName ? <span className="sr-only">{spokenName}</span> : null}
      {children}
      {why ? (
        <span className="choice-reason" id={whyId}>
          {why}
        </span>
      ) : null}
    </li>
  );
}

export function HighlightNotes({ segments, picks }: { segments: readonly HighlightSegment[]; picks: readonly number[] }) {
  return (
    <ul className="segment-notes">
      {segments.map((segment, index) => {
        const selected = picks.includes(index);
        const correct = segment.ok === true;
        return (
          <Note key={index} outcome={revealState(selected, correct)} name={segment.t} why={segment.why}>
            <ChoiceMark selected={selected} correct={correct} />
          </Note>
        );
      })}
    </ul>
  );
}

/** The reason for each blank; withAnswers adds the blanks that have none, and the right words of a wrong one. */
export function ClozeNotes({
  blanks,
  selected,
  withAnswers = false,
}: {
  blanks: readonly { opts: readonly string[]; ans: number; why?: string }[];
  selected: readonly (number | null)[];
  withAnswers?: boolean;
}) {
  return (
    <ul className="segment-notes">
      {blanks.map((blank, index) => {
        if (!blank.why && !withAnswers) return null;
        const right = selected[index] === blank.ans;
        return (
          <li key={index} className={`segment-note segment-note-${right ? "correct" : "wrong"}`}>
            <span className="choice-tag">{`Blank ${String(index + 1)} · ${right ? "Correct" : "Not correct"}`}</span>
            {withAnswers && !right ? <CorrectAnswer text={blank.opts[blank.ans] ?? ""} label="Correct" /> : null}
            {blank.why ? <span className="choice-reason">{blank.why}</span> : null}
          </li>
        );
      })}
    </ul>
  );
}

export function CorrectAnswer({ label, text }: { label: string; text: string }) {
  return (
    <span className="correct-answer">
      <span className="correct-answer-label">{label}:</span> {text}
    </span>
  );
}

export function ChoiceMark({ selected, correct, spokenOnly = false }: { selected: boolean; correct: boolean; spokenOnly?: boolean }) {
  const text = markText(selected, correct);
  if (text === "Not selected") return null;
  return <span className={spokenOnly ? "sr-only" : "choice-tag"}>{text}</span>;
}
