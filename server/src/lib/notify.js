import { supabase } from "../supabaseClient.js";

export async function notifyRouteAuthor({ routeId, actorId, type, stars, commentId }) {
  try {
    const { data: route, error: routeError } = await supabase
      .from("routes").select("author_id, is_hidden").eq("id", routeId).maybeSingle();
    if (routeError) throw routeError;
    if (!route || !route.author_id || route.author_id === actorId || route.is_hidden) return;

    const { data: profile, error: profileError } = await supabase
      .from("profiles").select("settings").eq("id", route.author_id).maybeSingle();
    if (profileError) throw profileError;
    const settings = profile?.settings || {};
    if ((type === "rating" && settings.notify_ratings === false)
      || (type === "comment" && settings.notify_comments === false)) return;

    const row = {
      user_id: route.author_id,
      actor_id: actorId,
      type,
      route_id: routeId,
      comment_id: type === "comment" ? commentId : null,
      stars: type === "rating" ? stars : null,
      is_read: false,
      created_at: new Date().toISOString(),
    };
    if (type === "rating") {
      const { data: existing, error: lookupError } = await supabase
        .from("notifications").select("id").eq("user_id", route.author_id)
        .eq("actor_id", actorId).eq("route_id", routeId).eq("type", "rating").maybeSingle();
      if (lookupError) throw lookupError;
      if (existing) {
        const { error } = await supabase.from("notifications").update(row).eq("id", existing.id);
        if (error) throw error;
        return;
      }
    }
    const { error } = await supabase.from("notifications").insert(row);
    if (error) throw error;
  } catch (error) {
    console.error("Could not create route notification", error?.message || error);
  }
}
