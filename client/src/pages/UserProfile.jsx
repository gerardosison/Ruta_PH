import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import { LoadingState } from "../components/StatusMessage";
import ProfileContent from "../components/ProfileContent";

export default function UserProfile() {
  const { username } = useParams();
  const { profile: me, loading: authLoading } = useAuth();
  const myId = me?.id;
  const [profileVersion, setProfileVersion] = useState(0);
  const [profileResult, setProfileResult] = useState(null);
  const [followResult, setFollowResult] = useState(null);

  useEffect(() => {
    if (authLoading || !me) return undefined;
    let cancelled = false;
    const controller = new AbortController();
    let timedOut = false;
    const timeout = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 10000);
    const encodedUsername = encodeURIComponent(username);

    api(`/profiles/${encodedUsername}`, { signal: controller.signal })
      .then((profile) => {
        if (!cancelled) setProfileResult({ username, version: profileVersion, profile, error: "" });
      })
      .catch((error) => {
        if (!cancelled) {
          setProfileResult({
            username,
            version: profileVersion,
            profile: null,
            error: timedOut ? "Loading this profile took too long. Please try again." : error.message,
          });
        }
      })
      .finally(() => window.clearTimeout(timeout));

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [username, profileVersion, authLoading, me]);

  const data = profileResult?.username === username &&
    profileResult.version === profileVersion
    ? profileResult.profile
    : null;
  const profileId = data?.id;
  const isMe = Boolean(myId && profileId === myId);
  const followCurrent = followResult?.username === username &&
    followResult.userId === myId
    ? followResult
    : null;

  useEffect(() => {
    if (authLoading || !myId || !profileId || isMe) return undefined;
    let cancelled = false;
    api(`/profiles/${encodeURIComponent(username)}/follow-status`)
      .then((result) => {
        if (!cancelled) setFollowResult({ username, userId: myId, following: result.following, error: "" });
      })
      .catch((error) => {
        if (!cancelled) setFollowResult({ username, userId: myId, following: false, error: error.message });
      });
    return () => { cancelled = true; };
  }, [authLoading, myId, username, profileId, isMe]);

  async function toggleFollow() {
    if (!followCurrent || followCurrent.error) return;
    const nextFollowing = !followCurrent.following;
    try {
      await api(`/profiles/${encodeURIComponent(username)}/follow`, {
        method: nextFollowing ? "POST" : "DELETE",
      });
      setFollowResult({ ...followCurrent, following: nextFollowing, error: "" });
      setProfileResult((current) => current?.username === username &&
        current.version === profileVersion
        ? {
          ...current,
          profile: {
            ...current.profile,
            followers: Math.max(0, (current.profile.followers || 0) + (nextFollowing ? 1 : -1)),
          },
        }
        : current);
    } catch (error) {
      setFollowResult({ ...followCurrent, error: error.message });
    }
  }

  function updateProfileFollow(changedUsername, following, wasFollowing = followCurrent?.following) {
    if (changedUsername !== username) return;
    if (wasFollowing !== undefined && wasFollowing !== following) {
      setProfileResult((current) => current?.username === username &&
        current.version === profileVersion
        ? {
          ...current,
          profile: {
            ...current.profile,
            followers: Math.max(0, (current.profile.followers || 0) + (following ? 1 : -1)),
          },
        }
        : current);
    }
    setFollowResult({ username, userId: myId, following, error: "" });
  }

  if (authLoading) return <div className="page"><LoadingState>Loading account...</LoadingState></div>;
  if (!me) {
    const target = `/u/${encodeURIComponent(username)}`;
    return <Navigate to={`/login?redirect=${encodeURIComponent(target)}`} replace />;
  }
  if (!data && profileResult?.username === username && profileResult.version === profileVersion) {
    return (
      <div className="page">
        <p className="error" role="alert">{profileResult.error}</p>
        <button type="button" className="btn-secondary" onClick={() => setProfileVersion((version) => version + 1)}>Try again</button>
      </div>
    );
  }
  if (!data) return <div className="page"><LoadingState>Loading commuter profile...</LoadingState></div>;

  const action = isMe ? (
    <Link className="btn-secondary profile-follow-button" to="/profile">Edit profile</Link>
  ) : (
    <button
      type="button"
      className={`profile-follow-button${followCurrent?.following ? " secondary" : ""}`}
      aria-label={`${followCurrent?.following ? "Unfollow" : "Follow"} ${data.username}`}
      disabled={!followCurrent || Boolean(followCurrent.error)}
      onClick={toggleFollow}
    >
      {!followCurrent ? "Loading..." : followCurrent.following ? "Unfollow" : "Follow"}
    </button>
  );

  return (
    <div className="page user-profile-page">
      {followCurrent?.error && <p className="error" role="alert">{followCurrent.error}</p>}
      <ProfileContent
        key={username}
        profile={data}
        isOwnProfile={isMe}
        action={action}
        onUserFollowChange={updateProfileFollow}
      />
    </div>
  );
}
