import { useState } from "react";
import { ApiError, api, type SetSummary } from "../api";
import { refreshCatalog } from "../catalog";
import { Button } from "../components/Button";
import { ConfirmSheet } from "../components/ConfirmSheet";
import { Icon } from "../components/Icon";
import { MoreMenu, type MenuItem } from "../components/Menu";
import { useFrozen } from "../frozen";
import { startOverMessage } from "../practice/session";
import { changeOnItsWay, useSetWork, type SetWork } from "../practice/set-work";
import { ResultBar, ResultStrip } from "../progress/Bars";
import type { SetSteps } from "../progress/set-steps";
import { offersContinue, statusLine } from "../screens/set-status";
import { ShellLink } from "../shell/ShellLink";
import { reloadCourse } from "./store";

/**
 * A set in its folder: its name, how each of its questions went, and where it stands. The row opens
 * the set. Its "…" starts one left midway again, moves it, or deletes it.
 */
export function SetRow({
  courseId,
  to,
  set,
  steps,
  onMove,
  onDelete,
  onError,
}: {
  courseId: string;
  to: string;
  set: SetSummary;
  steps: SetSteps;
  onMove: () => void;
  onDelete: () => void;
  /** Says why the server refused Start over or Restore, or null once one is sent again. */
  onError: (message: string | null) => void;
}) {
  const { guard } = useFrozen();
  const [asking, setAsking] = useState<"start-over" | "restore" | null>(null);
  // What Start over or Restore was held back for. Its line goes with it, whatever else the row offers by then.
  const work = useSetWork(set.id);
  const [heldFor, setHeldFor] = useState<SetWork>(null);
  if (heldFor !== null && heldFor !== work) setHeldFor(null);
  const midway = offersContinue(set);
  const answered = set.sitting?.answeredCount ?? set.answeredCount;
  const items: MenuItem[] = [
    ...(midway
      ? [
          {
            key: "start-over",
            label: "Start over",
            icon: "rotate-ccw" as const,
            onSelect: guard(() => {
              if (work === null) setAsking("start-over");
              else setHeldFor(work);
            }),
          },
        ]
      : []),
    { key: "move", label: "Move to another folder", icon: "move", onSelect: guard(onMove) },
    { key: "delete", label: "Delete set", icon: "trash-2", destructive: true, separated: true, onSelect: guard(onDelete) },
  ];

  const change = (action: "start-over" | "restore", refused: string) => {
    setAsking(null);
    onError(null);
    const changed = api(`/api/practice-sets/${set.id}/${action}`, { method: "POST" }).then(() => Promise.all([reloadCourse(courseId), refreshCatalog()]));
    changeOnItsWay(set.id, changed);
    changed.catch((caught: unknown) => {
      onError(caught instanceof ApiError ? caught.message : refused);
    });
  };

  return (
    <li className="set-item" data-set={set.id}>
      <div className="link-row">
        <ShellLink to={to} className="link-row-link" current={false}>
          <SetCopy set={set} steps={steps} />
          {midway ? <span className="sr-only">Continue</span> : null}
        </ShellLink>
        <MoreMenu name={set.title} items={items} />
        {midway ? (
          <span className="btn btn-primary btn-small set-go" aria-hidden="true">
            Continue
          </span>
        ) : (
          <span className="list-chevron">
            <Icon name="chevron-right" size={16} strokeWidth={2} />
          </span>
        )}
      </div>
      {heldFor === null ? null : (
        <p className="list-row-extra list-meta" role="status">
          {heldFor === "answer" ? "Your last answer is still being saved. Start over once it is." : "This set is still being changed. Try again in a moment."}
        </p>
      )}
      {set.canRestore ? (
        <div className="list-row-extra">
          <Button
            variant="secondary"
            className="btn-small"
            aria-label={`Restore the previous “${set.title}”`}
            aria-describedby={`restore-note-${set.id}`}
            onClick={guard(() => {
              if (work === "change") setHeldFor(work);
              else setAsking("restore");
            })}
          >
            Restore
          </Button>
          <span id={`restore-note-${set.id}`} className="list-meta">
            An earlier version is kept.
          </span>
        </div>
      ) : null}
      {asking === "start-over" ? (
        <ConfirmSheet
          title={`Start “${set.title}” over?`}
          message={startOverMessage(answered)}
          confirmLabel="Start over"
          onConfirm={() => {
            change("start-over", "Could not start the set over.");
          }}
          onCancel={() => {
            setAsking(null);
          }}
        />
      ) : null}
      {asking === "restore" ? (
        <ConfirmSheet
          title={`Restore the previous “${set.title}”?`}
          message="The set you are looking at stays saved. Restoring brings the previous version back, and you can swap again."
          confirmLabel="Restore"
          onConfirm={() => {
            change("restore", "Could not restore that set.");
          }}
          onCancel={() => {
            setAsking(null);
          }}
        />
      ) : null}
    </li>
  );
}

/** A set's name, its results and its line, shared by a row that opens it and one being picked. */
export function SetCopy({ set, steps }: { set: SetSummary; steps: SetSteps }) {
  return (
    <span className="set-copy">
      <span className="set-title">{set.title}</span>
      <SetResults set={set} steps={steps} />
      <span className="list-meta">
        {statusLine(set)}
        {set.run === "midway" && steps != null ? ` · ${String(steps.filter((step) => step === "right").length)} fully right` : null}
      </span>
      {set.importedByAgent === null ? null : <span className="list-meta">Imported by your agent</span>}
    </span>
  );
}

function SetResults({ set, steps }: { set: SetSummary; steps: SetSteps }) {
  if (set.questionCount === 0) return null;
  // The strip's place is held while its results are read, so no row moves when they arrive.
  if (steps === undefined) return <span className="strip" aria-hidden="true" />;
  if (steps === null) return <ResultBar right={set.fullyRightCount} answered={set.answeredCount} total={set.questionCount} />;
  const next = set.run === "midway" ? steps.indexOf("todo") : -1;
  return <ResultStrip steps={steps} current={next === -1 ? null : next} />;
}
