import { useState } from "react";

export default function Avatar({
  src,
  name = "User",
  alt = "",
  className = "avatar",
  fallbackClassName,
}) {
  const [failedSrc, setFailedSrc] = useState(null);
  const displayName = String(name || "User").trim() || "User";
  const initial = [...displayName][0]?.toLocaleUpperCase() || "?";

  if (src && failedSrc !== src) {
    return (
      <img
        className={className}
        src={src}
        alt={alt}
        onError={() => setFailedSrc(src)}
      />
    );
  }

  return (
    <span
      className={fallbackClassName || `${className} avatar-fallback`}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : "true"}
    >
      {initial}
    </span>
  );
}
