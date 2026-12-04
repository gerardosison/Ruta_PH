import { useId } from "react";
import { Sprout, Star, Trophy } from "lucide-react";
import { badgeLabel, useBadgeInfo } from "../lib/badges";

const BADGE_ICONS = {
  contributor: Sprout,
  trusted: Star,
  master: Trophy,
};

export default function ContributorBadge({ level, size = "sm", showLabel = false }) {
  const tooltipId = useId();
  const { info } = useBadgeInfo(Boolean(level));
  const label = badgeLabel(level);
  const Icon = BADGE_ICONS[level];
  if (!label || !Icon) return null;

  const requirements = info?.tiers?.find((tier) => tier.id === level)?.requirements
    ?.map((requirement) => requirement.text)
    .filter(Boolean);
  const tooltip = requirements?.length
    ? `${label}: ${requirements.join(", ")}. Not an identity check.`
    : label;

  return (
    <span
      className={`contributor-badge contributor-badge-${level} contributor-badge-${size}${showLabel ? " contributor-badge-label" : ""}`}
      tabIndex={0}
      aria-label={`${label} badge`}
      aria-describedby={tooltipId}
    >
      <Icon
        size={size === "md" ? 18 : 14}
        strokeWidth={1.9}
        fill={level === "trusted" ? "currentColor" : "none"}
        aria-hidden="true"
      />
      {showLabel && <span>{label}</span>}
      <span className="contributor-badge-tooltip" id={tooltipId} role="tooltip">
        {tooltip}
      </span>
    </span>
  );
}
