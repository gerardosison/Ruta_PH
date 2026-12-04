import { useEffect, useState } from "react";
import { api } from "./api";

const BADGE_LABELS = {
  contributor: "Contributor",
  trusted: "Trusted commuter",
  master: "Route Master",
};

let badgeInfoPromise;

function fetchBadgeInfo() {
  if (!badgeInfoPromise) {
    badgeInfoPromise = api("/badges").catch((error) => {
      badgeInfoPromise = undefined;
      throw error;
    });
  }
  return badgeInfoPromise;
}

export function useBadgeInfo(enabled = true) {
  const [state, setState] = useState({ info: null, error: "", loading: true });

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    fetchBadgeInfo()
      .then((info) => {
        if (!cancelled) setState({ info, error: "", loading: false });
      })
      .catch((error) => {
        if (!cancelled) setState({ info: null, error: error.message, loading: false });
      });
    return () => { cancelled = true; };
  }, [enabled]);

  return state;
}

export function badgeLabel(level) {
  return BADGE_LABELS[level] || null;
}
