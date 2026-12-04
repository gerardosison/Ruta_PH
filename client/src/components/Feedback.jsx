import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Star } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import { EmptyState } from "./StatusMessage";
import Avatar from "./Avatar";
import ContributorBadge from "./ContributorBadge";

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
  const [hoveredStars, setHoveredStars] = useState(0);
  const [version, setVersion] = useState(0);
  const isOwner = profile && route.author_id === profile.id;
  const userId = profile?.id;

  const reload = () => setVersion((current) => current + 1);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api(`/routes/${route.id}/comments`),
      userId ? api(`/routes/${route.id}/my-feedback`) : Promise.resolve(null),
    ])
      .then(([loadedComments, myFeedback]) => {
        if (cancelled) return;
        setComments(loadedComments);
        setCommentsLoaded(true);
        setError("");
        setMine(myFeedback || { stars: null, status: null });
      })
      .catch((requestError) => {
        if (!cancelled) {
          setError(requestError.message);
          setCommentsLoaded(true);
        }
      });
    return () => { cancelled = true; };
  }, [route.id, userId, version]);

  async function run(action, success) {
    setError("");
    setMessage("");
    try {
      await action();
      if (success) setMessage(success);
      reload();
      await onChange?.();
    } catch (actionError) {
      setError(actionError.message);
    }
  }

  const rate = (stars) => run(() => api(`/routes/${route.id}/rating`, {
    method: "PUT",
    body: { stars },
  }));

  const mark = (status) => run(() => mine.status === status
    ? api(`/routes/${route.id}/verification`, { method: "DELETE" })
    : api(`/routes/${route.id}/verification`, { method: "PUT", body: { status } }));

  function postComment(event) {
    event.preventDefault();
    if (!text.trim()) return;
    run(async () => {
      await api(`/routes/${route.id}/comments`, {
        method: "POST",
        body: { body: text },
      });
      setText("");
    });
  }

  function removeComment(commentId) {
    if (!window.confirm("Delete this comment?")) return;
    run(() => api(`/routes/comments/${commentId}`, { method: "DELETE" }));
  }

  function report(path) {
    const reason = window.prompt("What is wrong with this? (5 to 500 characters)");
    if (!reason) return;
    run(
      () => api(path, { method: "POST", body: { reason } }),
      "Thanks, your report was sent to the admins."
    );
  }

  return (
    <section className="feedback" id="comments">
      <h2>Community feedback</h2>
      <p className="feedback-summary">
        <Star size={16} strokeWidth={1.75} fill="currentColor" aria-hidden="true" />
        <strong>{route.rating_count ? Number(route.avg_rating).toFixed(1) : "No ratings yet"}</strong>
        {route.rating_count > 0 && <span>({route.rating_count} ratings)</span>}
        <span>{route.verified_count || 0} confirmed · {route.outdated_count || 0} outdated</span>
      </p>

      {error && <p className="error" role="alert">{error}</p>}
      {message && <p className="success" role="status">{message}</p>}
      {!profile && <p className="feedback-login"><Link to="/login">Log in</Link> to rate, verify and comment.</p>}
      {profile && isOwner && <p className="feedback-owner-note">You can read comments but can’t rate or verify your own route.</p>}

      {profile && !isOwner && (
        <div className="feedback-controls">
          <div className="stars" role="group" aria-label="Your rating" onMouseLeave={() => setHoveredStars(0)}>
            {[1, 2, 3, 4, 5].map((number) => {
              const selected = number <= (hoveredStars || mine.stars || 0);
              return (
                <button
                  key={number}
                  type="button"
                  className={selected ? "star on" : "star"}
                  onClick={() => rate(number)}
                  onMouseEnter={() => setHoveredStars(number)}
                  aria-label={`${number} star${number > 1 ? "s" : ""}`}
                >
                  <Star size={20} strokeWidth={1.75} fill={selected ? "currentColor" : "none"} aria-hidden="true" />
                </button>
              );
            })}
          </div>
          <span className="feedback-rating-hint">{mine.stars ? `Your rating: ${mine.stars}` : "Tap to rate"}</span>
          <div className="feedback-markers" aria-label="Route verification">
            {MARKERS.map((marker) => (
              <button
                key={marker.value}
                type="button"
                className={`feedback-marker${mine.status === marker.value ? " on" : ""}`}
                aria-pressed={mine.status === marker.value}
                onClick={() => mark(marker.value)}
              >
                {marker.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {profile && <button type="button" className="feedback-action" onClick={() => report(`/routes/${route.id}/report`)}>Report this route</button>}

      <h3 className="comments-heading">Comments</h3>
      {profile && (
        <form onSubmit={postComment} className="comment-form" aria-label="Post a comment">
          <textarea
            aria-label="Comment"
            rows={3}
            maxLength={1000}
            placeholder="Share a tip, a fare update, or a correction"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <button type="submit" disabled={!text.trim()}>Post</button>
        </form>
      )}

      {!commentsLoaded && (
        <div className="comments-skeletons" role="status" aria-label="Loading comments">
          <span className="skeleton" />
          <span className="skeleton" />
        </div>
      )}
      {commentsLoaded && !error && comments.length === 0 && <EmptyState>No comments yet.</EmptyState>}

      <div className="comment-list">
        {comments.map((comment) => (
          <article className="comment" key={comment.id}>
            <div className="comment-header">
              {comment.author?.username && <Link
                className="comment-avatar-link"
                to={profile ? `/u/${encodeURIComponent(comment.author.username)}` : `/login?redirect=${encodeURIComponent(`/u/${comment.author.username}`)}`}
                aria-label={`View ${comment.author.username}'s profile`}
              >
                <Avatar
                  src={comment.author.avatar_url}
                  name={comment.author.username}
                  alt={`${comment.author.username}'s avatar`}
                  className="comment-avatar"
                  fallbackClassName="comment-avatar comment-avatar-fallback"
                />
              </Link>}
              <div className="comment-author-line">
                <strong>
                  {comment.author?.username ? (
                    <>
                      <Link to={profile ? `/u/${encodeURIComponent(comment.author.username)}` : `/login?redirect=${encodeURIComponent(`/u/${comment.author.username}`)}`}>
                        {comment.author.username}
                      </Link>
                      <ContributorBadge level={comment.author.contributor_level} size="sm" />
                    </>
                  ) : "Unknown"}
                </strong>
                <small>{new Date(comment.created_at).toLocaleDateString()}</small>
              </div>
            </div>
            <p>{comment.body}</p>
            {profile && (
              <div className="comment-actions">
                {(comment.user_id === profile.id || profile.role === "admin") && (
                  <button type="button" className="feedback-action" onClick={() => removeComment(comment.id)}>Delete</button>
                )}
                {comment.user_id !== profile.id && (
                  <button type="button" className="feedback-action" onClick={() => report(`/routes/comments/${comment.id}/report`)}>Report</button>
                )}
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
