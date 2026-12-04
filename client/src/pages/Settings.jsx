import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import PasswordField from "../components/PasswordField";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import { supabase } from "../lib/supabase";

const FONT_SIZES = [
  ["small", "Small"],
  ["default", "Default"],
  ["large", "Large"],
];

function storedChoice(key, choices, fallback) {
  try {
    const value = localStorage.getItem(key);
    return choices.includes(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

export default function Settings() {
  const { session } = useAuth();
  const [theme, setTheme] = useState(() => storedChoice("ruta-theme", ["light", "dark"], "dark"));
  const [fontSize, setFontSize] = useState(() => storedChoice("ruta-font-size", FONT_SIZES.map(([value]) => value), "default"));
  const [category, setCategory] = useState("idea");
  const [feedback, setFeedback] = useState("");
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedbackStatus, setFeedbackStatus] = useState({ error: "", success: "" });
  const [password, setPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordStatus, setPasswordStatus] = useState({ error: "", success: "" });
  const [newEmail, setNewEmail] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailStatus, setEmailStatus] = useState({ error: "", success: "" });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.fontSize = fontSize;
    try {
      localStorage.setItem("ruta-theme", theme);
      localStorage.setItem("ruta-font-size", fontSize);
    } catch {
      // The preference still applies for the current page session.
    }
  }, [theme, fontSize]);

  async function submitFeedback(event) {
    event.preventDefault();
    setFeedbackBusy(true);
    setFeedbackStatus({ error: "", success: "" });
    try {
      await api("/settings/feedback", { method: "POST", body: { category, message: feedback.trim() } });
      setFeedback("");
      setFeedbackStatus({ error: "", success: "Thanks for helping improve Ruta PH." });
    } catch (error) {
      setFeedbackStatus({ error: error.message, success: "" });
    } finally {
      setFeedbackBusy(false);
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    setPasswordStatus({ error: "", success: "" });
    if (password.length < 8) {
      setPasswordStatus({ error: "Password must be at least 8 characters.", success: "" });
      return;
    }
    setPasswordBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setPassword("");
      setPasswordStatus({ error: "", success: "Your password was updated." });
    } catch {
      setPasswordStatus({ error: "Could not update your password. Please sign in again and retry.", success: "" });
    } finally {
      setPasswordBusy(false);
    }
  }

  async function changeEmail(event) {
    event.preventDefault();
    setEmailStatus({ error: "", success: "" });
    if (!newEmail.trim()) return;
    setEmailBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ email: newEmail.trim() });
      if (error) throw error;
      setNewEmail("");
      setEmailStatus({ error: "", success: "Supabase sent a confirmation email. Your sign-in email will not change until the confirmation flow is complete." });
    } catch {
      setEmailStatus({ error: "Could not request an email change. Check the address and try again.", success: "" });
    } finally {
      setEmailBusy(false);
    }
  }

  return (
    <div className="page settings-page">
      <PageHeader title="Settings" subtitle="Personal preferences and account controls." />
      <div className="settings-sections">
        <section className="card settings-section" aria-labelledby="preferences-heading">
          <h2 id="preferences-heading">Appearance</h2>
          <label className="field" htmlFor="font-size-setting"><span>Font size</span><select id="font-size-setting" value={fontSize} onChange={(event) => setFontSize(event.target.value)}>{FONT_SIZES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <fieldset className="settings-theme-fieldset">
            <legend>Color theme</legend>
            <div className="segmented" role="group" aria-label="Color theme">
              <button type="button" className={`segment-button${theme === "light" ? " on" : ""}`} aria-pressed={theme === "light"} onClick={() => setTheme("light")}>Light</button>
              <button type="button" className={`segment-button${theme === "dark" ? " on" : ""}`} aria-pressed={theme === "dark"} onClick={() => setTheme("dark")}>Dark</button>
            </div>
          </fieldset>
        </section>

        <section className="card settings-section" aria-labelledby="rules-heading">
          <h2 id="rules-heading">Rules &amp; Conditions</h2>
          <p className="settings-placeholder">Owner: add the approved Ruta PH Rules and Conditions here before publishing legal terms.</p>
        </section>

        <section className="card settings-section" aria-labelledby="feedback-heading">
          <h2 id="feedback-heading">Send feedback</h2>
          <form className="settings-form" onSubmit={submitFeedback}>
            <label className="field" htmlFor="feedback-category"><span>Feedback type</span><select id="feedback-category" value={category} onChange={(event) => setCategory(event.target.value)}><option value="idea">Idea</option><option value="bug">Problem</option><option value="other">Other</option></select></label>
            <label className="field" htmlFor="settings-feedback"><span>Your feedback</span><textarea id="settings-feedback" value={feedback} onChange={(event) => setFeedback(event.target.value)} minLength={10} maxLength={2000} rows={4} required placeholder="Tell us what would make Ruta PH better." /><small>{feedback.length}/2000 characters (minimum 10)</small></label>
            {feedbackStatus.error && <p className="error" role="alert">{feedbackStatus.error}</p>}
            {feedbackStatus.success && <p className="success" role="status">{feedbackStatus.success}</p>}
            <button className="btn" disabled={feedbackBusy || feedback.trim().length < 10}>{feedbackBusy ? "Sending..." : "Send feedback"}</button>
          </form>
        </section>

        <section className="card settings-section" aria-labelledby="security-heading">
          <h2 id="security-heading">Sign-in details</h2>
          <p className="settings-current-email"><span>Current email</span><strong>{session?.user?.email || "Unavailable"}</strong></p>
          <form className="settings-form" onSubmit={changeEmail}>
            <label className="field" htmlFor="new-account-email"><span>Change email</span><input id="new-account-email" type="email" autoComplete="email" value={newEmail} onChange={(event) => setNewEmail(event.target.value)} required /></label>
            {emailStatus.error && <p className="error" role="alert">{emailStatus.error}</p>}
            {emailStatus.success && <p className="success" role="status">{emailStatus.success}</p>}
            <button className="btn-secondary" disabled={emailBusy || !newEmail.trim()}>{emailBusy ? "Requesting..." : "Request email change"}</button>
          </form>
          <form className="settings-form" onSubmit={changePassword}>
            <PasswordField id="settings-new-password" label="New password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
            {passwordStatus.error && <p className="error" role="alert">{passwordStatus.error}</p>}
            {passwordStatus.success && <p className="success" role="status">{passwordStatus.success}</p>}
            <button className="btn" disabled={passwordBusy || password.length < 8}>{passwordBusy ? "Updating..." : "Change password"}</button>
          </form>
        </section>

        <section className="card settings-section settings-delete-section" aria-labelledby="delete-account-heading">
          <h2 id="delete-account-heading">Delete account</h2>
          <p>Account deletion is not available yet. The owner must first decide how contributed routes, comments, ratings, reports, follows, notifications, and uploaded images should be retained or removed.</p>
          <p><Link to="/profile">Review your profile</Link></p>
        </section>
      </div>
    </div>
  );
}
