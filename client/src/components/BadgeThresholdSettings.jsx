import { useEffect, useState } from "react";
import { api } from "../lib/api";
import ConfirmDialog from "./ConfirmDialog";
import { LoadingState } from "./StatusMessage";

const TIER_ORDER = ["contributor", "trusted", "master"];
const TIER_LABELS = {
  contributor: "Contributor",
  trusted: "Trusted commuter",
  master: "Route Master",
};
const DEFAULT_THRESHOLDS = {
  contributor: {
    routes: 3,
    verified_routes: 0,
    min_ratings: 0,
    avg_rating: 0,
    max_upheld: 2,
    min_account_days: 0,
  },
  trusted: {
    routes: 8,
    verified_routes: 3,
    min_ratings: 5,
    avg_rating: 4,
    max_upheld: 1,
    min_account_days: 14,
  },
  master: {
    routes: 25,
    verified_routes: 10,
    min_ratings: 20,
    avg_rating: 4.2,
    max_upheld: 0,
    min_account_days: 30,
  },
};
const FIELDS = [
  { key: "routes", label: "Routes posted", helper: "Minimum community routes authored." },
  { key: "verified_routes", label: "Community-verified routes", helper: "Routes meeting the community verification rule." },
  { key: "min_ratings", label: "Minimum ratings", helper: "Ratings required before the average is evaluated." },
  { key: "avg_rating", label: "Average rating", helper: "Minimum average rating from the required ratings." },
  { key: "max_upheld", label: "Maximum upheld reports", helper: "Resolved reports count as upheld." },
  { key: "min_account_days", label: "Account age (days)", helper: "Minimum account age in days." },
];

function cloneDefaults() {
  return Object.fromEntries(
    TIER_ORDER.map((tier) => [tier, { ...DEFAULT_THRESHOLDS[tier] }])
  );
}

function validateThresholds(thresholds) {
  for (const tier of TIER_ORDER) {
    const values = thresholds[tier];
    for (const field of FIELDS) {
      const value = values[field.key];
      if (field.key === "avg_rating") {
        if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 5) {
          return `${TIER_LABELS[tier]} average rating must be from 0 to 5.`;
        }
      } else if (!Number.isSafeInteger(value) || value < 0) {
        return `${TIER_LABELS[tier]} ${field.label.toLowerCase()} must be a non-negative integer.`;
      }
    }
  }

  for (let index = 1; index < TIER_ORDER.length; index += 1) {
    const previousTier = TIER_ORDER[index - 1];
    const currentTier = TIER_ORDER[index];
    const previous = thresholds[previousTier];
    const current = thresholds[currentTier];
    for (const key of ["routes", "verified_routes", "min_ratings", "avg_rating", "min_account_days"]) {
      if (current[key] < previous[key]) {
        return `${TIER_LABELS[currentTier]} ${key.replaceAll("_", " ")} must not be lower than ${TIER_LABELS[previousTier]}.`;
      }
    }
    if (current.max_upheld > previous.max_upheld) {
      return `${TIER_LABELS[currentTier]} maximum upheld reports must not exceed ${TIER_LABELS[previousTier]}.`;
    }
  }
  return "";
}

function formatUpdatedAt(value) {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? date.toLocaleString() : "an unknown date";
}

