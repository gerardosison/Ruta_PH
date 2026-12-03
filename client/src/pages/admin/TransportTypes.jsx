import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { EmptyState, LoadingState } from "../../components/StatusMessage";
import { Check, Pencil, Power, X } from "lucide-react";

export default function AdminTransportTypes() {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState(null);
  const [name, setName] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState("");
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

  async function saveName(type) {
    setBusy(true);
    setActionError("");
    try {
      await api(`/admin/transport-types/${type.id}`, {
        method: "PATCH",
        body: { name: editingName.trim() },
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
          <table className="admin-table">
            <thead>
              <tr>
                <th>Name</th>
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
                  <td><span className={`badge ${type.is_active ? "admin-status-active" : "status-outdated"}`}>{type.is_active ? "Active" : "Inactive"}</span></td>
                  <td>
                    <div className="admin-actions">
                      {editingId === type.id ? (
                        <>
                          <button
                            type="button"
                            disabled={busy || !editingName.trim()}
                            onClick={() => saveName(type)}
                          >
                            <Check size={16} strokeWidth={1.75} aria-hidden="true" /> Save name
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
                          onClick={() => {
                            setEditingId(type.id);
                            setEditingName(type.name);
                          }}
                        >
                          <Pencil size={16} strokeWidth={1.75} aria-hidden="true" /> Rename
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
