/** Flags the answer as a guess, which puts the question in Review however it comes out. */
export function GuessRow({ checked, disabled, onChange }: { checked: boolean; disabled: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="guess-row">
      <input
        type="checkbox"
        className="check"
        checked={checked}
        disabled={disabled}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />
      I'm guessing
    </label>
  );
}
