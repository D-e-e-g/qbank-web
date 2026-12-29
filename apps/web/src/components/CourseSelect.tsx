import type { ReactNode } from "react";
import type { CourseLink } from "../catalog";
import { courseLine } from "../course/pages";
import { SelectRow } from "./FormRows";

/**
 * The Course row of Import and Make questions. Her courses by code and name; once she has a study
 * topic, her courses and topics in two groups.
 */
export function CourseSelect({
  courses,
  topics,
  value,
  onChange,
  children,
}: {
  courses: readonly CourseLink[];
  topics: readonly CourseLink[];
  value: string;
  onChange: (value: string) => void;
  /** What the menu offers after them. */
  children?: ReactNode;
}) {
  return (
    <SelectRow label="Course" value={value} onChange={onChange}>
      {topics.length === 0 ? (
        <CourseOptions courses={courses} />
      ) : (
        <>
          {courses.length === 0 ? null : (
            <optgroup label="Courses">
              <CourseOptions courses={courses} />
            </optgroup>
          )}
          <optgroup label="Study topics">
            <CourseOptions courses={topics} />
          </optgroup>
        </>
      )}
      {children}
    </SelectRow>
  );
}

function CourseOptions({ courses }: { courses: readonly CourseLink[] }) {
  return courses.map((course) => (
    <option key={course.id} value={course.id}>
      {courseLine(course)}
    </option>
  ));
}
