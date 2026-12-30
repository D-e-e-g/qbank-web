import { useEffect } from "react";
import { EmptyState } from "../components/EmptyState";
import { Icon } from "../components/Icon";
import { folderLead } from "../course/amounts";
import { examPageOf } from "../course/folders";
import { FolderSets } from "../course/FolderSets";
import { courseName } from "../course/pages";
import { useCourse, useCourseNaming, useRememberPlace } from "../course/useCourse";
import { importPath, navigate } from "../router";
import { Screen } from "../shell/Screen";
import { ShellLink } from "../shell/ShellLink";

/** One folder beside the course's outline: its sets, which open in practice. A phone opens it in place on the course page. */
export function FolderScreen({ courseId, folderId }: { courseId: string; folderId: string }) {
  const { course, error } = useCourse(courseId);
  const folder = course?.folders.find((item) => item.id === folderId) ?? null;
  const { words } = useCourseNaming(courseId, course);
  useRememberPlace(courseId);

  useEffect(() => {
    if (course && folder) document.title = `${folder.name} · ${courseName(course)} · Qbank`;
  }, [course, folder]);

  if (course === null || folder === null) {
    return (
      <Screen title="Folder">
        {error ? <p className="form-error">{error}</p> : null}
        {course !== null ? <MissingFolder container={words.container} /> : error ? null : <p className="note">Loading the folder.</p>}
      </Screen>
    );
  }
  const lead = folderLead(folder);
  return (
    <FolderSets
      course={course}
      folder={folder}
      onDeleted={() => {
        navigate(`/course/${courseId}`);
      }}
    >
      {({ menu, sets }) => (
        <Screen
          title={folder.name}
          eyebrow={examPageOf(course, folder)?.name}
          lead={lead === "" ? null : lead}
          action={
            <>
              {menu}
              <ShellLink to={importPath(courseId, { folderId })} className="add-button" current={false} label="Import here">
                <Icon name="plus" size={20} strokeWidth={2} />
              </ShellLink>
            </>
          }
        >
          {error ? <p className="form-error">{error}</p> : null}
          <div className="folder-sets folder-sets-page">{sets}</div>
        </Screen>
      )}
    </FolderSets>
  );
}

/** A folder that was deleted, or that another device moved out of the course. */
export function MissingFolder({ container }: { container: string }) {
  return (
    <div className="empty-card">
      <EmptyState icon="folder" message={`This folder is not in the ${container} anymore. If it was deleted, Recently deleted in the ${container} can bring it back.`} />
    </div>
  );
}
