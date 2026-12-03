
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { api, apiUpload } from "../lib/api";
import MapView from "../components/MapView";
import Feedback from "../components/Feedback";
import { verificationStatus } from "../lib/status";
import SaveButton from "../components/SaveButton";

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
        <p className="error">{error}</p>
      </div>
    );
  }

  if (!route) {
    return (
      <div className="page">
        <p>Loading...</p>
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

  const status = verificationStatus(route);

  return (
    <div className="page">
      <span className={`badge ${isAi ? "ai" : ""}`}>
        {isAi ? "AI-suggested (unverified)" : "Community route"}
      </span>

      <span className={`badge status-${status.key}`}>
        {status.label}
      </span>

      <h2>{route.title}</h2>

      <p>
        {route.origin_name} → {route.destination_name}
      </p>

      <small>
        ₱{route.total_fare ?? "?"} · {route.total_minutes ?? "?"} min
        {route.author?.username && (
          <> · posted by <Link to={`/u/${route.author.username}`}>{route.author.username}</Link></>
        )}

      </small>

      <MapView
        key={route.id}
        origin={route.origin_name}
        destination={route.destination_name}
      />

      {route.notes && <p>{route.notes}</p>}

      <h3>Steps</h3>

      <ol>
        {route.route_steps.map((s) => (
          <li key={s.id}>
            <b>{s.transport_type?.name || "Vehicle not set"}</b>:{" "}
            {s.board_at} → {s.alight_at}

            {s.fare != null && ` · ₱${s.fare}`}
            {s.minutes != null && ` · ${s.minutes} min`}

            {s.landmark && (
              <>
                <br />
                <small>Landmark: {s.landmark}</small>
              </>
            )}

            {s.instructions && (
              <>
                <br />
                <small>{s.instructions}</small>
              </>
            )}

            {s.source !== "user" && (
              <>
                <br />
                <small>
                  Source:{" "}
                  {s.source === "google_maps"
                    ? "Google Maps"
                    : "AI knowledge"}

                  {s.confidence && ` (${s.confidence} confidence)`}
                </small>
              </>
            )}
          </li>
        ))}
      </ol>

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
          <button className="danger" onClick={removeRoute}>
            Delete
          </button>
        )}
      </div>

      <h3>Photos</h3>

      {route.route_photos.length === 0 && <p>No photos yet.</p>}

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
        <form onSubmit={upload} className="upload-form">
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setFile(e.target.files[0])}
          />

          <input
            placeholder="Caption (landmark, terminal, boarding point)"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
          />

          <button disabled={busy || !file}>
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
