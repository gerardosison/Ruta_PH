export function LoadingState({ children = "Loading..." }) {
  return (
    <p className="status-message loading-state" role="status" aria-live="polite">
      {children}
    </p>
  );
}

export function EmptyState({ children }) {
  return <p className="status-message empty-state">{children}</p>;
}
