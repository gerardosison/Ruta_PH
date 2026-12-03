import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import RouteCard from "../components/RouteCard";
import { EmptyState, LoadingState } from "../components/StatusMessage";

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

      <div className="tabs" role="tablist" aria-label="Route feed">
        <button type="button" role="tab" aria-selected={tab === "home"} className={tab === "home" ? "tab on" : "tab"} onClick={() => setTab("home")}>Home</button>
        {session && (
          <button type="button" role="tab" aria-selected={tab === "following"} className={tab === "following" ? "tab on" : "tab"} onClick={() => setTab("following")}>Following</button>
        )}
      </div>

      {loading && <LoadingState>Loading routes...</LoadingState>}
      {feed.error && !loading && <p className="error" role="alert">{feed.error}</p>}

      {!loading && empty && (
        <EmptyState>
          {tab === "following"
            ? <>Nothing here yet. <Link to="/people">Find commuters to follow</Link> and see their routes here.</>
            : "No routes yet. Be the first to post one!"}
        </EmptyState>
      )}

      {!loading && feed.data && !empty &&
        SECTIONS.map(([key, title]) => (
          <section key={key}>
            <h3>{title}</h3>
            {feed.data[key].length === 0 && <EmptyState>Nothing yet.</EmptyState>}
            {feed.data[key].map((r) => <RouteCard key={r.id} route={r} />)}
          </section>
        ))}
    </div>
  );
}