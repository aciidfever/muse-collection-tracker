import { adminFlag } from "./admin-view.js";

export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const username = url.searchParams.get("username");

    if (!username) {
      return Response.json(
        { error: "Username is required." },
        { status: 400 }
      );
    }

    // Only return tags for public profiles.
    const isAdmin = await adminFlag(request);

    const profile = await env.DB.prepare(`
      SELECT user_id
      FROM user_profiles
      WHERE username = ?
        AND (is_public = 1 OR ? = 1)
    `).bind(username, isAdmin).first();

    if (!profile) {
      return Response.json(
        { error: "Public profile not found." },
        { status: 404 }
      );
    }

    const result = await env.DB.prepare(`
      SELECT tag_name, tag_color, sort_order
      FROM user_profile_tags
      WHERE user_id = ?
      ORDER BY sort_order ASC, id ASC
    `).bind(profile.user_id).all();

    return Response.json({
      success: true,
      tags: result.results || []
    });

  } catch (error) {
    console.error("PROFILE TAGS ERROR:", error);

    return Response.json(
      { error: "Could not load profile tags." },
      { status: 500 }
    );
  }
}
