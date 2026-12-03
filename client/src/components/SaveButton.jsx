import { useEffect, useState } from "react";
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
    <button type="button" onClick={toggle} disabled={saved === null}>
      {saved ? "★ Saved" : "☆ Save route"}
    </button>
  );
}