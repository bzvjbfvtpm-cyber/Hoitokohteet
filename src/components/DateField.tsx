import { formatFullDate } from "../domain/format";

type DateFieldProps = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
};

export function DateField({ id, value, onChange, required }: DateFieldProps) {
  return (
    <div className="date-field">
      <span className="date-face">
        {value ? formatFullDate(value) : "Valitse päivä"}
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="5" width="18" height="16" rx="2" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M3 10h18M8 3v4M16 3v4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </span>
      <input
        id={id}
        className="date-native"
        type="date"
        value={value}
        required={required}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
