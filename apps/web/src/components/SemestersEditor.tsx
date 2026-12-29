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
  const [open, setOpen] = useState<SemesterGroup | null>(null);
  const saved = catalog.status === "ready" ? catalog.semesters : [];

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
                  setOpen(semester);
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
      {open === null ? null : (
        <SemesterSheet
          semester={open}
          onClose={() => {
            setOpen(null);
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

  const save = (json: Record<string, unknown>) => {
    setError(null);
    setBusy(true);
    void api(`/api/semesters/${semester.id}`, { method: "PATCH", json })
      .then(() => refreshCatalog())
      .then(onClose)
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
        save({ name, startsOn: startsOn === "" ? null : startsOn, endsOn: endsOn === "" ? null : endsOn });
      }}
    >
      <TextField label="Name" value={name} onChange={setName} />
      <DateField label="Starts" value={startsOn} onChange={setStartsOn} />
      <DateField label="Ends" value={endsOn} onChange={setEndsOn} />
      {/* By hand only: nothing archives a semester when it ends. */}
      <Button
        variant="secondary"
        disabled={busy}
        onClick={() => {
          save({ archived: semester.archivedAt === null });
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
