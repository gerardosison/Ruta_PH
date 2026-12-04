import { useEffect, useRef, useState } from "react";
import { Search as SearchIcon, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import PageHeader from "../components/PageHeader";
import UserCard from "../components/UserCard";

function PeopleCardSkeleton() {
  return <div className="people-card-skeleton" aria-hidden="true"><span className="skeleton" /><span className="skeleton" /></div>;
}

export default function People() {
  const { profile } = useAuth();
  const userId = profile?.id;
  const [query, setQuery] = useState("");
  const [searchRequest, setSearchRequest] = useState({ query: "", id: 0 });
  const [searchResult, setSearchResult] = useState({ id: 0, users: null, error: "" });
  const searchTimerRef = useRef(null);
  const [following, setFollowing] = useState({ userId: null, usernames: [] });
  const [followingList, setFollowingList] = useState({ userId: null, users: null, error: "" });
  const [followingError, setFollowingError] = useState("");
  const [suggestions, setSuggestions] = useState({ userId: null, users: null, error: "" });
  const trimmedQuery = query.trim();

  useEffect(() => {
    if (!userId || searchRequest.query.length < 2 || searchRequest.query !== trimmedQuery) return undefined;
    let cancelled = false;
    api(`/users?q=${encodeURIComponent(searchRequest.query)}`)
      .then((users) => {
        if (!cancelled) setSearchResult({ id: searchRequest.id, users, error: "" });
      })
      .catch((requestError) => {
        if (!cancelled) setSearchResult({ id: searchRequest.id, users: null, error: requestError.message });
      });
    return () => { cancelled = true; };
  }, [searchRequest, userId, trimmedQuery]);

  useEffect(() => {
    if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    if (!userId || trimmedQuery.length < 2) return undefined;
    searchTimerRef.current = window.setTimeout(() => {
      setSearchRequest((current) => ({ query: trimmedQuery, id: current.id + 1 }));
      searchTimerRef.current = null;
    }, 300);
    return () => {
      if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    };
  }, [trimmedQuery, userId]);

  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;
    api("/me/following-profiles")
      .then((users) => {
        if (!cancelled) {
          setFollowing({ userId, usernames: users.map((user) => user.username) });
          setFollowingList({ userId, users, error: "" });
          setFollowingError("");
        }
      })
      .catch((requestError) => {
        if (!cancelled) {
          setFollowingError(requestError.message);
          setFollowingList({ userId, users: null, error: requestError.message });
        }
      });

    api("/users/suggested")
      .then((users) => {
        if (!cancelled) setSuggestions({ userId, users, error: "" });
      })
      .catch((requestError) => {
        if (!cancelled) setSuggestions({ userId, users: null, error: requestError.message });
      });
    return () => { cancelled = true; };
  }, [userId]);

  const currentSearch = searchRequest.query === trimmedQuery && searchResult.id === searchRequest.id
    ? searchResult
    : null;
  const searching = trimmedQuery.length >= 2 && !currentSearch;
  const followingReady = Boolean(userId && following.userId === userId);

  function submitSearch(event) {
    event.preventDefault();
    if (trimmedQuery.length < 2) return;
    if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    searchTimerRef.current = null;
    setSearchRequest((current) => ({ query: trimmedQuery, id: current.id + 1 }));
  }

  function changeQuery(value) {
    setQuery(value);
    setSearchRequest((current) => current.query
      ? { query: "", id: current.id + 1 }
      : current);
  }

  function updateFollowing(username, isFollowing, changedUser) {
    setFollowing((current) => {
      if (current.userId !== userId) return current;
      const usernames = new Set(current.usernames);
      if (isFollowing) usernames.add(username);
      else usernames.delete(username);
      return { userId, usernames: [...usernames] };
    });
    setFollowingList((current) => {
      if (current.userId !== userId || !current.users) return current;
      const users = current.users.filter((user) => user.username !== username);
      if (isFollowing && changedUser) users.unshift(changedUser);
      return { ...current, users };
    });
    if (isFollowing) {
      setSuggestions((current) => current.userId === userId
        ? { ...current, users: current.users?.filter((user) => user.username !== username) }
        : current);
    }
  }

  return (
    <div className="page people-page">
      <PageHeader title="People" subtitle="Find commuters and learn from their local knowledge." />
      {!userId ? (
        <section className="card people-sign-in-prompt">
          <h2>Sign in to discover commuters</h2>
          <p>Profiles and connections are available to confirmed Ruta PH members.</p>
          <div><Link className="btn" to="/login?redirect=%2Fpeople">Log in</Link><Link className="btn-secondary" to="/register?redirect=%2Fpeople">Create account</Link></div>
        </section>
      ) : (
        <>
      <section className="following-section">
        <h2>Following</h2>
        {followingList.userId !== userId && <div className="user-card-list"><PeopleCardSkeleton /><PeopleCardSkeleton /></div>}
        {followingList.userId === userId && followingList.error && <p className="error" role="alert">{followingList.error}</p>}
        {followingList.userId === userId && !followingList.error && followingList.users?.length === 0 && <div className="list-empty-state"><UsersRound size={24} strokeWidth={1.75} aria-hidden="true" /><h3>You're not following anyone yet</h3><p>Search for commuters below or explore suggestions.</p></div>}
        {followingList.userId === userId && followingList.users?.length > 0 && <div className="user-card-list">{followingList.users.map((user) => <UserCard key={user.username} user={user} following followingReady onFollowChange={updateFollowing} />)}</div>}
      </section>
      <form className="people-search people-search-large" onSubmit={submitSearch} role="search">
        <SearchIcon size={20} strokeWidth={1.75} aria-hidden="true" />
        <input
          aria-label="Search commuters"
          placeholder="Search by username or name"
          value={query}
          onChange={(event) => changeQuery(event.target.value)}
        />
        <button type="submit">Search</button>
      </form>

      {trimmedQuery.length < 2 && (
        <p className="people-hint">Type at least 2 characters to search commuters. Results appear as you type.</p>
      )}
      {searching && <div className="user-card-list">{Array.from({ length: 3 }, (_, index) => <PeopleCardSkeleton key={index} />)}</div>}
      {currentSearch?.error && <p className="error" role="alert">{currentSearch.error}</p>}
      {currentSearch?.users && !currentSearch.error && currentSearch.users.length === 0 && (
        <div className="list-empty-state"><UsersRound size={24} strokeWidth={1.75} aria-hidden="true" /><h2>No commuters found</h2><p>Try a different name or username.</p></div>
      )}
      {currentSearch?.users?.length > 0 && (
        <section className="people-results" aria-label="Search results">
          <h2>Search results</h2>
          <div className="user-card-list">
            {currentSearch.users.map((user) => (
              <UserCard key={user.username} user={user} following={following.usernames.includes(user.username)} followingReady={followingReady} onFollowChange={updateFollowing} />
            ))}
          </div>
        </section>
      )}
      {followingError && <p className="error" role="alert">{followingError}</p>}

      {userId && (
        <section className="suggested-section">
          <h2>Suggested commuters</h2>
          {suggestions.userId !== userId && <div className="user-card-list"><PeopleCardSkeleton /><PeopleCardSkeleton /></div>}
          {suggestions.userId === userId && suggestions.error && <p className="error" role="alert">{suggestions.error}</p>}
          {suggestions.userId === userId && !suggestions.error && suggestions.users?.length === 0 && (
            <div className="list-empty-state"><UsersRound size={24} strokeWidth={1.75} aria-hidden="true" /><h2>No suggestions right now</h2><p>Check back later to find more commuters.</p></div>
          )}
          {suggestions.userId === userId && suggestions.users?.length > 0 && (
            <div className="user-card-list">
              {suggestions.users.map((user) => (
                <UserCard key={user.username} user={user} following={following.usernames.includes(user.username)} followingReady={followingReady} onFollowChange={updateFollowing} />
              ))}
            </div>
          )}
        </section>
      )}
        </>
      )}
    </div>
  );
}
