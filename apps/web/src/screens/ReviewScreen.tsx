import { useCallback, useEffect, useState } from "react";
import { ApiError, api, type ReviewList, type ReviewQuestion } from "../api";
import { refreshCatalog } from "../catalog";
import { Button } from "../components/Button";
import { ConfirmSheet } from "../components/ConfirmSheet";
import { EmptyState } from "../components/EmptyState";
import { Icon } from "../components/Icon";
import { MoreMenu } from "../components/Menu";
import { folderLabel } from "../course/folders";
import { useCourseVersion } from "../course/deletion";
import { courseName } from "../course/pages";
import { useCourse, useCourseNaming } from "../course/useCourse";
import { useFrozen } from "../frozen";
import { questionTitle } from "../practice/model";
import { GuessMark, Mark } from "../progress/Marks";
import { navigate } from "../router";
import { Screen } from "../shell/Screen";
import { BottomBar } from "../shell/slots";
import { useWide } from "../shell/useMediaQuery";
import { when } from "../when";
import { practiceLabel } from "./review-list";

type ReviewFilter = ReviewList["filter"];

const FILTERS: readonly { id: ReviewFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "missed", label: "Missed" },
  { id: "partial", label: "Partly right" },
  { id: "guessed", label: "Guessed" },
];

export function ReviewScreen({ courseId }: { courseId: string }) {
  const { guard } = useFrozen();
  const wide = useWide();
  // Her folders, so a folder name two exam pages share says which page.
  const { course: detail } = useCourse(courseId);
  const { title, words } = useCourseNaming(courseId, detail);
  // A delete or an Undo changes what Review holds.
  const version = useCourseVersion(courseId);
  const [filter, setFilter] = useState<ReviewFilter>("all");
  const [review, setReview] = useState<ReviewList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    document.title = detail ? `${courseName(detail)} Review · Qbank` : "Review · Qbank";
  }, [detail]);

  useEffect(() => {
    let cancel = false;
    void api<ReviewList>(`/api/courses/${courseId}/review?filter=${filter}`)
      .then((body) => {
        if (cancel) return;
        setError(null);
        setReview(body);
      })
      .catch((caught: unknown) => {
        if (!cancel) setError(caught instanceof ApiError ? caught.message : "Could not load Review.");
      });
    return () => {
      cancel = true;
    };
  }, [courseId, filter, tick, version]);

  const dismiss = useCallback(() => {
    setConfirming(false);
  }, []);

  const confirmClear = () => {
    setConfirming(false);
    void api(`/api/courses/${courseId}/review/clear`, { method: "POST", json: { confirmed: true } })
      .then(() => {
        setTick((value) => value + 1);
        return refreshCatalog();
      })
      .catch((caught: unknown) => {
        setError(caught instanceof ApiError ? caught.message : "Could not clear Review.");
      });
  };

  const visible = review?.questions ?? [];
  const selectedCount = review?.counts[filter] ?? 0;
  const allCount = review?.counts.all ?? 0;

  const practice =
    selectedCount > 0 ? (
      <Button
        onClick={() => {
          navigate(`/course/${courseId}/review/practice?filter=${filter}`);
        }}
      >
        <Icon name="shuffle" size={18} />
        {practiceLabel(selectedCount)}
      </Button>
    ) : null;

  return (
    <Screen
      title="Review"
      eyebrow={title ?? undefined}
      lead="What you missed or guessed"
      back={{ to: `/course/${courseId}`, label: title ?? words.Container }}
      primary={practice}
      action={
        allCount > 0 ? (
          <MoreMenu
            name="Review"
            items={[
              {
                key: "clear",
                label: "Clear the review list",
                icon: "trash-2",
                destructive: true,
                onSelect: guard(() => {
                  setConfirming(true);
                }),
              },
            ]}
          />
        ) : undefined
      }
    >
      {error ? <p className="form-error">{error}</p> : null}
      <div className="chip-row" role="group" aria-label="Review filters">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            className="chip"
            aria-pressed={filter === item.id}
            onClick={() => {
              setFilter(item.id);
            }}
          >
            {item.label}
            <span className="chip-count">{review ? review.counts[item.id] : 0}</span>
          </button>
        ))}
      </div>
      {review === null && error === null ? <p className="note">Loading Review.</p> : null}
      {review !== null && visible.length === 0 ? (
        <div className="empty-card">
          <EmptyState
            icon="inbox"
            message="Questions you miss or flag as a guess show up here. They leave when you answer them fully right without guessing."
          />
        </div>
      ) : null}
      {visible.length > 0 ? (
        <ul className="review-list">
          {visible.map((question) => (
            <li key={question.questionId}>
              <button
                type="button"
                className="review-row"
                onClick={() => {
                  navigate(`/course/${courseId}/review/practice?question=${question.questionId}`);
                }}
              >
                {question.status === "correct" ? <GuessMark /> : <Mark outcome={question.status === "partial" ? "partial" : "incorrect"} />}
                <span className="review-copy">
                  <span className="review-topic question-title">{questionTitle(question)}</span>
                  <span className="review-meta">
                    {detail ? folderLabel(detail, question.folderId, question.folderName) : question.folderName} · {question.format} · {when(question.answeredAt)}
                  </span>
                </span>
                {question.guessed && question.status !== "correct" ? <GuessMark /> : null}
                <span className={wide ? "review-status" : "sr-only"}>{statusWord(question)}</span>
                <span className="review-chevron">
                  <Icon name="chevron-right" size={16} strokeWidth={2} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {wide || practice === null ? null : <BottomBar>{practice}</BottomBar>}
      {confirming ? (
        <ConfirmSheet
          title={clearTitle(allCount, words.container)}
          message="Your answers and scores are kept. Only the list is emptied."
          confirmLabel="Clear"
          confirmVariant="destructive"
          onConfirm={confirmClear}
          onCancel={dismiss}
        />
      ) : null}
    </Screen>
  );
}

function clearTitle(count: number, container: string): string {
  const noun = count === 1 ? "question" : "questions";
  return `Clear all ${String(count)} ${noun} from this ${container}'s Review list?`;
}

/** The row's mark in words. A right answer is only here because it was a guess, so that is all it says. */
function statusWord(question: ReviewQuestion): string {
  if (question.status === "correct") return "Guessed";
  return `${question.status === "partial" ? "Partly right" : "Missed"}${question.guessed ? ", guessed" : ""}`;
}
