import { useEffect, useState } from "react";
import { DEMO_PATH } from "../router";
import { ShellLink } from "../shell/ShellLink";
import { ApiError, changePassword, signInWithPassword, signUp, type Account } from "./api";
import { AuthFrame, Button, TextField } from "./ui";

/** The server's rule for a new password. */
const PASSWORD_MIN_LENGTH = 8;

/** The QBank iPhone app's App Store page. */
const APP_STORE_URL = "https://apps.apple.com/app/id6823794984";

type Screen = "sign-in" | "forgot" | "sign-up";

const TITLES: Record<Screen, string> = {
  "sign-in": "Sign in · Qbank",
  forgot: "Forgot password? · Qbank",
  "sign-up": "Sign up · Qbank",
};

export function LoginScreen({ onSignedIn }: { onSignedIn: (user: Account) => void }) {
  const [screen, setScreen] = useState<Screen>("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = TITLES[screen];
  }, [screen]);

  async function submitPassword(): Promise<void> {
    setBusy(true);
    setError(undefined);
    try {
      const user = await signInWithPassword(email, password);
      onSignedIn(user);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Sign-in failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function submitSignUp(): Promise<void> {
    if (password.length < PASSWORD_MIN_LENGTH) {
      setError(`Choose a password of at least ${String(PASSWORD_MIN_LENGTH)} characters.`);
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const user = await signUp(email, password);
      onSignedIn(user);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Sign-up failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function show(next: Screen): void {
    setError(undefined);
    setPassword("");
    setScreen(next);
  }

  if (screen === "forgot") {
    return (
      <AuthFrame title="Forgot password?" subtitle="This app doesn't send email.">
        <div className="auth-stack">
          <p className="auth-copy">
            Ask the owner to reset your password from his admin account. He'll give you a temporary password, and you'll
            choose your own the next time you sign in.
          </p>
          <Button
            variant="plain"
            onClick={() => {
              setScreen("sign-in");
            }}
          >
            Back to sign in
          </Button>
        </div>
      </AuthFrame>
    );
  }

  if (screen === "sign-up") {
    return (
      <AuthFrame title="Sign up" subtitle="For an email the owner has added.">
        <form
          className="auth-form"
          onSubmit={(event) => {
            event.preventDefault();
            void submitSignUp();
          }}
        >
          <TextField id="email" label="Email" type="email" autoComplete="username" value={email} onChange={setEmail} />
          <TextField
            id="password"
            label="Password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={setPassword}
            hint={`At least ${String(PASSWORD_MIN_LENGTH)} characters.`}
          />
          {error !== undefined ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
          <Button type="submit" disabled={busy}>
            Sign up
          </Button>
          <Button
            variant="plain"
            onClick={() => {
              show("sign-in");
            }}
          >
            I have an account
          </Button>
        </form>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame title="Qbank" subtitle="NCLEX practice, synced across your devices.">
      <form
        className="auth-form"
        onSubmit={(event) => {
          event.preventDefault();
          void submitPassword();
        }}
      >
        <TextField id="email" label="Email" type="email" autoComplete="username" value={email} onChange={setEmail} />
        <TextField
          id="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
        />
        {error !== undefined ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
        <Button type="submit" disabled={busy}>
          Sign in
        </Button>
        <ShellLink to={DEMO_PATH} className="btn btn-lg btn-secondary" current={false}>
          Try 3 sample questions
        </ShellLink>
        <Button
          variant="plain"
          onClick={() => {
            setError(undefined);
            setScreen("forgot");
          }}
        >
          Forgot password?
        </Button>
        <Button
          variant="plain"
          onClick={() => {
            show("sign-up");
          }}
        >
          Sign up
        </Button>
      </form>
      {/* For visitors this screen cannot sign in: no invitation yet, or a Sign in with Apple account. */}
      <div className="auth-signpost">
        <p>
          <span>New to QBank?</span>{" "}
          <span>
            <a href={APP_STORE_URL} target="_blank" rel="noopener">
              Get it on the App Store
            </a>
            .
          </span>
        </p>
        <p>
          <span>Signed up with Apple?</span> <span>Open QBank on your iPhone.</span>
        </p>
      </div>
    </AuthFrame>
  );
}

export function ChoosePassword({ onChosen }: { onChosen: (user: Account) => void }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = "Choose a new password · Qbank";
  }, []);

  return (
    <AuthFrame title="Choose a new password" subtitle="Choose a new password to continue.">
      <form
        className="auth-form"
        onSubmit={(event) => {
          event.preventDefault();
          setBusy(true);
          setError(undefined);
          void changePassword(currentPassword, newPassword)
            .then(onChosen)
            .catch((caught: unknown) => {
              setError(caught instanceof ApiError ? caught.message : "The password could not be changed.");
            })
            .finally(() => {
              setBusy(false);
            });
        }}
      >
        <TextField
          id="current-password"
          label="Temporary password"
          type="password"
          autoComplete="current-password"
          value={currentPassword}
          onChange={setCurrentPassword}
        />
        <TextField
          id="new-password"
          label="New password"
          type="password"
          autoComplete="new-password"
          value={newPassword}
          onChange={setNewPassword}
          hint="At least 8 characters, and different from the temporary one."
        />
        {error !== undefined ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
        <Button type="submit" disabled={busy}>
          Save password
        </Button>
      </form>
    </AuthFrame>
  );
}
