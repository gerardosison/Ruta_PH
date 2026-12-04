import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import Avatar from "./Avatar";
import RouteCard from "./RouteCard";
import UserCard from "./UserCard";

const profileTabs = ["routes", "followers", "following"];

function ProfileTabs({ activeTab, onChange, profile, routeCount, idPrefix }) {
  const tabRefs = useRef([]);
  const counts = {
    routes: routeCount ?? "—",
    followers: profile.followers ?? 0,
    following: profile.following ?? 0,
  };
  const labels = {
    routes: "Routes",
    followers: "Followers",
    following: "Following",
  };

  function handleKeyDown(event, index) {
    let nextIndex;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % profileTabs.length;
    else if (event.key === "ArrowLeft") nextIndex = (index + profileTabs.length - 1) % profileTabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = profileTabs.length - 1;
    else return;

    event.preventDefault();
    const nextTab = profileTabs[nextIndex];
    onChange(nextTab);
    tabRefs.current[nextIndex]?.focus();
  }

  return (
    <div className="profile-stats" role="tablist" aria-label="Profile sections">
      {profileTabs.map((tab, index) => (
        <button
          key={tab}
          ref={(element) => { tabRefs.current[index] = element; }}
          type="button"
          role="tab"
          id={`${idPrefix}-tab-${tab}`}
          aria-selected={activeTab === tab}
          aria-controls={`${idPrefix}-tabpanel-${tab}`}
          tabIndex={activeTab === tab ? 0 : -1}
          onClick={() => onChange(tab)}
          onKeyDown={(event) => handleKeyDown(event, index)}
        >
          <span>{labels[tab]}</span>
          <strong>{counts[tab]}</strong>
        </button>
      ))}
    </div>
  );
}

function RouteSkeleton() {
  return (
    <article className="card route-card-skeleton" aria-hidden="true">
      <span className="skeleton" />
      <span className="skeleton" />
      <span className="skeleton" />
      <span className="skeleton" />
    </article>
  );
}

function UserSkeleton() {
  return (
    <div className="card people-card-skeleton" aria-hidden="true">
      <span className="skeleton" />
      <span className="skeleton" />
    </div>
  );
}

