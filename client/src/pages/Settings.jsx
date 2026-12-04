import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import PasswordField from "../components/PasswordField";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import { supabase } from "../lib/supabase";
import { isGmail } from "../lib/email";
import { validatePassword } from "../lib/password";
import PasswordRequirements from "../components/PasswordRequirements";
import BadgeThresholdSettings from "../components/BadgeThresholdSettings";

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

function accountAuthError(error) {
  if (error?.code === "REAUTH_REQUIRED") {
    return "Please enter your current password again and retry.";
  }
  const message = String(error?.message || "").toLowerCase();
  if (message.includes("rate") || message.includes("security purposes") || message.includes("too many")) {
    return "Too many attempts. Please wait a while before trying again.";
  }
  if (message.includes("already") || message.includes("registered") || message.includes("in use")) {
    return "That Gmail address is already in use.";
  }
  if (message.includes("invalid login credentials") || message.includes("invalid password") || message.includes("incorrect password")) {
    return "Your current password is incorrect.";
  }
  if (message.includes("invalid") && message.includes("email")) {
    return "Enter a valid Gmail address.";
  }
  return error?.message || "Could not complete the account request. Please try again.";
}

export default function Settings() {
  const { session, profile, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [theme, setTheme] = useState(() => storedChoice("ruta-theme", ["light", "dark"], "dark"));
  const [fontSize, setFontSize] = useState(() => storedChoice("ruta-font-size", FONT_SIZES.map(([value]) => value), "default"));
  const [category, setCategory] = useState("idea");
  const [feedback, setFeedback] = useState("");
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedbackStatus, setFeedbackStatus] = useState({ error: "", success: "" });
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordStatus, setPasswordStatus] = useState({ error: "", success: "" });
  const [newEmail, setNewEmail] = useState("");
  const [emailPassword, setEmailPassword] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailStatus, setEmailStatus] = useState({ error: "", success: "" });
  const [deleteRoutes, setDeleteRoutes] = useState(false);
  const [deleteUsername, setDeleteUsername] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteStatus, setDeleteStatus] = useState({ error: "", success: "" });
  const [notificationSettings, setNotificationSettings] = useState({ notify_ratings: true, notify_comments: true });
  const [notificationStatus, setNotificationStatus] = useState({ error: "", success: "" });
  const [notificationBusy, setNotificationBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => api("/settings/notifications")).then((settings) => {
      if (!cancelled) setNotificationSettings(settings);
    }).catch((error) => {
      if (!cancelled) setNotificationStatus({ error: error.message, success: "" });
    });
    return () => { cancelled = true; };
  }, []);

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
    const validation = validatePassword(password, {
      username: profile?.username,
      email: session?.user?.email,
    });
    if (!validation.valid) {
      setPasswordStatus({ error: "Meet all password requirements before continuing.", success: "" });
      return;
    }
    if (password !== confirmPassword) {
      setPasswordStatus({ error: "Your passwords do not match.", success: "" });
      return;
    }
    if (!currentPassword || !session?.user?.email) {
      setPasswordStatus({ error: "Enter your current password to continue.", success: "" });
      return;
    }
    setPasswordBusy(true);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: session.user.email,
        password: currentPassword,
      });
      if (signInError) throw signInError;
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setPassword("");
      setConfirmPassword("");
      setCurrentPassword("");
      setPasswordStatus({ error: "", success: "Your password was updated." });
    } catch (error) {
      setPasswordStatus({ error: accountAuthError(error), success: "" });
    } finally {
      setPasswordBusy(false);
    }
  }

  async function changeEmail(event) {
    event.preventDefault();
    setEmailStatus({ error: "", success: "" });
    const address = newEmail.trim();
    if (!isGmail(address)) {
      setEmailStatus({ error: "Enter a valid @gmail.com address.", success: "" });
      return;
    }
    if (!session?.user?.email) {
      setEmailStatus({ error: "Your current email is unavailable. Sign in again and retry.", success: "" });
      return;
    }
    setEmailBusy(true);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: session.user.email,
        password: emailPassword,
      });
      if (signInError) throw signInError;
      const { error } = await supabase.auth.updateUser(
        { email: address },
        { emailRedirectTo: `${window.location.origin}/auth/confirmed` }
      );
      if (error) throw error;
      setEmailPassword("");
      setEmailStatus({ error: "", success: "Check both inboxes for confirmation links. Your current email remains active until both addresses are confirmed." });
    } catch (error) {
      setEmailStatus({ error: accountAuthError(error), success: "" });
    } finally {
      setEmailBusy(false);
    }
  }

  async function deleteAccount(event) {
    event.preventDefault();
    setDeleteStatus({ error: "", success: "" });
    if (!profile?.username || deleteUsername !== profile.username || !deletePassword) return;
    setDeleteBusy(true);
    let deleted = false;
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: session?.user?.email,
        password: deletePassword,
      });
      if (signInError) throw signInError;
      await api("/account", {
        method: "DELETE",
        body: { confirm: "DELETE", delete_routes: deleteRoutes },
      });
      deleted = true;
      let signOutWarning = false;
      try {
        const { error } = await supabase.auth.signOut({ scope: "local" });
        signOutWarning = Boolean(error);
      } catch {
        signOutWarning = true;
      }
      navigate("/", { replace: true, state: { accountDeleted: true, signOutWarning } });
    } catch (error) {
      setDeleteStatus({ error: accountAuthError(error), success: "" });
    } finally {
      if (!deleted) setDeleteBusy(false);
    }
  }

  async function updateNotificationSetting(key, value) {
    const previous = notificationSettings;
    const updated = { ...previous, [key]: value };
    setNotificationSettings(updated);
    setNotificationBusy(true);
    setNotificationStatus({ error: "", success: "" });
    try {
      const saved = await api("/settings/notifications", { method: "PATCH", body: updated });
      setNotificationSettings(saved);
      setNotificationStatus({ error: "", success: "Notification preferences saved." });
    } catch (error) {
      setNotificationSettings(previous);
      setNotificationStatus({ error: error.message, success: "" });
    } finally {
      setNotificationBusy(false);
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
          <p>Route suggestions may be inaccurate, and contributor badges reflect community activity and can change. Confirm important travel details and keep contributions accurate and respectful.</p>
          <p><Link to="/rules">Read the full Terms &amp; Conditions</Link></p>
        </section>

        {isAdmin && (
          <section className="card settings-section" aria-labelledby="admin-tools-heading">
            <h2 id="admin-tools-heading">Admin tools</h2>
            <div className="settings-admin-links">
              <Link to="/admin">Dashboard</Link>
              <Link to="/admin/reports">Reports</Link>
              <Link to="/admin/content">Content</Link>
              <Link to="/admin/users">Users</Link>
              <Link to="/admin/ai-usage">AI usage</Link>
              <Link to="/admin/transport-types">Transport types</Link>
            </div>
          </section>
        )}
        {isAdmin && <BadgeThresholdSettings />}

        <section className="card settings-section" aria-labelledby="notification-settings-heading">
          <h2 id="notification-settings-heading">Notifications</h2>
          <label className="check-row"><input id="notify-ratings" name="notify-ratings" type="checkbox" checked={notificationSettings.notify_ratings} disabled={notificationBusy} onChange={(event) => updateNotificationSetting("notify_ratings", event.target.checked)} /><span>Notify me when someone rates my route</span></label>
          <label className="check-row"><input id="notify-comments" name="notify-comments" type="checkbox" checked={notificationSettings.notify_comments} disabled={notificationBusy} onChange={(event) => updateNotificationSetting("notify_comments", event.target.checked)} /><span>Notify me when someone comments on my route</span></label>
          {notificationStatus.error && <p className="error" role="alert">{notificationStatus.error}</p>}
          {notificationStatus.success && <p className="success" role="status">{notificationStatus.success}</p>}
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
            <label className="field" htmlFor="new-email"><span>New Gmail address</span><input id="new-email" name="new-email" type="email" autoComplete="off" value={newEmail} onChange={(event) => setNewEmail(event.target.value)} required /></label>
            <PasswordField id="change-email-password" name="change-email-current-password" label="Current password" autoComplete="new-password" value={emailPassword} onChange={(event) => setEmailPassword(event.target.value)} />
            {emailStatus.error && <p className="error" role="alert">{emailStatus.error}</p>}
            {emailStatus.success && <p className="success" role="status">{emailStatus.success}</p>}
            {session?.user?.new_email && <p className="success" role="status">Waiting for confirmation of {session.user.new_email}. Check both inboxes to complete the change.</p>}
            <button className="btn-secondary" disabled={emailBusy || !newEmail.trim() || !emailPassword}>{emailBusy ? "Requesting..." : "Request email change"}</button>
          </form>
          <form className="settings-form" onSubmit={changePassword}>
            <PasswordField id="settings-current-password" name="change-current-password" label="Current password" autoComplete="new-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
            <PasswordField id="settings-new-password" name="new-password" label="New password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
            <PasswordRequirements password={password} username={profile?.username} email={session?.user?.email} />
            <PasswordField id="settings-confirm-password" name="retype-new-password" label="Retype new password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
            {confirmPassword && <p className={password === confirmPassword ? "success field-message" : "error field-message"} role="status">{password === confirmPassword ? "Passwords match." : "Passwords do not match."}</p>}
            {passwordStatus.error && <p className="error" role="alert">{passwordStatus.error}</p>}
            {passwordStatus.success && <p className="success" role="status">{passwordStatus.success}</p>}
            <button className="btn" disabled={passwordBusy || !validatePassword(password, { username: profile?.username, email: session?.user?.email }).valid || password !== confirmPassword || !currentPassword}>{passwordBusy ? "Updating..." : "Change password"}</button>
          </form>
        </section>

        <section className="card settings-section settings-delete-section" aria-labelledby="delete-account-heading">
          <h2 id="delete-account-heading">Delete account</h2>
          <p>Your profile, comments, ratings, verifications, saved routes, follows, notifications, and photos you uploaded will be removed.</p>
          <p>Your posted routes will stay available as <strong>Deleted user</strong> unless you choose to delete them too.</p>
          <form className="settings-form" onSubmit={deleteAccount}>
            <label className="check-row">
              <input id="delete-routes" name="delete-routes" type="checkbox" checked={deleteRoutes} disabled={deleteBusy} onChange={(event) => setDeleteRoutes(event.target.checked)} />
              <span>Also delete the routes I posted and their photos</span>
            </label>
            <label className="field" htmlFor="delete-confirm-username">
              <span>Type your username to confirm: {profile?.username}</span>
              <input id="delete-confirm-username" name="delete-confirm-username" autoComplete="off" value={deleteUsername} onChange={(event) => setDeleteUsername(event.target.value)} disabled={deleteBusy} required />
            </label>
            <PasswordField id="delete-account-password" name="delete-current-password" label="Current password" autoComplete="new-password" value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} />
            {deleteStatus.error && <p className="error" role="alert">{deleteStatus.error}</p>}
            <button className="btn danger" disabled={deleteBusy || deleteUsername !== profile?.username || !deletePassword}>
              {deleteBusy ? "Deleting account..." : "Delete account permanently"}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
