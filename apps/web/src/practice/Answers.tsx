import { useRef, type CSSProperties } from "react";
import { Icon } from "../components/Icon";
import { useAtLeastWide } from "../shell/useAtLeastWide";
import { Markable } from "./highlight/Markable";
import { HotspotAnswer } from "./HotspotAnswer";
import { ChoiceMark, ClozeNotes, CorrectAnswer, HighlightNotes } from "./Reasons";
import { markText, orderResult, reasonId, revealState } from "./reveal";
import {
  choiceLetter,
  clozeParts,
  FORMAT_LABELS,
  moveOrder,
  toggleMatrixColumn,
  togglePick,
  type Draft,
  type HighlightSegment,
  type Layout,
  type LoadedQuestion,
  type QuestionOption,
} from "./model";

/**
 * The answer in the question's format. With onStrike, each choice of a choice-list question gets a
 * control to strike it out; struck choices are drawn crossed out and cannot be picked. With
 * wordsBeside, AnswerReasons shows what a check has to say, so nothing here takes more room once
 * checked and every answer stays where it was picked.
 */
export function AnswerArea({
  loaded,
  layout,
  draft,
  struck = [],
  revealed,
  wordsBeside = false,
  onDraft,
  onStrike,
}: {
  loaded: LoadedQuestion;
  layout: Layout;
  draft: Draft;
  struck?: readonly number[];
  revealed: boolean;
  wordsBeside?: boolean;
  onDraft: (draft: Draft) => void;
  onStrike?: ((index: number) => void) | undefined;
}) {
  const question = loaded.question;
  switch (question.type) {
    case "single":
    case "priority":
    case "sata":
      if (layout.kind !== "options") return null;
      if (draft.type !== question.type) return null;
      return (
        <OptionList
          label={FORMAT_LABELS[question.type]}
          multi={question.type === "sata"}
          options={question.options}
          order={layout.order}
          picked={draft.type === "sata" ? draft.picks : draft.choice === null ? [] : [draft.choice]}
          struck={revealed ? [] : struck}
          revealed={revealed}
          wordsBeside={wordsBeside}
          onStrike={revealed ? undefined : onStrike}
          onPick={(index) => {
            if (struck.includes(index)) return;
            if (question.type === "sata" && draft.type === "sata") {
              onDraft({ type: "sata", picks: togglePick(draft.picks, index) });
              return;
            }
            if (question.type === "single") onDraft({ type: "single", choice: index });
            if (question.type === "priority") onDraft({ type: "priority", choice: index });
          }}
        />
      );
    case "highlight":
      if (draft.type !== "highlight") return null;
      return (
        <HighlightList
          segments={question.segments}
          picks={draft.picks}
          revealed={revealed}
          wordsBeside={wordsBeside}
          onToggle={(index) => {
            onDraft({ type: "highlight", picks: togglePick(draft.picks, index) });
          }}
        />
      );
    case "order":
      if (draft.type !== "order") return null;
      return (
        <OrderList
          items={question.items}
          positions={draft.positions}
          revealed={revealed}
          wordsBeside={wordsBeside}
          onMove={(index, direction) => {
            onDraft({ type: "order", positions: moveOrder(draft.positions, index, direction) });
          }}
        />
      );
    case "match":
      if (layout.kind !== "match" || draft.type !== "match") return null;
      return (
        <MatchList
          pairs={question.pairs}
          choices={layout.choices}
          selected={draft.choices}
          revealed={revealed}
          wordsBeside={wordsBeside}
          onSelect={(row, value) => {
            onDraft({
              type: "match",
              choices: draft.choices.map((choice, index) => (index === row ? value : choice)),
            });
          }}
        />
      );
    case "matrix":
      if (draft.type !== "matrix") return null;
      return (
        <MatrixTable
          id={loaded.id}
          columns={question.columns}
          rows={question.rows.map((row) => ({ t: row.t, right: [row.ans], why: row.why }))}
          picked={draft.choices.map((choice) => (choice === null ? [] : [choice]))}
          multi={false}
          revealed={revealed}
          wordsBeside={wordsBeside}
          onPick={(row, value) => {
            onDraft({
              type: "matrix",
              choices: draft.choices.map((choice, index) => (index === row ? value : choice)),
            });
          }}
        />
      );
    case "matrixmulti":
      if (draft.type !== "matrixmulti") return null;
      return (
        <MatrixTable
          id={loaded.id}
          columns={question.columns}
          rows={question.rows.map((row) => ({ t: row.t, right: row.ans, why: row.why }))}
          picked={draft.choices}
          multi
          revealed={revealed}
          wordsBeside={wordsBeside}
          onPick={(row, column) => {
            onDraft({
              type: "matrixmulti",
              choices: draft.choices.map((picked, index) => (index === row ? toggleMatrixColumn(question.columns, picked, column) : picked)),
            });
          }}
        />
      );
    case "cloze":
      if (layout.kind !== "cloze" || draft.type !== "cloze") return null;
      return (
        <ClozePassage
          text={question.cloze.text}
          blanks={question.cloze.blanks}
          orders={layout.blanks}
          selected={draft.choices}
          revealed={revealed}
          wordsBeside={wordsBeside}
          onSelect={(blank, value) => {
            onDraft({
              type: "cloze",
              choices: draft.choices.map((choice, index) => (index === blank ? value : choice)),
            });
          }}
        />
      );
    case "hotspot":
      if (draft.type !== "hotspot") return null;
      return (
        <HotspotAnswer
          question={question}
          marks={draft.marks}
          revealed={revealed}
          wordsBeside={wordsBeside}
          onMarks={(marks) => {
            onDraft({ type: "hotspot", marks });
          }}
        />
      );
  }
}

