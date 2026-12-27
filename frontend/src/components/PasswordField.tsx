import { ReactNode, useState } from "react";
import Icon from "./Icon";

export default function PasswordField({ label, value, onChange, autoComplete, invalid, required }: {
  label: ReactNode; value: string; onChange: (v: string) => void; autoComplete: string; invalid?: boolean; required?: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <label className="field"><span>{label}</span>
      <span className="withbtn">
        <input className="in" type={show ? "text" : "password"} value={value} maxLength={256} autoComplete={autoComplete} required={required}
          aria-invalid={invalid} onChange={(e) => onChange(e.target.value)} />
        <button type="button" className="btn quiet icon sm" aria-pressed={show} aria-label={show ? "Sembunyikan password" : "Tampilkan password"}
          onClick={() => setShow(!show)}><Icon name="eye" /></button>
      </span>
    </label>
  );
}
