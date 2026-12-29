import { useState } from "react";
import { ApiError, type CourseDetail, type CourseFolder } from "../api";
import { FolderRows } from "../components/FolderRows";
import { FormSheet } from "../components/FormSheet";
import { reordered, withOrder } from "./folders";
import { saveFolderOrder } from "./requests";
import { replaceCourse } from "./store";

/** One list's folders in a new order: a page's, or the ones on no page (null). Nothing is saved until Done. */
export function OrderFoldersSheet({
  course,
  examPageId,
  title,
  folders,
  onClose,
}: {
  course: CourseDetail;
  examPageId: string | null;
  title: string;
  folders: readonly CourseFolder[];
  onClose: () => void;
}) {
  const [ids, setIds] = useState(() => folders.map((folder) => folder.id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shown = ids.flatMap((id) => folders.find((folder) => folder.id === id) ?? []);

  const save = () => {
    setBusy(true);
    setError(null);
    saveFolderOrder(course.id, examPageId, ids).then(
      () => {
        replaceCourse(withOrder(course, ids));
        onClose();
      },
      (caught: unknown) => {
        setBusy(false);
        setError(caught instanceof ApiError ? caught.message : "Could not save the new order.");
      },
    );
  };

  return (
    <FormSheet title={`Order ${title}`} busy={busy} error={error} onDone={save} onClose={onClose}>
      <FolderRows
        folders={shown}
        label={title}
        onMove={(from, to) => {
          setIds((current) => reordered(current, from, to));
        }}
      />
      <p className="sheet-hint">Drag a folder by its handle, or move it up or down.</p>
    </FormSheet>
  );
}
