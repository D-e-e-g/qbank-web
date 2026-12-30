import { useState } from "react";
import { AGENTS_PATH } from "../agents/agents";
import { FormSheet } from "../components/FormSheet";
import { RowBody, RowChevron } from "../components/NavRow";
import { ShellLink } from "../shell/ShellLink";
import { ApiError, changePassword, setTemporaryPassword, type Account } from "./api";
import { DeleteAccountSheet } from "./DeleteAccountSheet";
import { isDeleteOffered } from "./delete-account";
import { requestSignOut } from "./sign-out";
import { SignOutRow } from "./SignOutRow";
import { Button, TextField } from "./ui";

/** Settings' Account: who is signed in, their password, their agents, and the two ways out. */
export function AccountSection({ user, onUser, onSignedOut }: { user: Account; onUser: (user: Account) => void; onSignedOut: () => void }) {
  const [changing, setChanging] = useState(false);
  const [saved, setSaved] = useState(false);

  return (
    <section className="group">
      <h2 className="group-header">Account</h2>
      <ul className="list-group">
        <li className="list-row">
          <RowBody icon="user" title={user.email} meta="Signed in" />
        </li>
        <li>
          <button
            type="button"
            className="list-row"
            aria-haspopup="dialog"
            onClick={() => {
              setSaved(false);
              setChanging(true);
            }}
          >
            <RowBody icon="lock" title="Change password" />
            <RowChevron />
          </button>
        </li>
        <li>
          <ShellLink to={AGENTS_PATH} className="list-row" current={false}>
            <RowBody icon="key-round" title="Connect an agent" meta="Approve its code, and see your keys" />
            <RowChevron />
          </ShellLink>
        </li>
        <SignOutRow scope="here" onSignedOut={onSignedOut} />
        <SignOutRow scope="everywhere" onSignedOut={onSignedOut} />
      </ul>
      <p className="group-footer" role="status">
        {saved ? "Password saved." : null}
      </p>
      {changing ? (
        <ChangePasswordSheet
          onSaved={(next) => {
            onUser(next);
            setChanging(false);
            setSaved(true);
          }}
          onClose={() => {
            setChanging(false);
          }}
        />
      ) : null}
    </section>
  );
}

function ChangePasswordSheet({ onSaved, onClose }: { onSaved: (user: Account) => void; onClose: () => void }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <FormSheet
      title="Change password"
      doneLabel="Save"
      busy={busy}
      error={error}
      onClose={onClose}
      onDone={() => {
        setBusy(true);
        setError(null);
        void changePassword(currentPassword, newPassword)
          .then(onSaved)
          .catch((caught: unknown) => {
            setError(caught instanceof ApiError ? caught.message : "The password could not be changed.");
            setBusy(false);
          });
      }}
    >
      <TextField
        id="settings-current-password"
        label="Current password"
        type="password"
        autoComplete="current-password"
        value={currentPassword}
        onChange={setCurrentPassword}
      />
      <TextField
        id="settings-new-password"
        label="New password"
        type="password"
        autoComplete="new-password"
        value={newPassword}
        onChange={setNewPassword}
      />
    </FormSheet>
  );
}

/** Settings' last group, apart from the rest: Delete account, for the accounts the server lets delete themselves. */
export function DeleteAccountSection({ user, onUser, onSignedOut }: { user: Account; onUser: (user: Account) => void; onSignedOut: () => void }) {
  const [deleting, setDeleting] = useState(false);
  if (!isDeleteOffered(user)) return null;
  return (
    <section className="group" aria-label="Delete account">
      <ul className="list-group">
        <li>
          <button
            type="button"
            className="list-row"
            aria-haspopup="dialog"
            onClick={() => {
              setDeleting(true);
            }}
          >
            <RowBody icon="trash-2" title="Delete account" meta="Removes your account and everything in it for good" />
            <RowChevron />
          </button>
        </li>
      </ul>
      {deleting ? (
        <DeleteAccountSheet
          email={user.email}
          onDone={(outcome) => {
            if (outcome.kind === "deleted") {
              // The server ended its sessions and cleared this device's cookie; the rest goes as a sign-out's does.
              onSignedOut();
            } else if (outcome.kind === "signed-out") {
              // The server has just said this session is over, so sign-in shows either way: the
              // request only clears the dead cookie, and a refusal leaves no session behind.
              void requestSignOut("here").then(() => {
                onSignedOut();
              });
            } else {
              onUser({ ...user, mustChangePassword: true });
            }
          }}
          onClose={() => {
            setDeleting(false);
          }}
        />
      ) : null}
    </section>
  );
}

/** The admin sets a temporary password for the student he is looking at. */
export function StudentPassword({ email }: { email: string }) {
  const [temporaryPassword, setTemporary] = useState("");
  const [message, setMessage] = useState<string | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="auth-stack"
      onSubmit={(event) => {
        event.preventDefault();
        setBusy(true);
        setError(undefined);
        setMessage(undefined);
        void setTemporaryPassword(temporaryPassword)
          .then((reset) => {
            setTemporary("");
            setMessage(`Temporary password set for ${reset}. They'll choose their own the next time they sign in.`);
          })
          .catch((caught: unknown) => {
            setError(caught instanceof ApiError ? caught.message : "The temporary password could not be set.");
          })
          .finally(() => {
            setBusy(false);
          });
      }}
    >
      <TextField
        id="temporary-password"
        label="Temporary password"
        type="text"
        autoComplete="off"
        value={temporaryPassword}
        onChange={setTemporary}
        hint={`For ${email}. Give it to them yourself. They'll choose their own the next time they sign in.`}
      />
      <Button type="submit" variant="secondary" icon="lock" disabled={busy}>
        Set temporary password
      </Button>
      {message !== undefined ? <p className="form-note">{message}</p> : null}
      {error !== undefined ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
