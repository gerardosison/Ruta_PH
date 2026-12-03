export default function MapShell({ panel, map, panelLabel = "Route search and discoveries" }) {
  return (
    <section className="map-shell" aria-label="Route finder map">
      <div className="map-shell-canvas">{map}</div>
      <aside className="map-shell-panel" aria-label={panelLabel}>
        {panel}
      </aside>
    </section>
  );
}
