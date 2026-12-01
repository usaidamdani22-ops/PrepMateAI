import { useId, useState } from "react";

/* Strength of a password (0-4) + a short hint. Purely a visual helper; the server decides. */
export function scorePassword(value = "") {
  if (!value) return { score: 0, label: "" };
  let score = 0;
  if (value.length >= 8) score += 1;
  if (value.length >= 12) score += 1;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
  if (/\d/.test(value) && /[^A-Za-z0-9]/.test(value)) score += 1;
  if (/^(.)\1+$/.test(value) || /^(password|12345678|qwerty)/i.test(value)) score = Math.min(score, 1);
  const labels = ["Too weak", "Weak", "Fair", "Good", "Strong"];
  return { score, label: labels[score] };
}

function PasswordStrength({ value }) {
  const { score, label } = scorePassword(value);
  if (!value) return null;
  return (
    <div className="pw-strength" data-score={score} aria-live="polite">
      <div className="pw-strength-bars" aria-hidden="true">
        {[1, 2, 3, 4].map((n) => (
          <i key={n} className={n <= score ? "on" : ""} />
        ))}
      </div>
      <span>{label}</span>
    </div>
  );
}

function EyeIcon({ off }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" />
      <circle cx="12" cy="12" r="3" />
      {off && <path d="M3 3l18 18" />}
    </svg>
  );
}

/*
  Password field with an always-visible Show / Hide eye button.
  - works with every normal <input> prop
  - showStrength: small strength meter under the field (use on sign up / new password)
  - warns when Caps Lock is on
*/
export default function PasswordInput({
  className = "ra-input",
  showStrength = false,
  onKeyDown,
  onKeyUp,
  onBlur,
  ...props
}) {
  const [visible, setVisible] = useState(false);
  const [capsOn, setCapsOn] = useState(false);
  const hintId = useId();

  const trackCaps = (e) => {
    if (typeof e.getModifierState === "function") {
      setCapsOn(e.getModifierState("CapsLock"));
    }
  };

  return (
    <>
      <div className="pw-wrap">
        <input
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          {...props}
          className={`${className} pw-input`}
          type={visible ? "text" : "password"}
          aria-describedby={capsOn ? hintId : props["aria-describedby"]}
          onKeyDown={(e) => {
            trackCaps(e);
            onKeyDown?.(e);
          }}
          onKeyUp={(e) => {
            trackCaps(e);
            onKeyUp?.(e);
          }}
          onBlur={(e) => {
            setCapsOn(false);
            onBlur?.(e);
          }}
        />
        <button
          type="button"
          className="pw-toggle"
          onClick={() => setVisible((v) => !v)}
          // keep focus in the input while tapping the eye (important on phones)
          onMouseDown={(e) => e.preventDefault()}
          aria-pressed={visible}
          aria-label={visible ? "Hide password" : "Show password"}
          title={visible ? "Hide password" : "Show password"}
        >
          <EyeIcon off={visible} />
          <span className="pw-toggle-text">{visible ? "Hide" : "Show"}</span>
        </button>
      </div>

      {capsOn && (
        <p id={hintId} className="pw-caps" role="status">
          ⚠ Caps Lock is on
        </p>
      )}

      {showStrength && <PasswordStrength value={props.value} />}
    </>
  );
}
