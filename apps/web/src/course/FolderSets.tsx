import { useEffect, useRef, useState, type ReactNode } from "react";
import type { CourseDetail, CourseFolder, SetSummary } from "../api";
import { refreshCatalog } from "../catalog";
import { Button } from "../components/Button";
import { DeleteSheet } from "../components/DeleteSheet";
import { FolderPageSheet, MoveSetsSheet, RenameFolderSheet } from "../components/FolderSheets";
import { Icon } from "../components/Icon";
import { MoreMenu, type MenuItem } from "../components/Menu";
import { useFrozen } from "../frozen";
import { useSetSteps } from "../progress/set-steps";
import { importPath, navigate } from "../router";
import { ShellLink } from "../shell/ShellLink";
import { BottomBar } from "../shell/slots";
import { examPageOf, folderEmptyMessage, folderPlace } from "./folders";
import { takeShown } from "./place";
import { SetCopy, SetRow } from "./SetRow";
import { reloadCourse } from "./store";

type Sheet = { kind: "rename" } | { kind: "page" } | { kind: "delete" } | { kind: "move" | "delete-sets"; sets: readonly SetSummary[] };

/**
 * A folder open: its sets, and its "…". The folder's own page and a folder opened in place on a
 * phone both show it, so `children` puts the two where each needs them. The "…" imports into the
 * folder, picks sets to move or delete, renames it, changes its page, or deletes it with its sets.
 */