export default function BadgeThresholdSettings() {
  const [version, setVersion] = useState(0);
  const [settings, setSettings] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [formError, setFormError] = useState("");
  const [status, setStatus] = useState("");
  const [dialog, setDialog] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve()
      .then(() => api("/admin/badges"))
      .then((data) => {
        if (!cancelled) {
          setSettings(data);
          setLoadError("");
        }
      })
      .catch((error) => {
        if (!cancelled) setLoadError(error.message);
      });
    return () => { cancelled = true; };
  }, [version]);

  function updateThreshold(tier, key, value) {
    setSettings((current) => ({
      ...current,
      thresholds: {
        ...current.thresholds,
        [tier]: { ...current.thresholds[tier], [key]: value },
      },
    }));
    setFormError("");
    setStatus("");
  }

  function requestSave() {
    const validationError = validateThresholds(settings.thresholds);
    if (validationError) {
      setFormError(validationError);
      return;
    }
    setDialogError("");
    setDialog("save");
  }

  function requestRecalculate() {
    setDialogError("");
    setDialog("recalculate");
  }

  async function confirmAction() {
    if (busy) return;
    setBusy(true);
    setDialogError("");
    setFormError("");
    setStatus("");
    try {
      if (dialog === "save") {
        const data = await api("/admin/badges", {
          method: "PATCH",
          body: { thresholds: settings.thresholds },
        });
        setSettings(data);
        setStatus("Thresholds saved and badge levels recalculated.");
      } else {
        await api("/admin/badges/recalculate", { method: "POST" });
        setStatus("All badge levels were recalculated.");
      }
      setDialog("");
    } catch (error) {
      setDialogError(error.message);
    } finally {
      setBusy(false);
    }
  }

  function resetDefaults() {
    if (!settings) return;
    setSettings({ ...settings, thresholds: cloneDefaults() });
    setFormError("");
    setStatus("Default values loaded. Save to apply them.");
  }

  if (!settings && loadError) {
    return (
      <section className="card settings-section" aria-labelledby="badge-threshold-heading">
        <h2 id="badge-threshold-heading">Contributor badge thresholds</h2>
        <p className="error" role="alert">{loadError}</p>
        <button type="button" className="btn-secondary" onClick={() => setVersion((current) => current + 1)}>Try again</button>
      </section>
    );
  }
  if (!settings) {
    return (
      <section className="card settings-section" aria-labelledby="badge-threshold-heading" aria-busy="true">
        <h2 id="badge-threshold-heading">Contributor badge thresholds</h2>
        <LoadingState>Loading badge thresholds…</LoadingState>
      </section>
    );
  }

  const dialogTitle = dialog === "save" ? "Save badge thresholds?" : "Recalculate badge levels?";
  const dialogMessage = dialog === "save"
    ? "Badge levels will change for everyone immediately. Users whose level changes may receive notifications."
    : "Recalculate all contributor badge levels now? Users whose level changes may receive notifications.";

  return (
    <>
      <section className="card settings-section" aria-labelledby="badge-threshold-heading">
        <h2 id="badge-threshold-heading">Contributor badge thresholds</h2>
        <div className="badge-threshold-form">
          {TIER_ORDER.map((tier) => (
            <fieldset className="badge-threshold-tier" key={tier}>
              <legend>{TIER_LABELS[tier]}</legend>
              {FIELDS.map((field) => {
                const id = `badge-threshold-${tier}-${field.key}`;
                return (
                  <label className="field" htmlFor={id} key={field.key}>
                    <span>{field.label}</span>
                    <input
                      id={id}
                      type="number"
                      min="0"
                      max={field.key === "avg_rating" ? "5" : undefined}
                      step={field.key === "avg_rating" ? "any" : "1"}
                      value={settings.thresholds[tier][field.key]}
                      onChange={(event) => {
                        const value = event.target.value === "" ? "" : Number(event.target.value);
                        updateThreshold(tier, field.key, value);
                      }}
                    />
                    <small>{field.helper}</small>
                  </label>
                );
              })}
            </fieldset>
          ))}
          {formError && <p className="error" role="alert">{formError}</p>}
          {status && <p className="success" role="status">{status}</p>}
          <p className="badge-threshold-updated">
            Last updated by {settings.updated_by || "an admin"} on {formatUpdatedAt(settings.updated_at)}.
          </p>
          <div className="badge-threshold-actions">
            <button type="button" className="btn" disabled={busy} onClick={requestSave}>Save and recalculate</button>
            <button type="button" className="btn-ghost" disabled={busy} onClick={requestRecalculate}>Recalculate all</button>
            <button type="button" className="btn-secondary" disabled={busy} onClick={resetDefaults}>Reset to defaults</button>
          </div>
        </div>
      </section>
      <ConfirmDialog
        open={Boolean(dialog)}
        title={dialogTitle}
        message={dialogMessage}
        error={dialogError}
        confirmLabel={dialog === "save" ? "Save and recalculate" : "Recalculate all"}
        busyLabel={dialog === "save" ? "Saving…" : "Recalculating…"}
        busy={busy}
        onCancel={() => { if (!busy) setDialog(""); }}
        onConfirm={confirmAction}
      />
    </>
  );
}
