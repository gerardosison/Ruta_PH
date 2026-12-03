
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { api, apiUpload } from "../lib/api";
import RouteResult from "../components/RouteResult";
import Feedback from "../components/Feedback";
import SaveButton from "../components/SaveButton";
import { EmptyState, LoadingState } from "../components/StatusMessage";

export default function RouteDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { profile } = useAuth();

  const [route, setRoute] = useState(null);
  const [error, setError] = useState("");
  const [file, setFile] = useState(null);
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);

  // Version used to trigger route data refresh
  const [version, setVersion] = useState(0);

  const load = () => setVersion((v) => v + 1);

  // Load route details
  useEffect(() => {
    let cancelled = false;

    api(`/routes/${id}`)
      .then((r) => {
        if (!cancelled) {
          setRoute(r);
          setError("");
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setError(e.message);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [id, version]);

  if (error) {
    return (
      <div className="page">
        <p className="error" role="alert">{error}</p>
      </div>
    );
  }

  if (!route) {
    return (
      <div className="page">
        <LoadingState>Loading route...</LoadingState>
      </div>
    );
  }

  const isAi = route.source === "ai";

  const canEdit =
    profile &&
    (profile.role === "admin" || route.author_id === profile.id);

  // Upload a route photo
  async function upload(e) {
    e.preventDefault();

    if (!file) return;

    setBusy(true);
    setError("");

    try {
      const fd = new FormData();

      fd.append("photo", file);
      fd.append("caption", caption);

      await apiUpload(`/routes/${id}/photos`, fd);

      setFile(null);
      setCaption("");
      e.target.reset();

      load();
    } catch (err) {
      setError(err.message);
    }

    setBusy(false);
  }

  // Delete a route photo
  async function removePhoto(photoId) {
    if (!window.confirm("Delete this photo?")) return;

    try {
      await api(`/routes/photos/${photoId}`, {
        method: "DELETE",
      });

      load();
    } catch (err) {
      setError(err.message);
    }
  }

  // Delete the entire route
  async function removeRoute() {
    if (!window.confirm("Delete this route for good?")) return;

    try {
      await api(`/routes/${id}`, {
        method: "DELETE",
      });

      nav("/routes");
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="page">
      <RouteResult
        route={route}
        polyline={route.polyline}
        mode={route.path_mode}
      />
      {route.author?.username && (
        <p>
          Posted by{" "}
          <Link to={`/u/${route.author.username}`}>{route.author.username}</Link>
        </p>
      )}

      {route.notes && <p>{route.notes}</p>}

      <div className="row">
        <SaveButton routeId={route.id} />
        
        {profile && isAi && (
          <Link className="btn" to={`/routes/new?from=${route.id}`}>
            Correct this route
          </Link>
        )}

        {canEdit && !isAi && (
          <Link className="btn" to={`/routes/${route.id}/edit`}>
            Edit
          </Link>
        )}

        {canEdit && (
          <button type="button" className="danger" onClick={removeRoute}>
            Delete
          </button>
        )}
      </div>

      <h3>Photos</h3>

      {route.route_photos.length === 0 && <EmptyState>No photos yet.</EmptyState>}

      <div className="photo-grid">
        {route.route_photos.map((p) => (
          <figure key={p.id}>
            <img
              src={p.image_url}
              alt={p.caption || "Route photo"}
            />

            {p.caption && <figcaption>{p.caption}</figcaption>}

            {profile &&
              (profile.role === "admin" ||
                p.uploader_id === profile.id) && (
                <button
                  type="button"
                  className="link"
                  onClick={() => removePhoto(p.id)}
                >
                  Delete
                </button>
              )}
          </figure>
        ))}
      </div>

      {profile ? (
        <form onSubmit={upload} className="upload-form" aria-label="Add a route photo">
          <input
            aria-label="Choose a route photo"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setFile(e.target.files[0])}
          />

          <input
            aria-label="Photo caption"
            placeholder="Caption (landmark, terminal, boarding point)"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
          />

          <button type="submit" disabled={busy || !file}>
            {busy ? "Uploading..." : "Add photo"}
          </button>
        </form>
      ) : (
        <p>
          <Link to="/login">Log in</Link> to add photos.
        </p>
      )}

      <Feedback route={route} onChange={load} />
    </div>
  );
}
