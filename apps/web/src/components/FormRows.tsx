import type { ReactNode } from "react";
import { Icon } from "./Icon";

/** Form fields as the rows of one card: a small label over its value, and the whole row is the control. */
export function FormRows({ children }: { children: ReactNode }) {
  return <div className="form-rows">{children}</div>;
}

export function SelectRow({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: ReactNode }) {
  return (
    <label className="form-row">
      <span className="form-row-label">{label}</span>
      <select
        className="form-row-control form-row-select"
        aria-label={label}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      >
        {children}
      </select>
      <Icon name="chevron-down" size={18} strokeWidth={2} />
    </label>
  );
}

export function TextRow({
  label,
  value,
  onChange,
  placeholder,
  maxLength,
  autoFocus = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  autoFocus?: boolean;
}) {
  return (
    <label className="form-row">
      <span className="form-row-label">{label}</span>
      <input
        className="form-row-control"
        aria-label={label}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        autoFocus={autoFocus}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </label>
  );
}
