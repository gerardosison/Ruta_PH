import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { EmptyState, LoadingState } from "../../components/StatusMessage";
import { Check, Pencil, Power, X } from "lucide-react";
import { DEFAULT_LINE_COLOR, getTypeColor } from "../../lib/transportColors";

const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

function contrastAgainstWhite(hex) {
  const channels = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const luminance = channels
    .map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
    .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
  return 1.05 / (luminance + 0.05);
}

export default function AdminTransportTypes() {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState(null);
  const [name, setName] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState("");
  const [editingColor, setEditingColor] = useState(DEFAULT_LINE_COLOR);
  const [editingSnapToRoads, setEditingSnapToRoads] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    let cancelled = false;
    api("/admin/transport-types")
      .then((types) => {
        if (!cancelled) setResult({ version, types, error: "" });
      })
      .catch((error) => {
        if (!cancelled) setResult({ version, types: [], error: error.message });
      });

    return () => {
      cancelled = true;
    };
  }, [version]);

  async function submitNewType(event) {
    event.preventDefault();
    setBusy(true);
    setActionError("");
    try {
      await api("/admin/transport-types", {
        method: "POST",
        body: { name: name.trim() },
      });
      setName("");
      setVersion((current) => current + 1);
    } catch (error) {
      setActionError(error.message);
    } finally {
      setBusy(false);
    }
  }

  function startEditing(type) {
    setEditingId(type.id);
    setEditingName(type.name);
    setEditingColor(getTypeColor(type));
    setEditingSnapToRoads(type.snap_to_roads === true);
  }

  async function saveType(type) {
    setBusy(true);
    setActionError("");
    try {
      await api(`/admin/transport-types/${type.id}`, {
        method: "PATCH",
        body: {
          name: editingName.trim(),
          color: editingColor,
          snap_to_roads: editingSnapToRoads,
        },
      });
      setEditingId(null);
      setVersion((current) => current + 1);
    } catch (error) {
      setActionError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(type) {
    if (
      type.is_active &&
      !window.confirm(
        `Deactivate ${type.name}? Existing routes will continue to show this type.`
      )
    ) {
      return;
    }
    setBusy(true);
    setActionError("");
    try {
      await api(`/admin/transport-types/${type.id}`, {
        method: "PATCH",
        body: { is_active: !type.is_active },
      });
      setVersion((current) => current + 1);
    } catch (error) {
      setActionError(error.message);
    } finally {
      setBusy(false);
    }
  }

  const current = result?.version === version ? result : null;

  return (
    <section>
      <h2>Transport types</h2>
      <form className="row admin-toolbar" onSubmit={submitNewType}>
        <input
          aria-label="New transport type"
          placeholder="New transport type"
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
        />
        <button type="submit" disabled={busy || !name.trim()}>
          Add type
        </button>
      </form>
      {actionError && <p className="error" role="alert">{actionError}</p>}
      {!current && <LoadingState>Loading transport types...</LoadingState>}
      {current?.error && <p className="error" role="alert">{current.error}</p>}
      {current && !current.error && current.types.length === 0 && (
        <EmptyState>No transport types found.</EmptyState>
      )}
      {current && !current.error && current.types.length > 0 && (
        <div className="admin-table-wrap">
          <table className="admin-table admin-transport-types-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Color and defaults</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {current.types.map((type) => (
                <tr key={type.id}>
                  <td>
                    {editingId === type.id ? (
                      <input
                        aria-label={`Rename ${type.name}`}
                        value={editingName}
                        onChange={(event) => setEditingName(event.target.value)}
                      />
                    ) : (
                      type.name
                    )}
                  </td>
                  <td>
                    {editingId === type.id ? (
                      <div className="admin-transport-type-editor">
                        <div className="admin-transport-color-fields">
                          <input
                            type="color"
                            aria-label={`Choose ${type.name} line color`}
                            value={HEX_COLOR_PATTERN.test(editingColor) ? editingColor : DEFAULT_LINE_COLOR}
                            onChange={(event) => setEditingColor(event.target.value)}
                          />
                          <input
                            type="text"
                            aria-label={`${type.name} color hex`}
                            value={editingColor}
                            maxLength={7}
                            pattern="^#[0-9a-fA-F]{6}$"
                            placeholder="#RRGGBB"
                            aria-invalid={!HEX_COLOR_PATTERN.test(editingColor)}
                            onChange={(event) => setEditingColor(event.target.value)}
                          />
                          <span className="admin-transport-preview" style={{ "--vehicle-line-color": HEX_COLOR_PATTERN.test(editingColor) ? editingColor : DEFAULT_LINE_COLOR }}>
                            <i aria-hidden="true" />
                            Preview
                          </span>
                        </div>
                        {!HEX_COLOR_PATTERN.test(editingColor) && (
                          <p className="admin-color-warning admin-color-invalid" role="alert">
                            Enter a color in #RRGGBB format.
                          </p>
                        )}
                        {HEX_COLOR_PATTERN.test(editingColor) && contrastAgainstWhite(editingColor) < 3 && (
                          <p className="admin-color-warning" role="status">
                            Low contrast on white backgrounds (under 3:1).
                          </p>
                        )}
                        <label className="check-row admin-snap-default">
                          <input
                            type="checkbox"
                            checked={editingSnapToRoads}
                            onChange={(event) => setEditingSnapToRoads(event.target.checked)}
                          />
                          <span>Snap to roads by default</span>
                        </label>
                      </div>
                    ) : (
                      <div className="admin-transport-type-summary">
                        <span className="admin-transport-preview" style={{ "--vehicle-line-color": getTypeColor(type) }}>
                          <i aria-hidden="true" />
                          {type.name}
                        </span>
                        <small>{type.snap_to_roads ? "Snap to roads by default" : "Straight line by default"}</small>
                      </div>
                    )}
                  </td>
                  <td><span className={`badge ${type.is_active ? "admin-status-active" : "status-outdated"}`}>{type.is_active ? "Active" : "Inactive"}</span></td>
                  <td>
                    <div className="admin-actions">
                      {editingId === type.id ? (
                        <>
                          <button
                            type="button"
                            disabled={busy || !editingName.trim() || !HEX_COLOR_PATTERN.test(editingColor)}
                            onClick={() => saveType(type)}
                          >
                            <Check size={16} strokeWidth={1.75} aria-hidden="true" /> Save changes
                          </button>
                          <button
                            type="button"
                            className="admin-action-button"
                            disabled={busy}
                            onClick={() => setEditingId(null)}
                          >
                            <X size={16} strokeWidth={1.75} aria-hidden="true" /> Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="admin-action-button"
                          disabled={busy}
                          onClick={() => startEditing(type)}
                        >
                          <Pencil size={16} strokeWidth={1.75} aria-hidden="true" /> Edit
                        </button>
                      )}
                      <button
                        type="button"
                        className={type.is_active ? "danger" : "secondary"}
                        disabled={busy}
                        onClick={() => toggleActive(type)}
                      >
                        <Power size={16} strokeWidth={1.75} aria-hidden="true" /> {type.is_active ? "Deactivate" : "Activate"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
