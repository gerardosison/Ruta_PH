import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import RouteCard from "../components/RouteCard";

export default function UserProfile() {
  const { username } = useParams();
  const { profile: me } = useAuth();
  const myId = me?.id;

  const [version, setVersion] = useState(0);
  const [data, setData] = useState(null);
  const [routes, setRoutes] = useState([]);
  const [following, setFollowing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const u = encodeURIComponent(username);
    Promise.all([
      api(`/profiles/${u}`),
      api(`/profiles/${u}/routes`),
      myId ? api(`/profiles/${u}/follow-status`) : Promise.resolve({ following: false }),
    ])
      .then(([p, r, f]) => {
        if (cancelled) return;
        setData(p);
        setRoutes(r);
        setFollowing(f.following);
        setError("");
      })
      .catch((e) => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, [username, myId, version]);

  async function toggle() {
    try {
      await api(`/profiles/${encodeURIComponent(username)}/follow`, {
        method: following ? "DELETE" : "POST",
      });
      setVersion((v) => v + 1);
    } catch (e) {
      setError(e.message);
    }
  }

  if (error && !data) return <div className="page"><p className="error">{error}</p></div>;
  if (!data) return <div className="page"><p>Loading...</p></div>;

  const isMe = myId && data.id === myId;

  return (
    <div className="page">
      <h2>{data.username}</h2>
      {data.full_name && <p>{data.full_name}</p>}
      {data.bio && <p>{data.bio}</p>}
      <p>
        <b>{data.followers}</b> follower{data.followers === 1 ? "" : "s"} ·{" "}
        <b>{data.following}</b> following · <b>{routes.length}</b> route{routes.length === 1 ? "" : "s"}
      </p>

      {error && <p className="error">{error}</p>}
      {isMe && <Link className="btn" to="/profile">Edit my profile</Link>}
      {!isMe && myId && (
        <button onClick={toggle}>{following ? "Unfollow" : "Follow"}</button>
      )}
      {!myId && <p><Link to="/login">Log in</Link> to follow this commuter.</p>}

      <h3>Routes by {data.username}</h3>
      {routes.length === 0 && <p>No routes posted yet.</p>}
      {routes.map((r) => <RouteCard key={r.id} route={r} />)}
    </div>
  );
}