function OptionList({
  label,
  multi,
  options,
  order,
  picked,
  struck,
  revealed,
  wordsBeside,
  onPick,
  onStrike,
}: {
  label: string;
  multi: boolean;
  options: readonly QuestionOption[];
  order: readonly number[];
  picked: readonly number[];
  struck: readonly number[];
  revealed: boolean;
  wordsBeside: boolean;
  onPick: (index: number) => void;
  onStrike: ((index: number) => void) | undefined;
}) {
  return (
    <div role={multi ? "group" : "radiogroup"} aria-label={label} className={multi ? "choice-list choice-list-multi" : "choice-list"}>
      {order.map((original, position) => {
        const option = options[original];
        if (!option) return null;
        const selected = picked.includes(original);
        const correct = option.ok === true;
        const out = struck.includes(original);
        const letter = choiceLetter(position);
        const strikeLabel = `${out ? "Restore" : "Strike out"} ${letter}`;
        return (
          <div key={original} className={out ? "choice-row choice-row-struck" : "choice-row"}>
            <button
              type="button"
              role={multi ? "checkbox" : "radio"}
              aria-checked={selected}
              aria-disabled={out || undefined}
              aria-describedby={revealed && wordsBeside && option.why ? reasonId(original) : undefined}
              className={[choiceClass(revealed, selected, correct), onStrike ? "choice-strikeable" : ""].filter(Boolean).join(" ")}
              onClick={() => {
                if (!revealed && !out) onPick(original);
              }}
              onContextMenu={
                onStrike
                  ? (event) => {
                      event.preventDefault();
                      onStrike(original);
                    }
                  : undefined
              }
            >
              <ChoiceLetter letter={letter} badge={revealed && selected ? (correct ? "check" : "x") : null} keepLetter={wordsBeside} />
              <span className="choice-body">
                <span className="choice-text">
                  <Markable piece={`option:${String(original)}`} text={option.t} />
                </span>
                {revealed ? <ChoiceMark selected={selected} correct={correct} spokenOnly={wordsBeside} /> : null}
                {revealed && !wordsBeside && option.why ? <span className="choice-reason">{option.why}</span> : null}
              </span>
            </button>
            {onStrike ? (
              <button
                type="button"
                className="choice-strike"
                aria-label={strikeLabel}
                title={strikeLabel}
                onClick={() => {
                  onStrike(original);
                }}
              >
                <Icon name={out ? "rotate-ccw" : "x"} size={16} />
              </button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function HighlightList({
  segments,
  picks,
  revealed,
  wordsBeside,
  onToggle,
}: {
  segments: readonly HighlightSegment[];
  picks: readonly number[];
  revealed: boolean;
  wordsBeside: boolean;
  onToggle: (index: number) => void;
}) {
  return (
    <div className="passage">
      {segments.map((segment, index) => {
        const selected = picks.includes(index);
        const correct = segment.ok === true;
        const state = revealed ? segmentClass(selected, correct) : selected ? "passage-segment-selected" : "";
        return (
          <button
            key={index}
            type="button"
            className={["passage-segment", state].filter(Boolean).join(" ")}
            aria-pressed={selected}
            onClick={() => {
              if (!revealed) onToggle(index);
            }}
          >
            {segment.t}
            {revealed && markText(selected, correct) !== "Not selected" ? (
              <span className="sr-only">{markText(selected, correct)}</span>
            ) : null}
          </button>
        );
      })}
      {revealed && !wordsBeside ? <HighlightNotes segments={segments} picks={picks} /> : null}
    </div>
  );
}

function OrderList({
  items,
  positions,
  revealed,
  wordsBeside,
  onMove,
}: {
  items: readonly { t: string; why?: string }[];
  positions: readonly number[];
  revealed: boolean;
  wordsBeside: boolean;
  onMove: (index: number, direction: -1 | 1) => void;
}) {
  return (
    <ol className={wordsBeside ? "order-list order-list-steady" : "order-list"}>
      {positions.map((original, index) => {
        const item = items[original];
        if (!item) return null;
        const state = revealed ? (original === index ? "order-correct" : "order-wrong") : "";
        return (
          <li key={original} className={["order-row", state].filter(Boolean).join(" ")}>
            <span className="order-pos">{index + 1}</span>
            <span className="order-copy">
              <span className="order-text">
                <Markable piece={`order:${String(original)}`} text={item.t} />
              </span>
              {revealed ? <span className={wordsBeside ? "sr-only" : "choice-tag"}>{orderResult(original, index)}</span> : null}
              {revealed && !wordsBeside && item.why ? <span className="choice-reason">{item.why}</span> : null}
            </span>
            {revealed ? null : (
              <>
                <button
                  type="button"
                  className="order-move"
                  aria-label="Move up"
                  disabled={index === 0}
                  onClick={() => {
                    onMove(index, -1);
                  }}
                >
                  <Icon name="chevron-up" />
                </button>
                <button
                  type="button"
                  className="order-move"
                  aria-label="Move down"
                  disabled={index === positions.length - 1}
                  onClick={() => {
                    onMove(index, 1);
                  }}
                >
                  <Icon name="chevron-down" />
                </button>
              </>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function MatchList({
  pairs,
  choices,
  selected,
  revealed,
  wordsBeside,
  onSelect,
}: {
  pairs: readonly { l: string; r: string; why?: string }[];
  choices: readonly string[];
  selected: readonly (string | null)[];
  revealed: boolean;
  wordsBeside: boolean;
  onSelect: (row: number, value: string | null) => void;
}) {
  return (
    <div className="choice-list">
      {pairs.map((pair, row) => {
        const value = selected[row] ?? null;
        const state = revealed ? (value === pair.r ? "correct" : "wrong") : null;
        return (
          <div key={row} className="answer-card">
            <span className="answer-card-label">
              <Markable piece={`match:${String(row)}`} text={pair.l} />
            </span>
            <Picker
              label={`Match for ${pair.l}`}
              placeholder="Choose a match"
              options={choices.map((choice) => ({ value: choice, text: choice }))}
              value={value}
              state={state}
              onChange={(next) => {
                onSelect(row, next);
              }}
            />
            {state === "wrong" && !wordsBeside ? <CorrectAnswer text={pair.r} label="Correct match" /> : null}
            {revealed && !wordsBeside && pair.why ? <span className="choice-reason">{pair.why}</span> : null}
          </div>
        );
      })}
    </div>
  );
}

/** Column names this short leave room for the row's own words, two to a phone's width. */
const SHORT_COLUMN = 14;

/** The least a table keeps for a row's words, and for a column's name over its marks. */
const ROW_WORDS = 140;
const COLUMN_WORDS = 72;

/**
 * A matrix as one table: the rows' findings, the column names across the top and a mark in each cell.
 * A phone keeps the table for two short columns; more, or longer names, go under each row by name,
 * as they do on a wide screen where the question's column cannot hold them all.
 */
function MatrixTable({
  id,
  columns,
  rows,
  picked,
  multi,
  revealed,
  wordsBeside,
  onPick,
}: {
  /** The question's, so a list of questions on one page names each row once. */
  id: string;
  columns: readonly string[];
  rows: readonly { t: string; right: readonly string[]; why?: string | undefined }[];
  picked: readonly (readonly string[])[];
  multi: boolean;
  revealed: boolean;
  wordsBeside: boolean;
  onPick: (row: number, column: string) => void;
}) {
  const narrow = columns.length <= 2 && columns.every((column) => column.length <= SHORT_COLUMN);
  const table = useRef<HTMLDivElement>(null);
  const fits = useAtLeastWide(table, ROW_WORDS + columns.length * COLUMN_WORDS);
  return (
    <div
      ref={table}
      className={["matrix", narrow ? "matrix-narrow" : "", fits ? "matrix-fits" : ""].filter(Boolean).join(" ")}
      style={{ "--matrix-columns": String(columns.length) } as CSSProperties}
    >
      <div className="matrix-head" aria-hidden="true">
        <span />
        {columns.map((column) => (
          <span key={column} className="matrix-column">
            {column}
          </span>
        ))}
      </div>
      {rows.map((row, rowIndex) => {
        const rowId = `matrix-${id}-${String(rowIndex)}`;
        return (
          <div key={rowIndex} className="matrix-row">
            <div className="matrix-copy">
              <span className="matrix-label" id={rowId}>
                <Markable piece={`matrix:${String(rowIndex)}`} text={row.t} />
              </span>
              {revealed && !wordsBeside && row.why ? <span className="choice-reason">{row.why}</span> : null}
            </div>
            <div className="matrix-choices" role={multi ? "group" : "radiogroup"} aria-labelledby={rowId}>
              {columns.map((column) => {
                const on = picked[rowIndex]?.includes(column) ?? false;
                const correct = row.right.includes(column);
                const state = revealed ? revealState(on, correct) : on ? "selected" : "idle";
                return (
                  <button
                    key={column}
                    type="button"
                    role={multi ? "checkbox" : "radio"}
                    aria-checked={on}
                    aria-disabled={revealed}
                    className={`matrix-choice matrix-choice-${state}`}
                    onClick={() => {
                      if (!revealed) onPick(rowIndex, column);
                    }}
                  >
                    <span className={multi ? "matrix-mark matrix-mark-box" : "matrix-mark"} aria-hidden="true">
                      {state === "wrong" ? (
                        <Icon name="x" size={14} strokeWidth={2.8} />
                      ) : state === "correct" || state === "missed" || (multi && state === "selected") ? (
                        <Icon name="check" size={14} strokeWidth={2.8} />
                      ) : null}
                    </span>
                    <span className="matrix-choice-label">{column}</span>
                    {revealed && state !== "dim" ? <span className="sr-only">{markText(on, correct)}</span> : null}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ClozePassage({
  text,
  blanks,
  orders,
  selected,
  revealed,
  wordsBeside,
  onSelect,
}: {
  text: string;
  blanks: readonly { opts: readonly string[]; ans: number; why?: string }[];
  orders: readonly (readonly number[])[];
  selected: readonly (number | null)[];
  revealed: boolean;
  wordsBeside: boolean;
  onSelect: (blank: number, value: number | null) => void;
}) {
  return (
    <div className="passage cloze">
      <p className="cloze-line">
        {clozeParts(text).map((part, index) => {
          if (typeof part === "string")
            return (
              <span key={index}>
                <Markable piece={`cloze:${String(index)}`} text={part} />
              </span>
            );
          const blank = blanks[part];
          const order = orders[part];
          if (!blank || !order) return null;
          const value = selected[part] ?? null;
          const state = revealed ? (value === blank.ans ? "correct" : "wrong") : null;
          return (
            <span key={index} className="cloze-blank">
              <Picker
                inline
                label={`Blank ${String(part + 1)}`}
                placeholder="Select"
                options={order.flatMap((original) => {
                  const opt = blank.opts[original];
                  return opt === undefined ? [] : [{ value: String(original), text: opt }];
                })}
                value={value === null ? null : String(value)}
                state={state}
                onChange={(next) => {
                  onSelect(part, next === null ? null : Number(next));
                }}
              />
              {state === "wrong" && !wordsBeside ? <CorrectAnswer text={blank.opts[blank.ans] ?? ""} label="Correct" /> : null}
            </span>
          );
        })}
      </p>
      {revealed && !wordsBeside && blanks.some((blank) => blank.why) ? <ClozeNotes blanks={blanks} selected={selected} /> : null}
    </div>
  );
}

/** A native select, so iPhone shows its own wheel. State colors the border and swaps the chevron for a mark. */
function Picker({
  label,
  placeholder,
  options,
  value,
  state,
  inline = false,
  onChange,
}: {
  label: string;
  placeholder: string;
  options: readonly { value: string; text: string }[];
  value: string | null;
  state: "correct" | "wrong" | null;
  inline?: boolean;
  onChange: (value: string | null) => void;
}) {
  const tone = state ?? (value === null ? "empty" : "filled");
  return (
    <span className={inline ? `picker picker-inline picker-${tone}` : `picker picker-${tone}`}>
      <select
        className="picker-select"
        aria-label={label}
        value={value ?? ""}
        disabled={state !== null}
        onChange={(event) => {
          onChange(event.target.value === "" ? null : event.target.value);
        }}
      >
        <option value="" disabled>
          {placeholder}
        </option>
        {options.map((option, index) => (
          <option key={`${option.value}-${String(index)}`} value={option.value}>
            {option.text}
          </option>
        ))}
      </select>
      <span className="picker-icon" aria-hidden="true">
        <Icon name={state === "correct" ? "circle-check" : state === "wrong" ? "circle-x" : "chevron-down"} />
      </span>
      {state ? <span className="sr-only">{state === "correct" ? "Correct" : "Not correct"}</span> : null}
    </span>
  );
}

/**
 * A choice's letter, or once it is checked, a filled check or cross on the one she picked. Where the
 * reasons beside it go by letter, the letter stays and the mark goes where the strike control was.
 */
function ChoiceLetter({ letter, badge, keepLetter }: { letter: string; badge: "check" | "x" | null; keepLetter: boolean }) {
  if (badge && keepLetter) {
    return (
      <>
        <span className="choice-letter choice-badge choice-badge-letter" aria-hidden="true">
          {letter}
        </span>
        <span className="choice-outcome" aria-hidden="true">
          <Icon name={badge} size={20} strokeWidth={2.8} />
        </span>
      </>
    );
  }
  if (badge) {
    return (
      <span className="choice-letter choice-badge" aria-hidden="true">
        <Icon name={badge} size={14} strokeWidth={3} />
      </span>
    );
  }
  return (
    <span className="choice-letter" aria-hidden="true">
      {letter}
    </span>
  );
}

function choiceClass(revealed: boolean, selected: boolean, correct: boolean): string {
  if (!revealed) return selected ? "choice choice-selected" : "choice";
  if (selected && correct) return "choice choice-correct";
  if (selected) return "choice choice-wrong";
  if (correct) return "choice choice-missed";
  return "choice choice-dim";
}

function segmentClass(selected: boolean, correct: boolean): string {
  return `passage-segment-${revealState(selected, correct)}`;
}
