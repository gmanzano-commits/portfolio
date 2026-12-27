// Click-to-enlarge for gallery images (used on the Writing page).
// A clicked graph opens inside a picture frame hung on a colored wall.
document.addEventListener("DOMContentLoaded", () => {
  const thumbs = Array.from(document.querySelectorAll(".graph-slot img"));
  if (!thumbs.length) return;

  // --- Build the overlay once ---
  const overlay = document.createElement("div");
  overlay.className = "lightbox";
  overlay.hidden = true;
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", "Enlarged image");
  overlay.innerHTML = `
    <button class="lightbox-close" type="button" aria-label="Close">&times;</button>
    <button class="lightbox-nav lightbox-prev" type="button" aria-label="Previous image">&#8249;</button>
    <button class="lightbox-nav lightbox-next" type="button" aria-label="Next image">&#8250;</button>
    <figure class="lightbox-frame">
      <div class="lightbox-mat"><img alt="" /></div>
      <figcaption></figcaption>
    </figure>`;
  document.body.appendChild(overlay);

  const bigImg = overlay.querySelector(".lightbox-mat img");
  const caption = overlay.querySelector("figcaption");
  const closeBtn = overlay.querySelector(".lightbox-close");
  const prevBtn = overlay.querySelector(".lightbox-prev");
  const nextBtn = overlay.querySelector(".lightbox-next");

  let current = 0;
  let lastFocused = null;

  // No arrows needed if there's only one image.
  if (thumbs.length < 2) {
    prevBtn.hidden = true;
    nextBtn.hidden = true;
  }

  function show(i) {
    current = (i + thumbs.length) % thumbs.length;
    const thumb = thumbs[current];
    bigImg.src = thumb.currentSrc || thumb.src;
    bigImg.alt = thumb.alt;
    const figcaption = thumb.closest("figure")?.querySelector("figcaption");
    caption.textContent = figcaption ? figcaption.textContent : "";
    caption.hidden = !caption.textContent;
  }

  function open(i) {
    lastFocused = document.activeElement;
    show(i);
    overlay.hidden = false;
    document.body.style.overflow = "hidden";   // stop the page scrolling behind
    closeBtn.focus();
  }

  function close() {
    overlay.hidden = true;
    document.body.style.overflow = "";
    if (lastFocused) lastFocused.focus();
  }

  // --- Thumbnails: click, or Enter/Space when focused ---
  thumbs.forEach((img, i) => {
    img.tabIndex = 0;
    img.setAttribute("role", "button");
    img.addEventListener("click", () => open(i));
    img.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        open(i);
      }
    });
  });

  // --- Overlay controls ---
  closeBtn.addEventListener("click", close);
  prevBtn.addEventListener("click", () => show(current - 1));
  nextBtn.addEventListener("click", () => show(current + 1));

  // Clicking the wall (anywhere except the frame, caption, or buttons) closes it.
  overlay.addEventListener("click", (e) => {
    if (e.target.closest("button, .lightbox-mat, figcaption")) return;
    close();
  });

  document.addEventListener("keydown", (e) => {
    if (overlay.hidden) return;

    if (e.key === "Escape") close();
    else if (e.key === "ArrowLeft" && thumbs.length > 1) show(current - 1);
    else if (e.key === "ArrowRight" && thumbs.length > 1) show(current + 1);
    else if (e.key === "Tab") {
      // Keep keyboard focus inside the overlay while it's open.
      const focusable = Array.from(overlay.querySelectorAll("button")).filter((b) => !b.hidden);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });
});

// Click-to-enlarge gallery for the Designs page.
// Any image inside .art-piece opens in the picture-frame lightbox
// (styled by the .lightbox rules already in styles.css) and the
// arrows / arrow keys flip through every piece on the page.
document.addEventListener("DOMContentLoaded", () => {
  const images = Array.from(document.querySelectorAll(".art-piece img"));
  if (!images.length) return;

  // --- Build the overlay once ---
  const box = document.createElement("div");
  box.className = "lightbox";
  box.hidden = true;
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-label", "Image viewer");
  box.innerHTML = `
    <button class="lightbox-close" type="button" aria-label="Close">&times;</button>
    <button class="lightbox-nav lightbox-prev" type="button" aria-label="Previous image">&lsaquo;</button>
    <figure class="lightbox-frame">
      <div class="lightbox-mat"><img alt="" /></div>
      <figcaption></figcaption>
    </figure>
    <button class="lightbox-nav lightbox-next" type="button" aria-label="Next image">&rsaquo;</button>
  `;
  document.body.appendChild(box);

  const frame = box.querySelector(".lightbox-frame");
  const bigImg = box.querySelector(".lightbox-mat img");
  const caption = box.querySelector("figcaption");
  const closeBtn = box.querySelector(".lightbox-close");
  const prevBtn = box.querySelector(".lightbox-prev");
  const nextBtn = box.querySelector(".lightbox-next");

  let index = 0;
  let lastFocused = null;

  // Only show arrows when there is more than one image.
  if (images.length < 2) {
    prevBtn.hidden = true;
    nextBtn.hidden = true;
  }

  function show(i) {
    index = (i + images.length) % images.length;
    const img = images[index];
    const fig = img.closest(".art-piece");
    const cap = fig && fig.querySelector("figcaption");

    bigImg.src = img.currentSrc || img.src;
    bigImg.alt = img.alt;
    caption.textContent = cap ? cap.textContent : img.alt;

    // Replay the "frame swings in" animation on every slide.
    frame.style.animation = "none";
    void frame.offsetWidth;
    frame.style.animation = "";
  }

  function open(i) {
    lastFocused = document.activeElement;
    show(i);
    box.hidden = false;
    document.body.style.overflow = "hidden";
    closeBtn.focus();
  }

  function close() {
    box.hidden = true;
    document.body.style.overflow = "";
    if (lastFocused && lastFocused.focus) lastFocused.focus();
  }

  // --- Open from the page ---
  images.forEach((img, i) => {
    img.tabIndex = 0;
    img.setAttribute("role", "button");
    img.addEventListener("click", () => open(i));
    img.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        open(i);
      }
    });
  });

  // --- Controls ---
  closeBtn.addEventListener("click", close);
  prevBtn.addEventListener("click", () => show(index - 1));
  nextBtn.addEventListener("click", () => show(index + 1));

  // Clicking the colored wall (not the picture or buttons) closes it.
  box.addEventListener("click", (e) => {
    if (e.target === box) close();
  });

  document.addEventListener("keydown", (e) => {
    if (box.hidden) return;
    if (e.key === "Escape") close();
    else if (e.key === "ArrowLeft" && images.length > 1) show(index - 1);
    else if (e.key === "ArrowRight" && images.length > 1) show(index + 1);
    else if (e.key === "Tab") {
      // Keep keyboard focus inside the viewer.
      const focusable = [closeBtn, prevBtn, nextBtn].filter((b) => !b.hidden);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });

  // Swipe left/right on touch screens.
  let startX = null;
  box.addEventListener("touchstart", (e) => { startX = e.touches[0].clientX; }, { passive: true });
  box.addEventListener("touchend", (e) => {
    if (startX === null || images.length < 2) return;
    const dx = e.changedTouches[0].clientX - startX;
    if (Math.abs(dx) > 50) show(index + (dx < 0 ? 1 : -1));
    startX = null;
  });
});