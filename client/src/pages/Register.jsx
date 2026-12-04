import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import AuthBrand from "../components/AuthBrand";
import PasswordField from "../components/PasswordField";
import PasswordRequirements from "../components/PasswordRequirements";
import { api } from "../lib/api";
import { isGmail } from "../lib/email";
import { validatePassword } from "../lib/password";
import { supabase } from "../lib/supabase";

const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;
const EMAIL_REDIRECT = `${window.location.origin}/auth/confirmed`;

export default function Register() {
  const [form, setForm] = useState({
    username: "",
    full_name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [usernameCheck, setUsernameCheck] = useState({ value: "", state: "idle" });
  const usernameRequest = useRef(0);
  const [error, setError] = useState("");
  const [checkEmailAddress, setCheckEmailAddress] = useState("");
  const [showCheckEmail, setShowCheckEmail] = useState(false);
  const [devWarning, setDevWarning] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [resendStatus, setResendStatus] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (resendSeconds <= 0) return undefined;
    const timer = setTimeout(() => setResendSeconds((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendSeconds]);

  function updateField(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
    if (key === "username") {
      usernameRequest.current += 1;
      setUsernameCheck({ value: value.trim(), state: "idle" });
    }
    setError("");
  }

  async function checkUsernameAvailability() {
    const username = form.username.trim();
    if (!USERNAME_PATTERN.test(username)) {
      setUsernameCheck({ value: username, state: "invalid" });
      return { available: false, error: false };
    }

    const requestId = ++usernameRequest.current;
    setUsernameCheck({ value: username, state: "checking" });
    try {
      const result = await api(`/auth/username-available?u=${encodeURIComponent(username)}`);
      if (requestId === usernameRequest.current) {
        setUsernameCheck({ value: username, state: result.available ? "available" : "taken" });
      }
      return { available: result.available, error: false };
    } catch (requestError) {
      if (requestId === usernameRequest.current) {
        setUsernameCheck({ value: username, state: "error", message: requestError.message });
      }
      return { available: false, error: true };
    }
  }

  function showConfirmationScreen(email, hasSession = false) {
    setCheckEmailAddress(email);
    setShowCheckEmail(true);
    setDevWarning(Boolean(import.meta.env.DEV && hasSession));
    setResendSeconds(60);
    setResendStatus("");
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    const email = form.email.trim();
    const passwordResult = validatePassword(form.password, { username: form.username, email });
    if (!USERNAME_PATTERN.test(form.username.trim())) {
      setError("Username must be 3 to 20 letters, numbers or underscores.");
      return;
    }
    if (!isGmail(email)) {
      setError("Use a valid @gmail.com address.");
      return;
    }
    if (!passwordResult.valid) {
      setError("Meet all password requirements before continuing.");
      return;
    }
    if (!form.confirmPassword || form.password !== form.confirmPassword) {
      setError("Your passwords do not match.");
      return;
    }
    if (!termsAccepted) {
      setError("Agree to the Terms & Conditions and Community Rules to continue.");
      return;
    }

    setBusy(true);
    try {
      const availability = await checkUsernameAvailability();
      if (!availability.available) {
        setError(availability.error
          ? "Could not check username availability. Try again."
          : "That username is already taken. Choose another one.");
        return;
      }

      const { data, error: signUpError } = await supabase.auth.signUp({
        email,
        password: form.password,
        options: {
          data: {
            username: form.username.trim(),
            full_name: form.full_name.trim(),
            accepted_terms: true,
          },
          emailRedirectTo: EMAIL_REDIRECT,
        },
      });

      if (signUpError) {
        const message = String(signUpError.message || "").toLowerCase();
        if (message.includes("already registered") || message.includes("already exists")) {
          showConfirmationScreen(email);
        } else if (message.includes("username") || message.includes("duplicate key")) {
          setError("That username is already taken. Choose another one.");
        } else {
          setError("Could not create your account right now. Check your details and try again.");
        }
        return;
      }
      showConfirmationScreen(email, Boolean(data.session));
    } catch {
      setError("Could not create your account right now. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function resendConfirmation() {
    if (resendSeconds > 0 || busy) return;
    setBusy(true);
    setResendSeconds(60);
    setResendStatus("");
    try {
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email: checkEmailAddress,
        options: { emailRedirectTo: EMAIL_REDIRECT },
      });
      setResendStatus(resendError
        ? "Could not resend right now. Please try again later."
        : "If this address needs confirmation, a new link is on its way.");
    } catch {
      setResendStatus("Could not resend right now. Please try again later.");
    } finally {
      setBusy(false);
    }
  }

  function useDifferentEmail() {
    setShowCheckEmail(false);
    setForm((current) => ({ ...current, email: "", password: "", confirmPassword: "" }));
    setDevWarning(false);
    setError("");
  }

  if (showCheckEmail) {
    return (
      <div className="auth-box auth-page">
        <AuthBrand />
        <h1>Check your Gmail</h1>
        <p className="auth-subtitle">
          If this address needs confirmation, check <strong>{checkEmailAddress}</strong> for an email from Ruta PH.
        </p>
        <ol className="confirmation-steps">
          <li>Open the email from Ruta PH and tap <strong>Confirm</strong>.</li>
          <li>If it is not in your inbox, check Spam and Promotions.</li>
        </ol>
        {devWarning && <p className="error" role="alert">Development warning: Supabase returned a session after sign-up. Email confirmation may be turned off.</p>}
        {resendStatus && <p className="success" role="status">{resendStatus}</p>}
        <div className="confirmation-actions">
          <a className="btn auth-submit" href="https://mail.google.com" target="_blank" rel="noreferrer">Open Gmail</a>
          <button className="btn-secondary auth-submit" type="button" disabled={busy || resendSeconds > 0} onClick={resendConfirmation}>
            {busy ? "Sending..." : resendSeconds > 0 ? `Resend email in ${resendSeconds}s` : "Resend email"}
          </button>
          <button className="btn-ghost auth-submit" type="button" disabled={busy} onClick={useDifferentEmail}>Use a different email</button>
        </div>
      </div>
    );
  }

  const normalizedUsername = form.username.trim();
  const passwordResult = validatePassword(form.password, { username: form.username, email: form.email });
  const usernameAvailable = usernameCheck.value === normalizedUsername && usernameCheck.state === "available";
  const passwordsMatch = Boolean(form.confirmPassword && form.password === form.confirmPassword);
  const canSubmit = !busy &&
    USERNAME_PATTERN.test(normalizedUsername) &&
    usernameAvailable &&
    isGmail(form.email) &&
    passwordResult.valid &&
    passwordsMatch &&
    termsAccepted;

  return (
    <div className="auth-box auth-page">
      <AuthBrand />
      <h1>Create your account</h1>
      <p className="auth-subtitle">Join commuters sharing local know-how.</p>
      <form onSubmit={submit} aria-label="Create account">
        <label className="field" htmlFor="register-username">
          <span>Username</span>
          <input
            id="register-username"
            autoComplete="username"
            value={form.username}
            onChange={(event) => updateField("username", event.target.value)}
            onBlur={checkUsernameAvailability}
            minLength={3}
            maxLength={20}
            pattern="[A-Za-z0-9_]{3,20}"
            required
          />
        </label>
        {usernameCheck.value === normalizedUsername && usernameCheck.state === "checking" && <p className="field-hint" role="status">Checking username...</p>}
        {usernameCheck.value === normalizedUsername && usernameCheck.state === "available" && <p className="success field-message" role="status">Username is available.</p>}
        {usernameCheck.value === normalizedUsername && usernameCheck.state === "taken" && <p className="error field-message" role="alert">That username is already taken.</p>}
        {usernameCheck.value === normalizedUsername && usernameCheck.state === "error" && <p className="error field-message" role="alert">{usernameCheck.message}</p>}
        <label className="field" htmlFor="register-full-name"><span>Full name</span><input id="register-full-name" autoComplete="name" value={form.full_name} onChange={(event) => updateField("full_name", event.target.value)} maxLength={100} /></label>
        <label className="field" htmlFor="register-email"><span>Gmail address</span><input id="register-email" type="email" autoComplete="email" value={form.email} onChange={(event) => updateField("email", event.target.value)} required /></label>
        <PasswordField id="register-password" label="Password" placeholder="Create a strong password" autoComplete="new-password" value={form.password} onChange={(event) => updateField("password", event.target.value)} />
        <PasswordRequirements password={form.password} username={form.username} email={form.email} />
        <PasswordField id="register-confirm-password" label="Retype password" autoComplete="new-password" value={form.confirmPassword} onChange={(event) => updateField("confirmPassword", event.target.value)} />
        {form.confirmPassword && <p className={passwordsMatch ? "success field-message" : "error field-message"} role="status">{passwordsMatch ? "Passwords match." : "Passwords do not match."}</p>}
        <label className="check-row terms-acceptance">
          <input id="register-terms" name="register-terms" type="checkbox" checked={termsAccepted} onChange={(event) => setTermsAccepted(event.target.checked)} />
          <span>I agree to the <Link to="/rules" target="_blank">Terms &amp; Conditions and Community Rules</Link></span>
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="auth-submit" disabled={!canSubmit} aria-busy={busy}>{busy ? "Creating..." : "Create account"}</button>
      </form>
      <p className="auth-links"><Link to="/login">Already have an account? Log in</Link></p>
    </div>
  );
}
