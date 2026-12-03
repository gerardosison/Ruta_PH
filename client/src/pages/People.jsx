import { useEffect, useState } from "react";
import { Search as SearchIcon, UsersRound } from "lucide-react";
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
  const [following, setFollowing] = useState({ userId: null, usernames: [] });
  const [followingError, setFollowingError] = useState("");
  const [suggestions, setSuggestions] = useState({ userId: null, users: null, error: "" });

  useEffect(() => {
    if (searchRequest.query.length < 2) return undefined;
    let cancelled = false;
    api(`/users?q=${encodeURIComponent(searchRequest.query)}`)
      .then((users) => {
        if (!cancelled) setSearchResult({ id: searchRequest.id, users, error: "" });
      })
      .catch((requestError) => {
        if (!cancelled) setSearchResult({ id: searchRequest.id, users: null, error: requestError.message });
      });
    return () => { cancelled = true; };
  }, [searchRequest]);

  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;
    api("/me/following")
      .then((usernames) => {
        if (!cancelled) {
          setFollowing({ userId, usernames });
          setFollowingError("");
        }
      })
      .catch((requestError) => {
        if (!cancelled) setFollowingError(requestError.message);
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

  const trimmedQuery = query.trim();
  const currentSearch = searchRequest.query === trimmedQuery && searchResult.id === searchRequest.id
    ? searchResult
    : null;
  const searching = trimmedQuery.length >= 2 && searchRequest.query === trimmedQuery && searchResult.id !== searchRequest.id;
  const followingReady = Boolean(userId && following.userId === userId);

  function submitSearch(event) {
    event.preventDefault();
    if (trimmedQuery.length < 2) return;
    setSearchRequest((current) => ({ query: trimmedQuery, id: current.id + 1 }));
  }

  function updateFollowing(username, isFollowing) {
    setFollowing((current) => {
      if (current.userId !== userId) return current;
      const usernames = new Set(current.usernames);
      if (isFollowing) usernames.add(username);
      else usernames.delete(username);
      return { userId, usernames: [...usernames] };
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
      <form className="people-search people-search-large" onSubmit={submitSearch} role="search">
        <SearchIcon size={20} strokeWidth={1.75} aria-hidden="true" />
        <input
          aria-label="Search commuters"
          placeholder="Search by username or name"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button type="submit">Search</button>
      </form>

      {trimmedQuery.length < 2 && (
        <div className="people-hint"><SearchIcon size={18} strokeWidth={1.75} aria-hidden="true" /><span>Type 2 characters to search commuters.</span></div>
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
    </div>
  );
}