export function FolderSets({
  course,
  folder,
  onDeleted,
  children,
}: {
  course: CourseDetail;
  folder: CourseFolder;
  /** The folder is gone: where its page goes then. */
  onDeleted: () => void;
  children: (parts: { menu: ReactNode; sets: ReactNode }) => ReactNode;
}) {
  const { guard } = useFrozen();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<string> | null>(null);
  const [moved, setMoved] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const stepsOf = useSetSteps(course.id, folder.sets);
  const { sets } = folder;
  const picked = sets.filter((set) => selected?.has(set.id) === true);
  const importHere = importPath(course.id, { folderId: folder.id });

  // Closing a set comes back to its row, wherever in the folder it is.
  useEffect(() => {
    const shown = takeShown(sets.map((set) => set.id));
    if (shown !== null) list.current?.querySelector(`[data-set="${shown}"]`)?.scrollIntoView({ block: "center" });
  }, [sets]);

  const close = () => {
    setSheet(null);
  };
  const reload = () => {
    void reloadCourse(course.id);
  };
  const saved = () => {
    setSheet(null);
    reload();
  };
  const show = (next: Sheet) =>
    guard(() => {
      setSheet(next);
    });

  const items: MenuItem[] = [
    {
      key: "import",
      label: "Import here",
      icon: "file-input",
      onSelect: () => {
        navigate(importHere);
      },
    },
    ...(sets.length === 0
      ? []
      : [
          {
            key: "select",
            label: "Select sets",
            icon: "square-check" as const,
            onSelect: guard(() => {
              setSelected(new Set());
              setMoved(null);
            }),
          },
        ]),
    { key: "rename", label: "Rename", icon: "pencil", separated: true, onSelect: show({ kind: "rename" }) },
    { key: "page", label: "Change page", detail: folderPlace(examPageOf(course, folder)), icon: "layers", onSelect: show({ kind: "page" }) },
    { key: "delete", label: "Delete folder", icon: "trash-2", destructive: true, separated: true, onSelect: show({ kind: "delete" }) },
  ];

  const body = (
    <>
      {actionError ? <p className="form-error folder-said">{actionError}</p> : null}
      {moved ? (
        <p className="folder-said" role="status">
          {moved}
        </p>
      ) : null}
      {sets.length === 0 ? (
        <div className="folder-empty">
          <p>{folderEmptyMessage(folder)}</p>
          <ShellLink to={importHere} className="btn btn-secondary btn-small" current={false}>
            Import here
          </ShellLink>
        </div>
      ) : (
        <ul ref={list} className="set-list" aria-label={`Sets in ${folder.name}`}>
          {sets.map((set) =>
            selected !== null ? (
              <li key={set.id} className="set-item">
                <label className="link-row link-row-pick">
                  <input
                    type="checkbox"
                    className="pick-input"
                    checked={selected.has(set.id)}
                    onChange={(event) => {
                      const next = new Set(selected);
                      if (event.target.checked) next.add(set.id);
                      else next.delete(set.id);
                      setSelected(next);
                    }}
                  />
                  <span className="pick-circle" aria-hidden="true">
                    <Icon name="check" size={14} strokeWidth={2.8} />
                  </span>
                  <SetCopy set={set} steps={stepsOf(set)} />
                </label>
              </li>
            ) : (
              <SetRow
                key={set.id}
                courseId={course.id}
                to={`/course/${course.id}/practice/${set.id}?folder=${folder.id}`}
                set={set}
                steps={stepsOf(set)}
                onMove={() => {
                  setSheet({ kind: "move", sets: [set] });
                }}
                onDelete={() => {
                  setSheet({ kind: "delete-sets", sets: [set] });
                }}
                onError={setActionError}
              />
            ),
          )}
        </ul>
      )}
      {folder.examBankCount > 0 ? (
        <p className="folder-bank">
          Exam twins: {folder.examBankCount} {folder.examBankCount === 1 ? "question" : "questions"}, exams only
        </p>
      ) : null}
      {selected !== null ? (
        <BottomBar label="Selected sets">
          <Button
            variant="secondary"
            aria-label="Cancel selecting sets"
            onClick={() => {
              setSelected(null);
            }}
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={picked.length === 0}
            aria-label={`Delete ${plural(picked.length)}`}
            onClick={() => {
              setSheet({ kind: "delete-sets", sets: picked });
            }}
          >
            Delete
          </Button>
          <Button
            disabled={picked.length === 0}
            onClick={() => {
              setSheet({ kind: "move", sets: picked });
            }}
          >
            {picked.length === 0 ? "Move" : `Move ${plural(picked.length)}`}
          </Button>
        </BottomBar>
      ) : null}
      {sheet?.kind === "rename" ? <RenameFolderSheet folder={folder} onSaved={saved} onClose={close} /> : null}
      {sheet?.kind === "page" ? <FolderPageSheet course={course} folder={folder} onSaved={saved} onChanged={reload} onClose={close} /> : null}
      {sheet?.kind === "move" ? (
        <MoveSetsSheet
          course={course}
          from={folder}
          setIds={sheet.sets.map((set) => set.id)}
          onMoved={(name) => {
            setMoved(`Moved ${named(sheet.sets, "“", "”")} to ${name}.`);
            setSelected(null);
            saved();
            void refreshCatalog();
          }}
          onChanged={reload}
          onClose={close}
        />
      ) : null}
      {sheet?.kind === "delete" ? (
        <DeleteSheet courseId={course.id} items={[{ kind: "folder", id: folder.id }]} title={`Delete ${folder.name}?`} onDeleted={onDeleted} onClose={close} />
      ) : null}
      {sheet?.kind === "delete-sets" ? (
        <DeleteSheet
          courseId={course.id}
          items={sheet.sets.map((set) => ({ kind: "set", id: set.id }))}
          title={`Delete ${named(sheet.sets)}?`}
          onDeleted={() => {
            setSheet(null);
            setSelected(null);
            setMoved(null);
          }}
          onClose={close}
        />
      ) : null}
    </>
  );

  return children({ menu: <MoreMenu name={folder.name} items={items} />, sets: body });
}

function plural(count: number): string {
  return `${String(count)} ${count === 1 ? "set" : "sets"}`;
}

/** One set by its title, several by how many. */
function named(sets: readonly SetSummary[], open = "", close = ""): string {
  const only = sets.length === 1 ? sets[0] : undefined;
  return only === undefined ? plural(sets.length) : `${open}${only.title}${close}`;
}
