window.addEventListener("load", async () => {
  if (!window.Clerk) {
    console.error("Clerk failed to load.");
    return;
  }

  await window.Clerk.load();

  console.log("Clerk initialized successfully.");
});
