// Which public members own or want an edition (the edition version of merchandise-community.js).
export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const editionId = url.searchParams.get("id");

    if (!editionId || editionId.length > 100) {
      return Response.json({ error: "Invalid edition." }, { status: 400 });
    }

    const edition = await env.DB.prepare(`
      SELECT id FROM editions WHERE id = ?
    `).bind(editionId).first();

    if (!edition) {
      return Response.json({ error: "Edition not found." }, { status: 404 });
    }

    const owners = await env.DB.prepare(`
      SELECT
        up.username,
        up.display_name,
        up.avatar_url
      FROM user_collection uc
      JOIN user_profiles up
        ON up.user_id = uc.user_id
      WHERE uc.edition_id = ?
        AND up.is_public = 1
        AND up.username IS NOT NULL
        AND up.username != ''
      ORDER BY up.username COLLATE NOCASE
    `).bind(editionId).all();

    const wantlistMembers = await env.DB.prepare(`
      SELECT
        up.username,
        up.display_name,
        up.avatar_url
      FROM user_wantlist w
      JOIN user_profiles up
        ON up.user_id = w.user_id
      WHERE w.edition_id = ?
        AND up.is_public = 1
        AND up.username IS NOT NULL
        AND up.username != ''
      ORDER BY up.username COLLATE NOCASE
    `).bind(editionId).all();

    return Response.json({
      success: true,
      owners: owners.results || [],
      wantlist: wantlistMembers.results || [],
      owner_count: (owners.results || []).length,
      wantlist_count: (wantlistMembers.results || []).length
    });

  } catch (error) {
    console.error("Edition community error:", error);

    return Response.json(
      { error: "Could not load community information." },
      { status: 500 }
    );
  }
}
