import { useEffect, useState } from "react";
import { Bookmark } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";

export default function SaveButton({ routeId }) {
  const { profile } = useAuth();
  const userId = profile?.id;
  const [saved, setSaved] = useState(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    api(`/routes/${routeId}/save-status`)
      .then((r) => { if (!cancelled) setSaved(r.saved); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [routeId, userId]);

  if (!userId) return null;

  async function toggle() {
    try {
      await api(`/routes/${routeId}/save`, { method: saved ? "DELETE" : "PUT" });
      setSaved(!saved);
    } catch (e) {
      window.alert(e.message);
    }
  }

  return (
    <button
      type="button"
      className={`save-toggle${saved ? " saved" : ""}`}
      onClick={toggle}
      disabled={saved === null}
      aria-pressed={Boolean(saved)}
    >
      <Bookmark size={18} strokeWidth={1.75} fill={saved ? "currentColor" : "none"} aria-hidden="true" />
      <span>{saved ? "Saved" : "Save"}</span>
    </button>
  );
}
