/* checkAdmin(clerk) tells whether the signed-in member is an admin. This only decides what a page shows; the server checks every change itself. */
const adminAnswers = new Map();
function checkAdmin(clerk) {
  const id = clerk?.user?.id;
  if (!id) return Promise.resolve(false);
  if (!adminAnswers.has(id)) {
    adminAnswers.set(id, (async () => {
      try {
        const response = await fetch("/api/admin-check", { headers: { Authorization: `Bearer ${await clerk.session.getToken()}` } });
        return response.ok && (await response.json()).admin === true;
      } catch (error) {
        console.error("Admin check error:", error);
        adminAnswers.delete(id); // try again next time
        return false;
      }
    })());
  }
  return adminAnswers.get(id);
}
