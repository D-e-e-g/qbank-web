import type { ExamSummary } from "../api";
import { Button } from "../components/Button";
import { Icon } from "../components/Icon";
import { ResultBar } from "../progress/Bars";
import { navigate } from "../router";
import { when } from "../when";
import { foldersText } from "./names";

/**
 * A finished exam: what it covered, its date and minutes, and its score. It opens the exam's
 * result; while its list is in Edit (`onDelete`), it has Delete instead.
 */
export function PastExamRow({
  courseId,
  exam,
  page,
  onDelete = null,
}: {
  courseId: string;
  exam: ExamSummary;
  /** The course's page the exam was over, by name; without one, its folders name it. */
  page: string | null;
  onDelete?: (() => void) | null;
}) {
  const name = page ?? foldersText(exam.weeks);
  const right = exam.fullyRight ?? 0;
  const copy = (
    <>
      <span className="review-copy">
        <span className="review-topic">{name}</span>
        <span className="review-meta">
          {when(exam.finishedAt ?? exam.startedAt)} · {exam.minutesUsed ?? 0} min
          {exam.pool === "wrong" ? " · Wrong questions only" : ""}
          {exam.endReason === "timeout" ? " · Time ran out" : exam.endReason === "left" ? " · Ended early" : ""}
        </span>
      </span>
      <span className="exam-score">
        {right} of {exam.questionCount}
        <span aria-hidden="true">
          <ResultBar right={right} answered={right} total={exam.questionCount} />
        </span>
      </span>
    </>
  );
  if (onDelete !== null) {
    return (
      <div className="review-row">
        {copy}
        <Button variant="destructive" className="row-delete" aria-label={`Delete the exam over ${name}, ${when(exam.finishedAt ?? exam.startedAt)}`} onClick={onDelete}>
          Delete
        </Button>
      </div>
    );
  }
  return (
    <button
      type="button"
      className="review-row"
      onClick={() => {
        navigate(`/course/${courseId}/exam/${exam.id}`);
      }}
    >
      {copy}
      <span className="review-chevron">
        <Icon name="chevron-right" size={16} strokeWidth={2} />
      </span>
    </button>
  );
}
