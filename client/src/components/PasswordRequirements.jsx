import { Check, X } from "lucide-react";
import { validatePassword } from "../lib/password";

const STRENGTH_LABELS = ["Not entered", "Weak", "Fair", "Good", "Strong"];

export default function PasswordRequirements({ password, username, email }) {
  const { rules, score } = validatePassword(password, { username, email });
  const entered = password.length > 0;
  const displayedRules = entered ? rules : rules.map((rule) => ({ ...rule, ok: false }));
  const displayedScore = entered ? score : 0;
  return (
    <div className="password-requirements">
      <div
        className="password-meter"
        role="meter"
        aria-label="Password strength"
        aria-valuemin={0}
        aria-valuemax={4}
        aria-valuenow={displayedScore}
        aria-valuetext={STRENGTH_LABELS[displayedScore]}
      >
        {Array.from({ length: 4 }, (_, index) => (
          <span key={index} className={index < displayedScore ? "password-meter-segment on" : "password-meter-segment"} />
        ))}
        <span className="password-strength-label">{STRENGTH_LABELS[displayedScore]}</span>
      </div>
      <ul className="password-rule-list" aria-live="polite">
        {displayedRules.map((rule) => (
          <li key={rule.id} className={`password-rule${!entered ? " is-neutral" : rule.ok ? " is-ok" : ""}`}>
            {rule.ok
              ? <Check size={15} strokeWidth={2} aria-hidden="true" />
              : <X size={15} strokeWidth={2} aria-hidden="true" />}
            <span>{rule.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
