import { supabase } from "../supabaseClient.js";

export async function refreshStats(routeId) {
  const [{ data: ratings, error: ratingsError }, { data: checks, error: checksError }] =
    await Promise.all([
      supabase.from("ratings").select("stars").eq("route_id", routeId),
      supabase.from("verifications").select("status").eq("route_id", routeId),
    ]);

  if (ratingsError) throw ratingsError;
  if (checksError) throw checksError;

  const total = (ratings || []).reduce((sum, rating) => sum + rating.stars, 0);
  const count = ratings?.length || 0;
  const { error } = await supabase
    .from("routes")
    .update({
      avg_rating: count ? Math.round((total / count) * 100) / 100 : 0,
      rating_count: count,
      // Verified and still-accurate markers both confirm the route.
      verified_count: (checks || []).filter((check) => check.status !== "outdated").length,
      outdated_count: (checks || []).filter((check) => check.status === "outdated").length,
    })
    .eq("id", routeId);
  if (error) throw error;
}
