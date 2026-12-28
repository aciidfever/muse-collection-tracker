/* UNDER CONSTRUCTION: set this to false to open the library, magazine and book pages to everyone.
   While it is true, only the admins and the usernames below can see them. */
const LIBRARY_CONSTRUCTION_MODE = true;

const LIBRARY_ADMIN_USER_ID = "user_3MzsFe86YaSXpB6clbILTEBWz7l";
const LIBRARY_ALLOWED_USERNAMES = ["domhoward", "matthewbellamy", "chriswolstenholme"];

if (!LIBRARY_CONSTRUCTION_MODE) document.body.classList.remove("under-construction");

/* called with the sign-in system once it is ready, and again whenever someone signs in or out */
function updateLibraryCover(clerk) {
  const user = clerk?.user;
  const allowed = user && (user.id === LIBRARY_ADMIN_USER_ID || LIBRARY_ALLOWED_USERNAMES.includes(String(user.username || "").toLowerCase()));
  document.body.classList.toggle("under-construction", LIBRARY_CONSTRUCTION_MODE && !allowed);
  if (LIBRARY_CONSTRUCTION_MODE && user && !allowed) {
    checkAdmin(clerk).then(admin => { if (admin && clerk.user?.id === user.id) document.body.classList.remove("under-construction"); });
  }
}
