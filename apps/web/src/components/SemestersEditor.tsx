import { useState } from "react";
import { ApiError, api } from "../api";
import { refreshCatalog, useCatalog, type SemesterGroup } from "../catalog";
import { dateSpan } from "../when";
import { Button } from "./Button";
import { FormSheet } from "./FormSheet";
import { RowBody, RowChevron } from "./NavRow";
import { TextField } from "./TextField";

/**
 * Settings' semesters: each opens its name and dates, and archiving one that is finished. Adding a
 * semester, course or topic is Home's +, and changing a course or topic is its own menu there.
 */
export function SemestersEditor() {
  const catalog = useCatalog();
  const [openId, setOpenId] = useState<string | null>(null);
  const saved = catalog.status === "ready" ? catalog.semesters : [];
  const open = saved.find((semester) => semester.id === openId);

  return (
    <section className="group">
      <h2 className="group-header">Semesters</h2>
      {saved.length === 0 ? null : (
        <ul className="list-group">
          {saved.map((semester) => (
            <li key={semester.id}>
              <button
                type="button"
                className="list-row"
                aria-haspopup="dialog"
                onClick={() => {
                  setOpenId(semester.id);
                }}
              >
                <RowBody icon="calendar" title={semester.name} tag={semester.archivedAt === null ? null : "Archived"} meta={dateSpan(semester.startsOn, semester.endsOn)} />
                <RowChevron />
              </button>
            </li>
          ))}
        </ul>
      )}
      {catalog.status === "failed" ? (
        <p className="form-error">{catalog.message}</p>
      ) : (
        <p className="group-footer">{saved.length === 0 ? "Add a semester with the + on Home." : "Open a semester to name it, set its dates or archive it."}</p>
      )}
      {open === undefined ? null : (
        <SemesterSheet
          semester={open}
          onClose={() => {
            setOpenId(null);
          }}
        />
      )}
    </section>
  );
}

function SemesterSheet({ semester, onClose }: { semester: SemesterGroup; onClose: () => void }) {
  const [name, setName] = useState(semester.name);
  const [startsOn, setStartsOn] = useState(semester.startsOn ?? "");
  const [endsOn, setEndsOn] = useState(semester.endsOn ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const edited = name !== semester.name || startsOn !== (semester.startsOn ?? "") || endsOn !== (semester.endsOn ?? "");

  const save = (json: Record<string, unknown>, done: () => void) => {
    setError(null);
    setBusy(true);
    void api(`/api/semesters/${semester.id}`, { method: "PATCH", json })
      .then(() => refreshCatalog())
      .then(done)
      .catch((caught: unknown) => {
        setError(caught instanceof ApiError ? caught.message : "Could not save that.");
        setBusy(false);
      });
  };

  return (
    <FormSheet
      title={semester.name}
      doneLabel="Save"
      busy={busy}
      error={error}
      onClose={onClose}
      onDone={() => {
        save({ name, startsOn: startsOn === "" ? null : startsOn, endsOn: endsOn === "" ? null : endsOn }, onClose);
      }}
    >
      {/* What a save on its way was not sent would be lost when it closes the sheet. */}
      <fieldset className="sheet-fields" disabled={busy}>
        <TextField label="Name" value={name} onChange={setName} />
        <DateField label="Starts" value={startsOn} onChange={setStartsOn} />
        <DateField label="Ends" value={endsOn} onChange={setEndsOn} />
      </fieldset>
      {/* By hand only: nothing archives a semester when it ends. */}
      <Button
        variant="secondary"
        disabled={busy}
        onClick={() => {
          // Archiving saves only that, so the sheet stays while it holds a name or dates not saved yet.
          save({ archived: semester.archivedAt === null }, () => {
            if (edited) setBusy(false);
            else onClose();
          });
        }}
      >
        {semester.archivedAt === null ? "Archive semester" : "Unarchive semester"}
      </Button>
    </FormSheet>
  );
}

function DateField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <input
        className="control"
        type="date"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </label>
  );
}
