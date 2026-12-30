import { useCallback, useState } from "react";
import type { CourseDetail } from "../api";
import { refreshCatalog } from "../catalog";
import { DeleteSheet } from "../components/DeleteSheet";
import { ExamPageEditor } from "../components/ExamPageEditor";
import { NewFolderSheet } from "../components/FolderSheets";
import { Icon } from "../components/Icon";
import { MoreMenu, type MenuItem } from "../components/Menu";
import { useFrozen } from "../frozen";
import { importPath, navigate } from "../router";
import { ShellLink } from "../shell/ShellLink";
import { groupExamPath, type CourseGroup } from "./groups";
import { OrderFoldersSheet } from "./OrderFoldersSheet";
import { badgeLabel, pageBadge } from "./pages";
import { fold, useFolded } from "./place";
import { reloadCourse } from "./store";

/**
 * A page of the course as a heading over its folders: how much of it is answered, its Start exam,
 * and a "…" with everything else done to a page. The name folds the group, and the count stays. The
 * folders on no page have the same heading, with only their order in the "…".
 */
export function GroupHeading({
  course,
  group,
  level,
  onFold,
}: {
  course: CourseDetail;
  group: CourseGroup;
  level: 2 | 3;
  onFold?: (folded: boolean) => void;
}) {
  const folded = useFolded(group.key);
  const Heading = level === 2 ? "h2" : "h3";
  const examPath = groupExamPath(course.id, group);
  const { answeredCount, questionCount } = group.progress;
  return (
    <div className="group-heading" data-group={group.key}>
      <Heading className="group-heading-title">
        <button
          type="button"
          className="group-fold"
          aria-expanded={!folded}
          onClick={() => {
            fold(group.key, !folded);
            onFold?.(!folded);
          }}
        >
          <Icon name="chevron-right" size={14} strokeWidth={2} />
          <span className="group-fold-copy">
            <span className="group-name">{group.title}</span>
            {questionCount === 0 ? null : (
              <span className="group-count">
                {" · "}
                {answeredCount} of {questionCount}
                <span className={level === 3 ? "sr-only" : undefined}> answered</span>
              </span>
            )}
          </span>
        </button>
      </Heading>
      <GroupBadge group={group} />
      {examPath === null ? null : (
        <ShellLink to={examPath} className="group-link" current={false} label={`Start an exam over ${group.title}`}>
          <Icon name="timer" size={14} strokeWidth={2} />
          Start exam
        </ShellLink>
      )}
      <GroupMenu course={course} group={group} />
    </div>
  );
}

/** What the page is for, unless its name already says it ("Exam 2" with the Exam badge). */
function GroupBadge({ group }: { group: CourseGroup }) {
  const badge = group.page === null ? null : pageBadge(group.page);
  if (badge === null || group.title.toLowerCase().includes(badgeLabel(badge).toLowerCase())) return null;
  return <span className="group-badge">{badgeLabel(badge)}</span>;
}

type GroupSheet = "edit" | "order" | "folder" | "delete";

function GroupMenu({ course, group }: { course: CourseDetail; group: CourseGroup }) {
  const { guard } = useFrozen();
  const [sheet, setSheet] = useState<GroupSheet | null>(null);
  const close = useCallback(() => {
    setSheet(null);
  }, []);
  const { page, folders } = group;
  const saved = () => {
    setSheet(null);
    void reloadCourse(course.id);
  };
  const show = (next: GroupSheet) =>
    guard(() => {
      setSheet(next);
    });

  const order: MenuItem[] = folders.length < 2 ? [] : [{ key: "order", label: "Order folders", icon: "list-ordered", onSelect: show("order") }];
  const items: MenuItem[] =
    page === null
      ? order
      : [
          { key: "edit", label: "Edit page", icon: "pencil", onSelect: show("edit") },
          ...order,
          {
            key: "import",
            label: "Import a question file here",
            icon: "file-input",
            separated: true,
            onSelect: () => {
              navigate(importPath(course.id, { examPageId: page.id }));
            },
          },
          { key: "folder", label: "New folder on this page", icon: "folder", onSelect: show("folder") },
          { key: "existing", label: "Add existing folders", icon: "plus", onSelect: show("edit") },
          { key: "delete", label: "Delete page", icon: "trash-2", destructive: true, separated: true, onSelect: show("delete") },
        ];
  if (items.length === 0) return null;
  return (
    <>
      <MoreMenu name={group.title} items={items} />
      {sheet === "edit" && page ? <ExamPageEditor course={course} page={page} onSaved={saved} onClose={close} /> : null}
      {sheet === "order" ? <OrderFoldersSheet course={course} examPageId={page?.id ?? null} title={page === null ? "folders" : `folders on ${page.name}`} folders={folders} onClose={close} /> : null}
      {sheet === "folder" ? (
        <NewFolderSheet
          course={course}
          page={page}
          onMade={() => {
            saved();
            void refreshCatalog();
          }}
          onClose={close}
        />
      ) : null}
      {sheet === "delete" && page ? (
        <DeleteSheet courseId={course.id} items={[{ kind: "examPage", id: page.id }]} title={`Delete ${page.name}?`} onDeleted={close} onClose={close} />
      ) : null}
    </>
  );
}

/** A page with no folder says so and offers to put some on it. */
export function EmptyGroup({ course, group }: { course: CourseDetail; group: CourseGroup }) {
  const { guard } = useFrozen();
  const [editing, setEditing] = useState(false);
  const close = useCallback(() => {
    setEditing(false);
  }, []);
  return (
    <p className="group-empty">
      <span>No folders on this page yet.</span>
      <button
        type="button"
        className="group-link"
        onClick={guard(() => {
          setEditing(true);
        })}
      >
        Add folders
      </button>
      {editing && group.page ? (
        <ExamPageEditor
          course={course}
          page={group.page}
          onSaved={() => {
            setEditing(false);
            void reloadCourse(course.id);
          }}
          onClose={close}
        />
      ) : null}
    </p>
  );
}

/** A page's primer: the web page where the user wrote it up, opened in a new tab. */
export function PrimerLink({ url, className }: { url: string; className: string }) {
  return (
    <a href={url} className={className} target="_blank" rel="noopener noreferrer">
      <Icon name="link-2" size={18} />
      <span className="primer-copy">
        <span>Open the primer</span>
        <span className="primer-host">{linkHost(url)}</span>
      </span>
    </a>
  );
}

/** "notes.example.com", or the address itself when it does not parse. */
function linkHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}