export default function ProfileContent({
  profile,
  isOwnProfile = false,
  action,
  afterHeader,
  onUserFollowChange,
}) {
  const { profile: me } = useAuth();
  const username = profile.username;
  const [activeTab, setActiveTab] = useState("routes");
  const [routeVersion, setRouteVersion] = useState(0);
  const [routesResult, setRoutesResult] = useState(null);
  const [connectionVersion, setConnectionVersion] = useState(0);
  const [connectionsResult, setConnectionsResult] = useState(null);
  const [followingState, setFollowingState] = useState({
    userId: null,
    usernames: [],
    error: "",
  });
  const idPrefix = `profile-${username}`;

  useEffect(() => {
    const userId = me?.id;
    if (!userId) return undefined;
    let cancelled = false;
    api("/me/following")
      .then((usernames) => {
        if (!cancelled) setFollowingState({ userId, usernames, error: "" });
      })
      .catch((error) => {
        if (!cancelled) setFollowingState({ userId, usernames: [], error: error.message });
      });
    return () => { cancelled = true; };
  }, [me?.id]);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    let timedOut = false;
    const timeout = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 10000);

    api(`/profiles/${encodeURIComponent(username)}/routes`, { signal: controller.signal })
      .then((routes) => {
        if (!cancelled) setRoutesResult({ username, version: routeVersion, routes, error: "" });
      })
      .catch((error) => {
        if (!cancelled) {
          setRoutesResult({
            username,
            version: routeVersion,
            routes: [],
            error: timedOut ? "Loading routes took too long. Please try again." : error.message,
          });
        }
      })
      .finally(() => window.clearTimeout(timeout));

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [username, routeVersion]);

  useEffect(() => {
    if (activeTab === "routes") return undefined;
    const controller = new AbortController();
    let cancelled = false;
    let timedOut = false;
    const timeout = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 10000);

    api(`/profiles/${encodeURIComponent(username)}/${activeTab}`, { signal: controller.signal })
      .then((users) => {
        if (!cancelled) {
          setConnectionsResult({
            username,
            type: activeTab,
            version: connectionVersion,
            users,
            error: "",
          });
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setConnectionsResult({
            username,
            type: activeTab,
            version: connectionVersion,
            users: [],
            error: timedOut ? "Loading commuters took too long. Please try again." : error.message,
          });
        }
      })
      .finally(() => window.clearTimeout(timeout));

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [username, activeTab, connectionVersion]);

  const routes = routesResult?.username === username &&
    routesResult.version === routeVersion
    ? routesResult
    : null;
  const connections = connectionsResult?.username === username &&
    connectionsResult.type === activeTab &&
    connectionsResult.version === connectionVersion
    ? connectionsResult
    : null;
  const followingReady = Boolean(
    me?.id && followingState.userId === me.id && !followingState.error
  );
  const routeCount = profile.route_count ?? routes?.routes.length ?? null;

  function updateFollowing(usernameToUpdate, isFollowing, user, wasFollowing) {
    setFollowingState((current) => {
      if (current.userId !== me?.id) return current;
      const usernames = new Set(current.usernames);
      if (isFollowing) usernames.add(usernameToUpdate);
      else usernames.delete(usernameToUpdate);
      return { userId: me.id, usernames: [...usernames], error: "" };
    });

    if (activeTab === "following" && connections?.users) {
      setConnectionsResult((current) => {
        if (current?.username !== username || current.type !== "following" ||
          current.version !== connectionVersion) return current;
        const users = current.users.filter((item) => item.username !== usernameToUpdate);
        if (isFollowing && user) users.unshift(user);
        return { ...current, users };
      });
    }

    onUserFollowChange?.(usernameToUpdate, isFollowing, wasFollowing);
  }

  function renderRoutes() {
    if (!routes) {
      return <div className="profile-loading-list" aria-busy="true"><RouteSkeleton /><RouteSkeleton /></div>;
    }
    if (routes.error) {
      return (
        <div className="profile-list-status">
          <p className="error" role="alert">{routes.error}</p>
          <button type="button" className="btn-secondary" onClick={() => setRouteVersion((version) => version + 1)}>Try again</button>
        </div>
      );
    }
    if (routes.routes.length === 0) {
      return (
        <div className="list-empty-state">
          <p>No routes posted yet.</p>
          {isOwnProfile && <Link className="btn" to="/routes/new">Post a route</Link>}
        </div>
      );
    }
    return <div className="route-card-list">{routes.routes.map((route) => <RouteCard key={route.id} route={route} />)}</div>;
  }

  function renderConnections() {
    if (!connections) {
      return <div className="user-card-list" aria-busy="true"><UserSkeleton /><UserSkeleton /></div>;
    }
    if (connections.error) {
      return (
        <div className="profile-list-status">
          <p className="error" role="alert">{connections.error}</p>
          <button type="button" className="btn-secondary" onClick={() => setConnectionVersion((version) => version + 1)}>Try again</button>
        </div>
      );
    }
    if (!connections.users.length) {
      return (
        <>
          {followingState.error && <p className="error" role="alert">{followingState.error}</p>}
          <div className="list-empty-state"><p>{activeTab === "followers" ? "No followers yet." : "Not following anyone yet."}</p></div>
        </>
      );
    }
    return (
      <>
        {followingState.error && <p className="error" role="alert">{followingState.error}</p>}
        <div className="user-card-list">
          {connections.users.map((user) => (
            <UserCard
              key={user.username}
              user={user}
              following={followingState.usernames.includes(user.username)}
              followingReady={followingReady}
              onFollowChange={updateFollowing}
            />
          ))}
        </div>
      </>
    );
  }

  return (
    <section className="profile-content">
      <header className="profile-header card">
        <Avatar
          src={profile.avatar_url}
          name={profile.full_name || username}
          alt={`${profile.full_name || username}'s avatar`}
          className="profile-avatar"
          fallbackClassName="profile-avatar profile-avatar-fallback"
        />
        <div className="profile-heading-copy">
          <h1>{profile.full_name || username}</h1>
          <p className="profile-username">@{username}</p>
          {profile.bio && <p className="profile-bio">{profile.bio}</p>}
        </div>
        {action && <div className="profile-heading-action">{action}</div>}
      </header>
      {afterHeader}
      <ProfileTabs
        activeTab={activeTab}
        onChange={setActiveTab}
        profile={profile}
        routeCount={routeCount}
        idPrefix={idPrefix}
      />
      {profileTabs.map((tab) => {
        const isActive = activeTab === tab;
        const busy = tab === "routes" ? !routes : !connections;
        return (
          <div
            key={tab}
            className="profile-tab-panel"
            id={`${idPrefix}-tabpanel-${tab}`}
            role="tabpanel"
            aria-labelledby={`${idPrefix}-tab-${tab}`}
            tabIndex={isActive ? 0 : -1}
            aria-busy={isActive ? busy : undefined}
            hidden={!isActive}
          >
            {isActive && (tab === "routes" ? renderRoutes() : renderConnections())}
          </div>
        );
      })}
    </section>
  );
}
