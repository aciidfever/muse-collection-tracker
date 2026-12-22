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
  let timer = null, retryTimer = null;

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
    // work only on the names waiting right now; anything added while we fetch gets its own pass
    const batch = new Map(waiting);
    batch.forEach((imgs, name) => waiting.delete(name));
    const names = [...batch.keys()].filter(n => !(n in known));

    for (let i = 0; i < names.length; i += 50) {
      const part = names.slice(i, i + 50);
      try {
        const response = await fetch("/api/profile-frame?usernames=" + encodeURIComponent(part.join(",")));
        const data = await response.json();
        part.forEach(n => { known[n] = (data.frames && data.frames[n]) || ""; });
      } catch (error) {
        // don't remember a failed lookup: let the next scan try again
        part.forEach(n => { (batch.get(n) || []).forEach(img => { delete img.dataset.frameSeen; }); });
        if (!retryTimer) retryTimer = setTimeout(() => { retryTimer = null; scan(); }, 3000);
      }
    }

    batch.forEach((imgs, name) => {
      if (known[name]) imgs.forEach(img => paint(img, known[name]));
    });
    if (waiting.size && !timer) timer = setTimeout(flush, 60);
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

  // Picture frames sit outside the photo, so the ring size depends on the avatar size.
  const PICTURE_FRAMES = { soundwave: 0.11, signalblack: 0.11 };
  const OVERLAYS = { soundwave: "/images/frames/soundwave.png", signalblack: "/images/frames/signalblack.png" };

  function removeOverlayIfStale(img, frame) {
    const o = img.nextElementSibling;
    if (o && o.classList.contains("frame-overlay") && o.dataset.frame !== frame) o.remove();
  }

  // The ring is drawn on top of the photo by a small sibling element.
  function placeOverlay(img, frame) {
    if (!OVERLAYS[frame] || !img.parentNode) return;
    let o = img.nextElementSibling;
    if (!o || !o.classList.contains("frame-overlay")) {
      o = document.createElement("span");
      o.className = "frame-overlay";
      o.setAttribute("aria-hidden", "true");
      img.insertAdjacentElement("afterend", o);
    }
    o.dataset.frame = frame;
    // Anchor the ring to the avatar's own parent so it scrolls and clips with it.
    if (getComputedStyle(img.parentNode).position === "static") img.parentNode.style.position = "relative";
    o.style.backgroundImage = 'url("' + OVERLAYS[frame] + '")';
    // Measure against wherever the overlay really lands, so transformed or scrolled parents are handled.
    o.style.left = "0px";
    o.style.top = "0px";
    o.style.width = img.offsetWidth + "px";
    o.style.height = img.offsetHeight + "px";
    const a = img.getBoundingClientRect();
    const b = o.getBoundingClientRect();
    o.style.left = Math.round(a.left - b.left) + "px";
    o.style.top = Math.round(a.top - b.top) + "px";
  }

  function fitPictureFrame(img) {
    const match = /\bframe-(\w+)\b/.exec(img.className);
    const ratio = match && PICTURE_FRAMES[match[1]];
    removeOverlayIfStale(img, match && match[1]);
    if (!ratio) {
      if (img.dataset.pictureFit) {
        img.style.removeProperty("padding");
        img.style.removeProperty("margin");
        delete img.dataset.pictureFit;
      }
      return;
    }

    img.style.removeProperty("padding");
    img.style.removeProperty("margin");

    const size = img.getBoundingClientRect().width;
    if (!size) return;

    const pad = Math.round(size * ratio);
    img.style.setProperty("padding", pad + "px", "important");
    img.style.setProperty("margin", "-" + pad + "px", "important");
    img.dataset.pictureFit = "1";
    placeOverlay(img, match[1]);

    if (!img.dataset.pictureLoad) {
      img.dataset.pictureLoad = "1";
      img.addEventListener("load", () => fitPictureFrame(img));
    }
  }

  function fitAll() {
    document
      .querySelectorAll('img[class*="frame-"], img[data-picture-fit]')
      .forEach(fitPictureFrame);
  }

  let fitTimer = null;
  function queueFit() {
    clearTimeout(fitTimer);
    fitTimer = setTimeout(fitAll, 30);
  }

  new MutationObserver(() => { scan(); queueFit(); }).observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class"]
  });

  window.addEventListener("resize", queueFit);
  window.addEventListener("load", queueFit);

  scan();
  queueFit();
})();
