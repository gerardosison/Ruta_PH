import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export default function PasswordField({ id, name = id, label, value, onChange, autoComplete, placeholder, required = true }) {
  const [visible, setVisible] = useState(false);
  return (
    <label className="field password-field" htmlFor={id}>
      <span>{label}</span>
      <span className="password-control">
        <input id={id} name={name} type={visible ? "text" : "password"} autoComplete={autoComplete} placeholder={placeholder} value={value} onChange={onChange} required={required} />
        <button type="button" className="password-toggle" aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible} onClick={() => setVisible((current) => !current)}>
          {visible ? <EyeOff size={18} strokeWidth={1.75} aria-hidden="true" /> : <Eye size={18} strokeWidth={1.75} aria-hidden="true" />}
        </button>
      </span>
    </label>
  );
}
