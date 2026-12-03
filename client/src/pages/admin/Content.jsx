import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../lib/api";
import { EmptyState, LoadingState } from "../../components/StatusMessage";
import { Eye, EyeOff, Pencil, Trash2 } from "lucide-react";

const tabs = [
  ["routes", "Routes"],
  ["comments", "Comments"],
  ["photos", "Photos"],
];

function matchesSearch(item, tab, query) {
  if (!query || tab === "routes") return true;
  const searchable =
    tab === "comments"
      ? `${item.body || ""} ${item.author?.username || ""}`
      : `${item.caption || ""} ${item.image_url || ""}`;
  return searchable.toLowerCase().includes(query.toLowerCase());
}

export default function AdminContent() {
  const [tab, setTab] = useState("routes");
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [hidden, setHidden] = useState("");
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState(null);
  const [busyId, setBusyId] = useState("");
  const [actionError, setActionError] = useState("");

  const requestKey = `${tab}|${appliedSearch}|${hidden}|${version}`;

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    if (tab === "routes" && appliedSearch) params.set("q", appliedSearch);
    if (hidden) params.set("hidden", hidden);
    const query = params.toString();

    api(`/admin/${tab}${query ? `?${query}` : ""}`)
      .then((items) => {
        if (!cancelled) setResult({ requestKey, items, error: "" });
      })
      .catch((error) => {
        if (!cancelled) setResult({ requestKey, items: [], error: error.message });
      });

    return () => {
      cancelled = true;
    };
  }, [tab, appliedSearch, hidden, version, requestKey]);

  async function setContentHidden(item) {
    const nextHidden = !item.is_hidden;
    const typeLabel =
      tab === "routes" ? "route" : tab === "comments" ? "comment" : "photo";
    if (
      nextHidden &&
      !window.confirm(`Hide this ${typeLabel}?`)
    ) {
      return;
    }
    setBusyId(item.id);
    setActionError("");
    try {
      await api(`/admin/${tab}/${item.id}/hidden`, {
        method: "PATCH",
        body: { hidden: nextHidden },
      });
      setVersion((current) => current + 1);
    } catch (error) {
      setActionError(error.message);
    } finally {
      setBusyId("");
    }
  }

  async function deleteContent(item) {
    const typeLabel = tab === "routes" ? "route" : tab === "comments" ? "comment" : "photo";
    if (!window.confirm(`Permanently delete this ${typeLabel}?`)) return;

    const path =
      tab === "routes"
        ? `/routes/${item.id}`
        : tab === "comments"
          ? `/routes/comments/${item.id}`
          : `/routes/photos/${item.id}`;
    setBusyId(item.id);
    setActionError("");
    try {
      await api(path, { method: "DELETE" });
      setVersion((current) => current + 1);
    } catch (error) {
      setActionError(error.message);
    } finally {
      setBusyId("");
    }
  }

  function submitSearch(event) {
    event.preventDefault();
    setAppliedSearch(search.trim());
  }

  const current = result?.requestKey === requestKey ? result : null;
  const items = (current?.items || []).filter((item) =>
    matchesSearch(item, tab, appliedSearch)
  );

  return (
    <section>
      <h2>Content moderation</h2>
      <div className="segmented admin-segmented" role="tablist" aria-label="Content type">
        {tabs.map(([value, label]) => (
          <button
            type="button"
            className={`segment-button${tab === value ? " on" : ""}`}
            key={value}
            onClick={() => setTab(value)}
            role="tab"
            aria-selected={tab === value}
          >
            {label}
          </button>
        ))}
      </div>

      <form className="row admin-toolbar" onSubmit={submitSearch}>
        <input
          aria-label="Search content"
          placeholder={`Search ${tab}`}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <button type="submit">Search</button>
        <select
          aria-label="Visibility"
          value={hidden}
          onChange={(event) => setHidden(event.target.value)}
        >
          <option value="">All visibility</option>
          <option value="false">Visible</option>
          <option value="true">Hidden</option>
        </select>
      </form>

      {actionError && <p className="error" role="alert">{actionError}</p>}
      {!current && <LoadingState>Loading content...</LoadingState>}
      {current?.error && <p className="error" role="alert">{current.error}</p>}
      {current && !current.error && items.length === 0 && (
        <EmptyState>No matching {tab} found.</EmptyState>
      )}
      {current && !current.error && items.length > 0 && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              {tab === "routes" && (
                <tr>
                  <th>Route</th>
                  <th>Source</th>
                  <th>Visibility</th>
                  <th>Actions</th>
                </tr>
              )}
              {tab === "comments" && (
                <tr>
                  <th>Comment</th>
                  <th>Author</th>
                  <th>Route</th>
                  <th>Visibility</th>
                  <th>Actions</th>
                </tr>
              )}
              {tab === "photos" && (
                <tr>
                  <th>Photo</th>
                  <th>Caption</th>
                  <th>Route</th>
                  <th>Visibility</th>
                  <th>Actions</th>
                </tr>
              )}
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  {tab === "routes" && (
                    <>
                      <td>
                        <Link to={`/routes/${item.id}`}>{item.title}</Link>
                        <small className="admin-subtext">
                          {item.origin_name} → {item.destination_name}
                        </small>
                      </td>
                      <td><span className={`badge ${item.source === "ai" ? "ai" : "status-verified"}`}>{item.source}</span></td>
                      <td><span className={`badge ${item.is_hidden ? "status-outdated" : "status-verified"}`}>{item.is_hidden ? "Hidden" : "Visible"}</span></td>
                      <td>
                        <div className="admin-actions">
                          {item.source === "community" && (
                            <Link to={`/routes/${item.id}/edit`}><Pencil size={16} strokeWidth={1.75} aria-hidden="true" /> Edit</Link>
                          )}
                          <button
                            type="button"
                            className="admin-action-button"
                            disabled={Boolean(busyId)}
                            onClick={() => setContentHidden(item)}
                          >
                            {item.is_hidden ? <><Eye size={16} strokeWidth={1.75} aria-hidden="true" /> Unhide</> : <><EyeOff size={16} strokeWidth={1.75} aria-hidden="true" /> Hide</>}
                          </button>
                          <button
                            type="button"
                            className="danger-outline"
                            disabled={Boolean(busyId)}
                            onClick={() => deleteContent(item)}
                          >
                            <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" /> Delete
                          </button>
                        </div>
                      </td>
                    </>
                  )}
                  {tab === "comments" && (
                    <>
                      <td className="admin-content-text">{item.body}</td>
                      <td>{item.author?.username || "Unknown"}</td>
                      <td><Link to={`/routes/${item.route_id}`}>View route</Link></td>
                      <td><span className={`badge ${item.is_hidden ? "status-outdated" : "status-verified"}`}>{item.is_hidden ? "Hidden" : "Visible"}</span></td>
                      <td>
                        <div className="admin-actions">
                          <button
                            type="button"
                            className="admin-action-button"
                            disabled={Boolean(busyId)}
                            onClick={() => setContentHidden(item)}
                          >
                            {item.is_hidden ? <><Eye size={16} strokeWidth={1.75} aria-hidden="true" /> Unhide</> : <><EyeOff size={16} strokeWidth={1.75} aria-hidden="true" /> Hide</>}
                          </button>
                          <button
                            type="button"
                            className="danger-outline"
                            disabled={Boolean(busyId)}
                            onClick={() => deleteContent(item)}
                          >
                            <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" /> Delete
                          </button>
                        </div>
                      </td>
                    </>
                  )}
                  {tab === "photos" && (
                    <>
                      <td>
                        <a href={item.image_url} target="_blank" rel="noreferrer">
                          <img
                            className="admin-photo-thumb"
                            src={item.image_url}
                            alt={item.caption || "Route photo"}
                          />
                        </a>
                      </td>
                      <td>{item.caption || "—"}</td>
                      <td><Link to={`/routes/${item.route_id}`}>View route</Link></td>
                      <td><span className={`badge ${item.is_hidden ? "status-outdated" : "status-verified"}`}>{item.is_hidden ? "Hidden" : "Visible"}</span></td>
                      <td>
                        <div className="admin-actions">
                          <button
                            type="button"
                            className="admin-action-button"
                            disabled={Boolean(busyId)}
                            onClick={() => setContentHidden(item)}
                          >
                            {item.is_hidden ? <><Eye size={16} strokeWidth={1.75} aria-hidden="true" /> Unhide</> : <><EyeOff size={16} strokeWidth={1.75} aria-hidden="true" /> Hide</>}
                          </button>
                          <button
                            type="button"
                            className="danger-outline"
                            disabled={Boolean(busyId)}
                            onClick={() => deleteContent(item)}
                          >
                            <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" /> Delete
                          </button>
                        </div>
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
