import type { CourseDetail } from "../api";
import { useMidwaySteps } from "../progress/set-steps";
import { statusLine } from "../screens/set-status";
import { ShellLink } from "../shell/ShellLink";
import type { PickUp } from "./groups";

/**
 * The set last left midway, with the question it opens at. That is its first one not answered, which
 * its answers tell; until they are read, the row says how many there are. On Home it leads the page (`hero`).
 */
export function PickUpRow({ course, pickUp, hero = false }: { course: CourseDetail; pickUp: PickUp; hero?: boolean }) {
  const { set, folder } = pickUp;
  const next = useMidwaySteps(set)?.indexOf("todo") ?? -1;
  return (
    <section className={hero ? "pick-up pick-up-hero" : "pick-up"} aria-labelledby="pick-up-label">
      <div className="pick-up-copy">
        <h2 id="pick-up-label" className="pick-up-label">
          Pick up where you left off
        </h2>
        <span className="pick-up-title">{set.title}</span>
        <span className="pick-up-place">
          {course.title} · {folder.name} · {next === -1 ? statusLine(set) : `question ${String(next + 1)} of ${String(set.questionCount)}`}
        </span>
      </div>
      <ShellLink to={`/course/${course.id}/practice/${set.id}?from=${hero ? "home" : "course"}`} className="btn btn-primary" current={false}>
        Continue
      </ShellLink>
    </section>
  );
}
