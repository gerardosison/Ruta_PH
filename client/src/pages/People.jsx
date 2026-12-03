import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import UserCard from "../components/UserCard";
import { EmptyState, LoadingState } from "../components/StatusMessage";

export default function People() {
  const { profile } = useAuth();
  const userId = profile?.id;
  const [query, setQuery] = useState("");
  const [searchRequest, setSearchRequest] = useState({ query: "", id: 0 });
  const [searchResult, setSearchResult] = useState({
    id: 0,
    users: null,
    error: "",
  });
  const [following, setFollowing] = useState({ userId: null, usernames: [] });
  const [followingError, setFollowingError] = useState("");
  const [suggestions, setSuggestions] = useState({
    userId: null,
    users: null,
    error: "",
  });

  useEffect(() => {
    if (searchRequest.query.length < 2) return undefined;

    let cancelled = false;
    api(`/users?q=${encodeURIComponent(searchRequest.query)}`)
      .then((users) => {
        if (!cancelled) {
          setSearchResult({ id: searchRequest.id, users, error: "" });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setSearchResult({
            id: searchRequest.id,
            users: null,
            error: err.message,
          });
        }
      });

    return () => {
      cancelled = true;
    };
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
      .catch((err) => {
        if (!cancelled) setFollowingError(err.message);
      });

    api("/users/suggested")
      .then((users) => {
        if (!cancelled) setSuggestions({ userId, users, error: "" });
      })
      .catch((err) => {
        if (!cancelled) {
          setSuggestions({ userId, users: null, error: err.message });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const trimmedQuery = query.trim();
  const currentSearch =
    searchRequest.query === trimmedQuery && searchResult.id === searchRequest.id
      ? searchResult
      : null;
  const searching =
    trimmedQuery.length >= 2 &&
    searchRequest.query === trimmedQuery &&
    searchResult.id !== searchRequest.id;
  const followingReady = Boolean(userId && following.userId === userId);

  function submitSearch(event) {
    event.preventDefault();
    if (trimmedQuery.length < 2) return;
    setSearchRequest((current) => ({
      query: trimmedQuery,
      id: current.id + 1,
    }));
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
      setSuggestions((current) =>
        current.userId === userId
          ? {
              ...current,
              users: current.users?.filter((user) => user.username !== username),
            }
          : current
      );
    }
  }

  return (
    <div className="page">
      <h1>People</h1>
      <form className="people-search" onSubmit={submitSearch}>
        <input
          aria-label="Search commuters"
          placeholder="Search by username or name"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button type="submit">Search</button>
      </form>

      {trimmedQuery.length < 2 && <EmptyState>Type at least 2 characters</EmptyState>}
      {searching && <LoadingState>Searching commuters...</LoadingState>}
      {currentSearch?.error && <p className="error" role="alert">{currentSearch.error}</p>}
      {currentSearch?.users &&
        !currentSearch.error &&
        currentSearch.users.length === 0 && (
          <EmptyState>No commuters found</EmptyState>
        )}
      {currentSearch?.users?.map((user) => (
        <UserCard
          key={user.username}
          user={user}
          following={following.usernames.includes(user.username)}
          followingReady={followingReady}
          onFollowChange={updateFollowing}
        />
      ))}
      {followingError && <p className="error" role="alert">{followingError}</p>}

      {userId && (
        <section>
          <h2>Suggested commuters</h2>
          {suggestions.userId !== userId && <LoadingState>Loading suggestions...</LoadingState>}
          {suggestions.userId === userId && suggestions.error && (
            <p className="error" role="alert">{suggestions.error}</p>
          )}
          {suggestions.userId === userId &&
            !suggestions.error &&
            suggestions.users?.length === 0 && <EmptyState>No commuters found</EmptyState>}
          {suggestions.userId === userId &&
            suggestions.users?.map((user) => (
              <UserCard
                key={user.username}
                user={user}
                following={following.usernames.includes(user.username)}
                followingReady={followingReady}
                onFollowChange={updateFollowing}
              />
            ))}
        </section>
      )}
    </div>
  );
}
