import { useEffect, useState } from "react";
import { api, type CourseDetail, type ReviewList } from "../api";
import { Icon, type IconName } from "../components/Icon";
import { ResultRing } from "../progress/Bars";
import { ShellLink } from "../shell/ShellLink";
import { when } from "../when";
import { examMinutes } from "./amounts";
import { useCourseVersion } from "./deletion";
import { pickUpOf } from "./groups";
import { PickUpRow } from "./PickUpRow";
import { useCourseExams } from "./useCourse";

/** A course at a glance, beside its outline: how far through it is, what was left midway, and its exam, Review and terms. */
export function CourseOverview({ course }: { course: CourseDetail }) {
  const pickUp = pickUpOf(course);
  const last = useCourseExams(course.id)?.exams.find((exam) => exam.finishedAt !== null);
  const counts = useReviewCounts(course);
  const minutes = examMinutes(course);
  const root = `/course/${course.id}`;
  return (
    <div className="overview">
      <div className="overview-progress">
        <ResultRing right={course.fullyRightCount} answered={course.answeredCount} total={course.questionCount} size={104} stroke={7} percent />
        <dl className="overview-figures">
          <div>
            <dt>Answered</dt>
            <dd>
              {course.answeredCount}
              <small> of {course.questionCount}</small>
            </dd>
          </div>
          <div>
            <dt>
              <span className="right-dot" aria-hidden="true" />
              Fully right
            </dt>
            <dd>{course.fullyRightCount}</dd>
          </div>
        </dl>
      </div>
      {pickUp === null ? null : <PickUpRow course={course} pickUp={pickUp} />}
      <div className="overview-cards">
        <OverviewCard
          to={`${root}/exam`}
          icon="timer"
          name="Exam"
          title={minutes === null ? "Not ready" : `Up to ${minutes} minutes`}
          detail={last === undefined ? null : `Last: ${String(last.fullyRight ?? 0)} of ${String(last.questionCount)} · ${when(last.finishedAt ?? last.startedAt)}`}
        />
        <OverviewCard
          to={`${root}/review`}
          icon="inbox"
          name="Review"
          title={`${String(course.reviewCount)} to review`}
          detail={counts === null || counts.all === 0 ? null : reviewDetail(counts)}
        />
        <OverviewCard
          to={`${root}/terms`}
          icon="book-open"
          name="Terms"
          title={`${String(course.termCount)} ${course.termCount === 1 ? "term" : "terms"}`}
          detail="The glossary from this course’s questions"
        />
      </div>
    </div>
  );
}

function OverviewCard({ to, icon, name, title, detail }: { to: string; icon: IconName; name: string; title: string; detail: string | null }) {
  return (
    <ShellLink to={to} className="overview-card" current={false}>
      <span className="overview-card-name">
        <Icon name={icon} size={16} />
        {name}
      </span>
      <span className="overview-card-title">{title}</span>
      {detail === null ? null : <span className="overview-card-detail">{detail}</span>}
    </ShellLink>
  );
}

/** "9 missed · 5 partly right · 3 guessed", without the ones that are none. */
function reviewDetail(counts: ReviewList["counts"]): string {
  const parts: [number, string][] = [
    [counts.missed, "missed"],
    [counts.partial, "partly right"],
    [counts.guessed, "guessed"],
  ];
  return parts.flatMap(([count, word]) => (count === 0 ? [] : `${String(count)} ${word}`)).join(" · ");
}

function useReviewCounts(course: CourseDetail): ReviewList["counts"] | null {
  const version = useCourseVersion(course.id);
  const [loaded, setLoaded] = useState<{ courseId: string; counts: ReviewList["counts"] } | null>(null);
  useEffect(() => {
    let cancel = false;
    api<ReviewList>(`/api/courses/${course.id}/review?filter=all`).then(
      (list) => {
        if (!cancel) setLoaded({ courseId: course.id, counts: list.counts });
      },
      (caught: unknown) => {
        console.error(caught);
      },
    );
    return () => {
      cancel = true;
    };
  }, [course.id, course.reviewCount, version]);
  return loaded?.courseId === course.id ? loaded.counts : null;
}
