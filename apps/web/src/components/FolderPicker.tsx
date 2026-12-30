import type { CourseDetail } from "../api";
import { folderGroups, UNSORTED, unsortedFolder } from "../course/folders";
import type { FolderChoice } from "../make/states";
import { SelectRow, TextRow } from "./FormRows";

/** The menu's values that are not a folder's id. */
const TO_UNSORTED = "unsorted";
const TO_NEW = "new";

/** The folder Import and Make questions file a set under: Unsorted unless she picks one of hers, grouped by page, or names a new one. */
export function FolderPicker({
  course,
  firstPageId,
  value,
  newName,
  onChange,
  onNewName,
}: {
  /** The picked course, or null for a new course and while it loads. */
  course: CourseDetail | null;
  /** The page it was opened from, whose folders come first. */
  firstPageId: string | null;
  value: FolderChoice;
  newName: string;
  onChange: (choice: FolderChoice) => void;
  onNewName: (name: string) => void;
}) {
  // Her Unsorted is the menu's first choice, so it is not listed again with the other folders on no page.
  const unsorted = unsortedFolder(course);
  const groups = (course === null ? [] : folderGroups(course, firstPageId))
    .map((group) => ({ ...group, folders: group.folders.filter((folder) => folder.id !== unsorted?.id) }))
    .filter((group) => group.folders.length > 0);
  return (
    <>
      <SelectRow
        label="Folder"
        value={value.kind === "folder" ? value.id : value.kind === "new" ? TO_NEW : TO_UNSORTED}
        onChange={(next) => {
          onChange(next === TO_UNSORTED ? { kind: "unsorted" } : next === TO_NEW ? { kind: "new" } : { kind: "folder", id: next });
        }}
      >
        <option value={TO_UNSORTED}>{UNSORTED}</option>
        {groups.map((group) => (
          <optgroup key={group.key} label={group.title}>
            {group.folders.map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.name}
              </option>
            ))}
          </optgroup>
        ))}
        <option value={TO_NEW}>New folder</option>
      </SelectRow>
      {value.kind === "new" ? <TextRow label="New folder name" value={newName} maxLength={80} autoFocus onChange={onNewName} /> : null}
    </>
  );
}
