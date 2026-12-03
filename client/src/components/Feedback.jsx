
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import { EmptyState, LoadingState } from "./StatusMessage";

const MARKERS = [
  { value: "verified", label: "Verified" },
  { value: "still_accurate", label: "Still accurate" },
  { value: "outdated", label: "Outdated" },
];

export default function Feedback({ route, onChange }) {
  const { profile } = useAuth();

  const [comments, setComments] = useState([]);
  const [commentsLoaded, setCommentsLoaded] = useState(false);
  const [mine, setMine] = useState({ stars: null, status: null });
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [version, setVersion] = useState(0);

  const isOwner = profile && route.author_id === profile.id;
  const userId = profile?.id;

  // Trigger a fresh data request
  const reload = () => setVersion((v) => v + 1);

  // Load comments and the current user's feedback
  useEffect(() => {
    let cancelled = false;

    Promise.all([
      api(`/routes/${route.id}/comments`),
      userId
        ? api(`/routes/${route.id}/my-feedback`)
        : Promise.resolve(null),
    ])
      .then(([c, m]) => {
        if (cancelled) return;

        setComments(c);
        setCommentsLoaded(true);
        setError("");

        if (m) {
          setMine(m);
        } else {
          setMine({ stars: null, status: null });
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setError(e.message);
          setCommentsLoaded(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [route.id, userId, version]);

  // Execute an action, then refresh the feedback
  async function run(fn, success) {
    setError("");
    setMessage("");

    try {
      await fn();

      if (success) {
        setMessage(success);
      }

      reload();
      await onChange?.();
    } catch (e) {
      setError(e.message);
    }
  }

  // Submit a rating
  const rate = (stars) =>
    run(() =>
      api(`/routes/${route.id}/rating`, {
        method: "PUT",
        body: { stars },
      })
    );

  // Clicking your current marker again removes it
  const mark = (status) =>
    run(() =>
      mine.status === status
        ? api(`/routes/${route.id}/verification`, {
            method: "DELETE",
          })
        : api(`/routes/${route.id}/verification`, {
            method: "PUT",
            body: { status },
          })
    );

  // Post a comment
  const postComment = (e) => {
    e.preventDefault();

    if (!text.trim()) return;

    run(async () => {
      await api(`/routes/${route.id}/comments`, {
        method: "POST",
        body: { body: text },
      });

      setText("");
    });
  };

  // Delete a comment
  const removeComment = (id) => {
    if (!window.confirm("Delete this comment?")) return;

    run(() =>
      api(`/routes/comments/${id}`, {
        method: "DELETE",
      })
    );
  };

  // Report a route or comment
  const report = (path) => {
    const reason = window.prompt(
      "What is wrong with this? (5 to 500 characters)"
    );

    if (!reason) return;

    run(
      () =>
        api(path, {
          method: "POST",
          body: { reason },
        }),
      "Thanks, your report was sent to the admins."
    );
  };

  return (
    <div className="feedback">
      <h3>Ratings and verification</h3>

      <p>
        ★{" "}
        {route.rating_count
          ? Number(route.avg_rating).toFixed(1)
          : "No ratings yet"}

        {route.rating_count > 0 &&
          ` (${route.rating_count} rating${
            route.rating_count > 1 ? "s" : ""
          })`}

        {" · "}
        {route.verified_count || 0} confirmed accurate ·{" "}
        {route.outdated_count || 0} say outdated
      </p>

      {error && <p className="error" role="alert">{error}</p>}
      {message && <p className="success" role="status">{message}</p>}

      {!profile && (
        <p>
          <Link to="/login">Log in</Link> to rate, verify and comment.
        </p>
      )}

      {profile && isOwner && (
        <p>
          <small>
            You can't rate or verify your own route, but you can read
            the comments below.
          </small>
        </p>
      )}

      {profile && !isOwner && (
        <>
          <div className="stars" role="group" aria-label="Your rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                className={
                  n <= (mine.stars || 0) ? "star on" : "star"
                }
                onClick={() => rate(n)}
                aria-label={`${n} star${n > 1 ? "s" : ""}`}
              >
                ★
              </button>
            ))}

            <small>
              {mine.stars
                ? `Your rating: ${mine.stars}`
                : "Tap to rate"}
            </small>
          </div>

          <div className="row">
            {MARKERS.map((m) => (
              <button
                key={m.value}
                type="button"
                className={
                  mine.status === m.value ? "marker on" : "marker"
                }
                onClick={() => mark(m.value)}
              >
                {m.label}
              </button>
            ))}
          </div>
        </>
      )}

      {profile && (
        <button
          type="button"
          className="link"
          onClick={() => report(`/routes/${route.id}/report`)}
        >
          Report this route
        </button>
      )}

      <h3>Comments</h3>

      {profile && (
        <form onSubmit={postComment} className="upload-form" aria-label="Post a comment">
          <textarea
            aria-label="Comment"
            rows={3}
            maxLength={1000}
            placeholder="Share a tip, a fare update, or a correction"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />

          <button disabled={!text.trim()}>
            Post comment
          </button>
        </form>
      )}

      {!commentsLoaded && <LoadingState>Loading comments...</LoadingState>}
      {commentsLoaded && !error && comments.length === 0 && (
        <EmptyState>No comments yet.</EmptyState>
      )}

      {comments.map((c) => (
        <div className="comment" key={c.id}>
          <strong>
            {c.author?.username ? <Link to={`/u/${c.author.username}`}>{c.author.username}</Link> : "Unknown"}
          </strong>{" "}

          <small>
            {new Date(c.created_at).toLocaleDateString()}
          </small>

          <p>{c.body}</p>

          {profile && (
            <>
              {(c.user_id === profile.id ||
                profile.role === "admin") && (
                <button
                  type="button"
                  className="link"
                  onClick={() => removeComment(c.id)}
                >
                  Delete
                </button>
              )}

              {c.user_id !== profile.id && (
                <button
                  type="button"
                  className="link"
                  onClick={() =>
                    report(`/routes/comments/${c.id}/report`)
                  }
                >
                  Report
                </button>
              )}
            </>
          )}
        </div>
      ))}
    </div>
  );
}
