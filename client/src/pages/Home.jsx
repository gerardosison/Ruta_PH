import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import RouteCard from "../components/RouteCard";

const SECTIONS = [
  ["top_rated", "Top rated"],
  ["recently_verified", "Recently verified"],
  ["newest", "Newly posted"],
];

export default function Home() {
  const { session, profile } = useAuth();
  const [tab, setTab] = useState("home");
  const [feed, setFeed] = useState({ tab: null, data: null, error: "" });

  useEffect(() => {
    let cancelled = false;
    api(`/feed/${tab}`)
      .then((data) => { if (!cancelled) setFeed({ tab, data, error: "" }); })
      .catch((e) => { if (!cancelled) setFeed({ tab, data: null, error: e.message }); });
    return () => { cancelled = true; };
  }, [tab, profile?.id]);

  const loading = feed.tab !== tab;
  const empty =
    feed.data && SECTIONS.every(([key]) => feed.data[key].length === 0);

  return (
    <div className="page">
      <h1>Ruta PH</h1>
      <p>
        {profile
          ? `Welcome, ${profile.username}!`
          : "Find your way using public transport."}{" "}
        <Link to="/search">Find a route</Link>
      </p>

      <div className="tabs">
        <button className={tab === "home" ? "tab on" : "tab"} onClick={() => setTab("home")}>Home</button>
        {session && (
          <button className={tab === "following" ? "tab on" : "tab"} onClick={() => setTab("following")}>Following</button>
        )}
      </div>

      {loading && <p>Loading...</p>}
      {feed.error && !loading && <p className="error">{feed.error}</p>}

      {!loading && empty && (
        <p>
          {tab === "following"
            ? "Nothing here yet. Follow commuters from their profile pages to see their routes."
            : "No routes yet. Be the first to post one!"}
        </p>
      )}

      {!loading && feed.data && !empty &&
        SECTIONS.map(([key, title]) => (
          <section key={key}>
            <h3>{title}</h3>
            {feed.data[key].length === 0 && <p><small>Nothing yet.</small></p>}
            {feed.data[key].map((r) => <RouteCard key={r.id} route={r} />)}
          </section>
        ))}
    </div>
  );
}