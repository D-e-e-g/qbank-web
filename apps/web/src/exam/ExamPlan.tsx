import type { ExamLength, ExamPreview, ExamRules } from "../api";
import { SegmentedControl } from "../components/SegmentedControl";
import { lengthKey, lengthNote, lengthOf, lengthOptions } from "./length";
import { minutesText } from "./names";

/** Past this many folders the bars say no more than each folder's own row does, so the rest are one line. */
const FOLDERS_SHOWN = 8;

/** The exam's length, in the order the server offers them (ExamRules.lengths). */
export function ExamLengthField({ rules, length, onLength }: { rules: ExamRules; length: ExamLength; onLength: (length: ExamLength) => void }) {
  return (
    <div className="field">
      <span className="field-label">Length</span>
      <SegmentedControl
        label="Exam length"
        value={lengthKey(length)}
        options={lengthOptions(rules)}
        onChange={(key) => {
          onLength(lengthOf(key));
        }}
      />
    </div>
  );
}

/** The server's plan in a line, "40 questions · 60 minutes", over the folders it draws from, or what to tick while there is none. */
export function ExamPlanLine({ preview, hint }: { preview: ExamPreview | null; hint: string }) {
  if (preview === null) return <p className="exam-plan-from">{hint}</p>;
  return (
    <div className="exam-plan-line">
      <p className="exam-plan-count">
        {preview.questionCount} {preview.questionCount === 1 ? "question" : "questions"} · {minutesText(preview.timeLimitSeconds)}
      </p>
      <p className="exam-plan-from">From {fromText(preview.folders.map((folder) => folder.name))}</p>
    </div>
  );
}

/**
 * How the plan splits over its folders, a bar each, and a line under them when the exam is shorter
 * than the length picked, or what All draws. `planLength` is the length `preview` was worked out at,
 * which lags the one picked until its plan arrives.
 */
export function ExamPlanFolders({ preview, rules, planLength }: { preview: ExamPreview; rules: ExamRules; planLength: ExamLength }) {
  const note = lengthNote(preview, rules, planLength);
  const most = Math.max(...preview.folders.map((folder) => folder.drawn), 1);
  const shown = preview.folders.length > FOLDERS_SHOWN ? preview.folders.slice(0, FOLDERS_SHOWN - 1) : preview.folders;
  const rest = preview.folders.slice(shown.length);
  return (
    <>
      <ul className="exam-draw" aria-label="Questions from each folder">
        {shown.map((folder) => (
          <li key={folder.id}>
            <span className="exam-draw-name">{folder.name}</span>
            <span className="exam-draw-bar" aria-hidden="true">
              <span style={{ width: `${String((folder.drawn / most) * 100)}%` }} />
            </span>
            <strong>{folder.drawn}</strong>
          </li>
        ))}
        {rest.length > 0 ? (
          <li>
            <span className="exam-draw-rest">{rest.length} more folders</span>
            <strong>{rest.reduce((sum, folder) => sum + folder.drawn, 0)}</strong>
          </li>
        ) : null}
      </ul>
      {note === "" ? null : <p className="exam-plan-from">{note}</p>}
    </>
  );
}

/** "Week 1, Week 2 and Week 3", and past three "Week 1, Week 2 and 3 more". */
function fromText(names: readonly string[]): string {
  if (names.length < 2) return names.join("");
  const lead = names.length <= 3 ? names.slice(0, -1) : names.slice(0, 2);
  const last = names.length <= 3 ? (names.at(-1) ?? "") : `${String(names.length - 2)} more`;
  return `${lead.join(", ")} and ${last}`;
}
