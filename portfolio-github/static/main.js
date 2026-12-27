// Shared script for every page.
document.addEventListener("DOMContentLoaded", () => {
  // Fills in the footer year automatically.
  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  buildVine();
});

/* ========== Vine with falling leaves ========== */
function buildVine() {
  const vine = document.getElementById("vine");
  if (!vine) return;

  const NS = "http://www.w3.org/2000/svg";
  const W = 1000;          // virtual width of the vine path
  const H = 70;            // height in px (matches .vine in CSS)
  const LEAF_COUNT = 30;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // The vine's wavy centerline. Leaves use the same function so they sit on it.
  const yAt = (x) => 24 + 12 * Math.sin((x / W) * Math.PI * 2 * 5);

  // --- Draw the vine ---
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("class", "vine-svg");

  let d = "";
  for (let x = 0; x <= W; x += 10) {
    d += (x === 0 ? "M" : "L") + x + " " + yAt(x).toFixed(1) + " ";
  }
  const path = document.createElementNS(NS, "path");
  path.setAttribute("d", d);
  path.setAttribute("class", "vine-stem");
  svg.appendChild(path);
  vine.appendChild(svg);

  // --- Add leaves ---
  // Mostly greens, with a few warm autumn colors mixed in.
  const colors = [
    "#AACC96", "#25533F", "#A8B338", "#AACC96", "#25533F", "#A8B338",
    "#E8844A", "#EFCE7B", "#F4BEAE", "#FF7BAC"
  ];

  const leaves = [];
  for (let i = 0; i < LEAF_COUNT; i++) {
    const x = (i + 0.5 + (Math.random() - 0.5) * 0.6) * (W / LEAF_COUNT);
    const size = 16 + Math.random() * 12;
    const above = i % 2 === 0;
    const leaf = document.createElement("span");
    leaf.className = "leaf";
    leaf.style.left = (x / W) * 100 + "%";
    leaf.style.top = (yAt(x) + (above ? -size : 2)) + "px";
    leaf.style.width = size + "px";
    leaf.style.height = size + "px";
    leaf.style.background = colors[Math.floor(Math.random() * colors.length)];
    leaf.style.setProperty("--rot", (above ? -1 : 1) * (20 + Math.random() * 50) + "deg");
    leaf.dataset.state = "attached";
    vine.appendChild(leaf);
    leaves.push(leaf);
  }

  // --- Dropping a leaf ---
  function dropLeaf(leaf) {
    if (reduceMotion || leaf.dataset.state !== "attached") return;
    leaf.dataset.state = "falling";
    leaf.style.setProperty("--drift", (Math.random() * 160 - 80) + "px");
    leaf.style.setProperty("--fall-time", (2.2 + Math.random() * 1.6) + "s");
    leaf.classList.add("falling");

    leaf.addEventListener("animationend", () => {
      leaf.classList.remove("falling");
      leaf.classList.add("gone");
      leaf.dataset.state = "gone";

      // Grow a new leaf back after a few seconds.
      setTimeout(() => {
        leaf.classList.remove("gone");
        leaf.classList.add("regrow");
        leaf.addEventListener("animationend", () => {
          leaf.classList.remove("regrow");
          leaf.dataset.state = "attached";
        }, { once: true });
      }, 3500 + Math.random() * 2000);
    }, { once: true });
  }

  // Hovering (or dragging a finger) along the vine shakes loose nearby leaves.
  function shake(e) {
    leaves.forEach((leaf) => {
      if (leaf.dataset.state !== "attached") return;
      const r = leaf.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      if (Math.hypot(dx, dy) < 55) dropLeaf(leaf);
    });
  }
  vine.addEventListener("pointermove", shake);
  vine.addEventListener("pointerdown", shake);
}