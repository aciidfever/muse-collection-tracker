
export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const merchandiseId = url.searchParams.get("id");

    if (
      !merchandiseId ||
      merchandiseId.length > 100
    ) {
      return Response.json(
        { error: "Invalid merchandise item." },
        { status: 400 }
      );
    }

    const item = await env.DB.prepare(`
      SELECT id FROM merchandise WHERE id = ?
    `).bind(merchandiseId).first();

    if (!item) {
      return Response.json(
        { error: "Merchandise item not found." },
        { status: 404 }
      );
    }

    const owners = await env.DB.prepare(`
      SELECT
        up.username,
        up.display_name,
        up.avatar_url
      FROM user_merchandise um
      JOIN user_profiles up
        ON up.user_id = um.user_id
      WHERE um.merchandise_id = ?
        AND up.is_public = 1
      ORDER BY up.username COLLATE NOCASE
    `).bind(merchandiseId).all();

    const wantlistMembers = await env.DB.prepare(`
      SELECT
        up.username,
        up.display_name,
        up.avatar_url
      FROM user_wantlist w
      JOIN user_profiles up
        ON up.user_id = w.user_id
      WHERE w.merchandise_id = ?
        AND up.is_public = 1
      ORDER BY up.username COLLATE NOCASE
    `).bind(merchandiseId).all();

    return Response.json({
      success: true,
      owners: owners.results || [],
      wantlist: wantlistMembers.results || [],
      owner_count: (owners.results || []).length,
      wantlist_count: (wantlistMembers.results || []).length
    });

  } catch (error) {
    console.error("Merchandise community error:", error);

    return Response.json(
      { error: "Could not load merchandise community information." },
      { status: 500 }
    );
  }
}
