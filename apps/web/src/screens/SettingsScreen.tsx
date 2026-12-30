import { SemestersEditor } from "../components/SemestersEditor";
import { SegmentedControl } from "../components/SegmentedControl";
import { AccountSection, DeleteAccountSection } from "../login/AccountPanels";
import { useSession } from "../login/session-context";
import { Screen } from "../shell/Screen";
import { setLook, useLook, type Look } from "../theme";

const LOOK_OPTIONS: readonly { value: Look; label: string }[] = [
  { value: "auto", label: "Match device" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export function SettingsScreen() {
  const look = useLook();
  const session = useSession();
  const student = session.user.role === "student";
  return (
    <Screen title="Settings">
      <AccountSection user={session.user} onUser={session.replace} onSignedOut={session.signOut} />
      {student ? <SemestersEditor /> : null}
      <section className="group">
        <h2 className="group-header">Look</h2>
        <div className="group-card group-fields">
          <span className="settings-label">Appearance</span>
          <SegmentedControl label="Appearance" value={look} options={LOOK_OPTIONS} onChange={setLook} />
        </div>
      </section>
      <DeleteAccountSection user={session.user} onUser={session.replace} onSignedOut={session.signOut} />
    </Screen>
  );
}
