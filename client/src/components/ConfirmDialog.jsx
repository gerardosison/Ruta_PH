import { useEffect, useRef } from "react";

const FOCUSABLE_SELECTOR = "button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex='-1'])";

export default function ConfirmDialog({
  open,
  title,
  message,
  error,
  cancelLabel = "Cancel",
  confirmLabel = "Confirm",
  busyLabel = "Logging out...",
  busy = false,
  returnFocusRef,
  onCancel,
  onConfirm,
}) {
  const dialogRef = useRef(null);
  const cancelButtonRef = useRef(null);
  const onCancelRef = useRef(onCancel);
  const busyRef = useRef(busy);

  useEffect(() => {
    onCancelRef.current = onCancel;
    busyRef.current = busy;
  }, [busy, onCancel]);

  useEffect(() => {
    if (!open) return undefined;

    const previousFocus = returnFocusRef?.current ||
      (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event) {
      if (event.key === "Escape" && !busyRef.current) {
        event.preventDefault();
        onCancelRef.current?.();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;

      const focusable = [...dialogRef.current.querySelectorAll(FOCUSABLE_SELECTOR)]
        .filter((element) => element.getClientRects().length > 0);
      if (!focusable.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!dialogRef.current.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    Promise.resolve().then(() => cancelButtonRef.current?.focus());
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [open, returnFocusRef]);

  if (!open) return null;

  function closeFromBackdrop(event) {
    if (event.target === event.currentTarget && !busyRef.current) {
      onCancelRef.current?.();
    }
  }

  return (
    <div className="confirm-dialog-backdrop" onClick={closeFromBackdrop}>
      <section
        ref={dialogRef}
        className="confirm-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-message"
      >
        <h2 id="confirm-dialog-title">{title}</h2>
        <p id="confirm-dialog-message">{message}</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="confirm-dialog-actions">
          <button ref={cancelButtonRef} type="button" className="btn-secondary" disabled={busy} onClick={() => onCancelRef.current?.()}>
            {cancelLabel}
          </button>
          <button type="button" className="btn danger" disabled={busy} aria-busy={busy} onClick={onConfirm}>
            {busy ? busyLabel : confirmLabel}
          </button>
        </div>
      </section>
    </div>
  );
}
