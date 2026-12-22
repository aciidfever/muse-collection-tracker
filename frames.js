// Shows each member's chosen avatar frame wherever their avatar appears.
(function () {
  if (window.__museFrames) return;
  window.__museFrames = true;

  if (!document.querySelector('link[href$="frames.css"]')) {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "/frames.css";
    document.head.appendChild(css);
  }

  const known = {};
  const waiting = new Map();
  let timer = null;

  function usernameFor(img) {
    if (img.dataset.frameUser) return img.dataset.frameUser;

    const link = img.closest(".nav-profile-link");
    if (!link) return "";

    try {
      return new URL(link.href, location.href).searchParams.get("username") || "";
    } catch (error) {
      return "";
    }
  }

  function paint(img, frame) {
    if (!/^[a-z]+$/.test(frame || "")) return;
    if (img.dataset.frameApplied === frame) return;

    img.className = img.className.replace(/\bframe-\w+\b/g, "").trim();
    img.classList.add("frame-" + frame);
    img.dataset.frameApplied = frame;

    if (img.getBoundingClientRect().width && img.getBoundingClientRect().width < 80) {
      img.classList.add("frame-sm");
    }
  }

  async function flush() {
    timer = null;
    const names = [...waiting.keys()].filter(n => !(n in known));

    if (names.length) {
      try {
        const response = await fetch(
          "/api/profile-frame?usernames=" + encodeURIComponent(names.join(","))
        );
        const data = await response.json();
        names.forEach(n => { known[n] = (data.frames && data.frames[n]) || ""; });
      } catch (error) {
        names.forEach(n => { known[n] = ""; });
      }
    }

    waiting.forEach((imgs, name) => {
      if (known[name]) imgs.forEach(img => paint(img, known[name]));
    });
    waiting.clear();
  }

  function scan() {
    document
      .querySelectorAll(".nav-profile-link img, img[data-frame-user]")
      .forEach(img => {
        if (img.dataset.frameSeen) return;
        const name = usernameFor(img);
        if (!name) return;

        img.dataset.frameSeen = "1";

        if (name in known) {
          paint(img, known[name]);
          return;
        }

        if (!waiting.has(name)) waiting.set(name, []);
        waiting.get(name).push(img);
        if (!timer) timer = setTimeout(flush, 120);
      });
  }

  new MutationObserver(scan).observe(document.documentElement, {
    childList: true,
    subtree: true
  });

  scan();
})();
