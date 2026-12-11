import type { ExamLength, ExamPreview, ExamRules } from "../api";
import { SegmentedControl } from "../components/SegmentedControl";
import { lengthKey, lengthNote, lengthOf, lengthOptions } from "./length";
import { minutesText } from "./names";

/**
 * The top of Exam setup's summary: the length she picks (in the order of ExamRules.lengths), then
 * the server's plan at that length, "60 questions in 90 minutes", and how it splits over the ticked
 * folders (`split`, or what to tick when none is). A line under the split says when the exam is
 * shorter than the length picked, or what All draws.
 */
export function ExamPlan({
  rules,
  length,
  planLength,
  onLength,
  preview,
  split,
}: {
  rules: ExamRules;
  length: ExamLength;
  /** The length `preview` was worked out at: the one picked, once its plan has arrived. */
  planLength: ExamLength;
  onLength: (length: ExamLength) => void;
  preview: ExamPreview | null;
  split: string;
}) {
  const note = preview === null ? "" : lengthNote(preview, rules, planLength);
  return (
    <>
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
      {preview ? (
        <p className="exam-summary-head">
          <span className="exam-summary-count">
            {preview.questionCount} {preview.questionCount === 1 ? "question" : "questions"}
          </span>
          <span className="exam-summary-time">in {minutesText(preview.timeLimitSeconds)}</span>
        </p>
      ) : null}
      <p className="exam-summary-split">
        {split}
        {note === "" ? "" : ` · ${note}`}
      </p>
    </>
  );
}
