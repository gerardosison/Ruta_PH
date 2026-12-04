import { cloneElement, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ChevronUp, Grip } from "lucide-react";

const SHEET_STATES = ["peek", "half", "full"];
const SHEET_HEIGHTS = { peek: 124, half: 0.5, full: 0.9 };
const MOBILE_TAB_BAR_FALLBACK_HEIGHT = 64;

function heightFor(state) {
  if (state === "peek") return SHEET_HEIGHTS.peek;
  if (state === "full") return window.innerHeight * SHEET_HEIGHTS.full;
  const height = SHEET_HEIGHTS[state];
  return window.innerHeight * height;
}

export default function MapShell({ panel, map, panelLabel = "Route search and discoveries", sheetState = "peek", onSheetStateChange }) {
  const panelRef = useRef(null);
  const dragRef = useRef(null);
  const draggedRef = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [expandedSheetState, setExpandedSheetState] = useState(sheetState);
  const [mobile, setMobile] = useState(() => window.matchMedia("(max-width: 767px)").matches);
  const [mobileTabBarHeight, setMobileTabBarHeight] = useState(MOBILE_TAB_BAR_FALLBACK_HEIGHT);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = (event) => setMobile(event.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const tabBar = document.querySelector(".mobile-tab-bar");
    const updateHeight = () => {
      setMobileTabBarHeight(
        tabBar?.getBoundingClientRect().height || MOBILE_TAB_BAR_FALLBACK_HEIGHT
      );
    };
    const resizeObserver = tabBar ? new ResizeObserver(updateHeight) : null;
    if (resizeObserver) resizeObserver.observe(tabBar);
    window.addEventListener("resize", updateHeight);
    Promise.resolve().then(updateHeight);
    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener("resize", updateHeight);
    };
  }, []);

  const mapWithPadding = useMemo(() => {
    if (!map || typeof map !== "object" || !("props" in map) || !map.props.padding) return map;
    if (!mobile && !panelCollapsed) return map;
    return cloneElement(map, {
      padding: {
        ...map.props.padding,
        ...(mobile ? {
          bottom: panelCollapsed
            ? 24 + mobileTabBarHeight
            : heightFor(sheetState) + mobileTabBarHeight,
        } : {}),
        ...(!mobile && panelCollapsed ? { left: 24 } : {}),
      },
    });
  }, [map, mobile, mobileTabBarHeight, panelCollapsed, sheetState]);

  function onPointerDown(event) {
    if (!mobile || panelCollapsed) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { pointerId: event.pointerId, startY: event.clientY, startHeight: panelRef.current?.getBoundingClientRect().height || 124 };
    draggedRef.current = false;
    setDragging(true);
  }

  function onPointerMove(event) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !panelRef.current) return;
    const delta = drag.startY - event.clientY;
    if (Math.abs(delta) > 6) draggedRef.current = true;
    const nextHeight = Math.min(heightFor("full"), Math.max(SHEET_HEIGHTS.peek, drag.startHeight + delta));
    panelRef.current.style.setProperty("--sheet-height", `${nextHeight}px`);
    panelRef.current.closest(".map-shell")?.style.setProperty("--sheet-visible-height", `${nextHeight}px`);
  }

  function onPointerUp(event) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    if (!draggedRef.current) return;
    const height = panelRef.current?.getBoundingClientRect().height || 124;
    panelRef.current?.style.removeProperty("--sheet-height");
    panelRef.current?.closest(".map-shell")?.style.removeProperty("--sheet-visible-height");
    const nearest = SHEET_STATES.reduce((best, state) =>
      Math.abs(heightFor(state) - height) < Math.abs(heightFor(best) - height) ? state : best,
    SHEET_STATES[0]);
    onSheetStateChange?.(nearest);
  }

  function onHandleClick() {
    if (draggedRef.current) {
      draggedRef.current = false;
      return;
    }
    if (panelCollapsed) {
      setPanelCollapsed(false);
      onSheetStateChange?.(expandedSheetState);
      return;
    }
    if (!mobile || sheetState === "full") {
      setExpandedSheetState(sheetState);
      setPanelCollapsed(true);
      return;
    }
    const index = SHEET_STATES.indexOf(sheetState);
    onSheetStateChange?.(SHEET_STATES[(index + 1) % SHEET_STATES.length]);
  }

  return (
    <section className={`map-shell map-sheet-${sheetState}${panelCollapsed ? " map-panel-collapsed" : ""}`} aria-label="Route finder map">
      <div className="map-shell-canvas">{mapWithPadding}</div>
      <aside ref={panelRef} className={`map-shell-panel${dragging ? " dragging" : ""}${panelCollapsed ? " is-collapsed" : ""}`} aria-label={panelLabel}>
        <button
          type="button"
          className="map-sheet-handle"
          aria-label={panelCollapsed ? "Expand route search panel" : "Collapse or resize route search panel"}
          aria-expanded={!panelCollapsed}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onClick={onHandleClick}
        >
          {mobile && !panelCollapsed ? (
            <Grip size={18} strokeWidth={1.75} aria-hidden="true" />
          ) : panelCollapsed ? (
            mobile
              ? <ChevronUp size={18} strokeWidth={1.75} aria-hidden="true" />
              : <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
          ) : (
            mobile
              ? <Grip size={18} strokeWidth={1.75} aria-hidden="true" />
              : <ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" />
          )}
          <span className="sr-only">
            {mobile && !panelCollapsed
              ? "Tap to change panel height; at full height tap to collapse, or drag to resize"
              : panelCollapsed
                ? "Expand the route search panel"
                : "Collapse the route search panel"}
          </span>
        </button>
        {panel}
      </aside>
    </section>
  );
}
