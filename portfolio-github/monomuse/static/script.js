/* =========================================================
   MonoMuse — site script
   One file, every feature guards on the elements it needs,
   so it is safe to load on every page.
   ========================================================= */
(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  /* ---------- Shared data ---------- */
  const TICKET_TYPES = [
    { id: "general", name: "General", price: 15, desc: "Access to all standard exhibitions" },
    { id: "student", name: "Student", price: 10, desc: "Discounted entry with a valid student ID" },
    { id: "member", name: "Member", price: 0, desc: "Free entry for members. Bring your member ID." },
  ];
  const MEMBERSHIP_PRICE = 40;
  const MAX_PER_ORDER = 10;
  const BOOKING_WINDOW_DAYS = 90;
  // Opening hours by weekday (0 = Sunday). null = closed. [open, close] in 24h.
  const HOURS = { 0: [11, 17], 1: null, 2: [10, 18], 3: [10, 18], 4: [10, 18], 5: [10, 18], 6: [10, 20] };
  const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  /* ---------- Helpers ---------- */
  const memoryStore = {};
  const store = {
    get(key) {
      try { return JSON.parse(localStorage.getItem(key)); } catch { return memoryStore[key] ?? null; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch { memoryStore[key] = value; }
    },
    remove(key) {
      try { localStorage.removeItem(key); } catch { delete memoryStore[key]; }
    },
  };
  const CART_KEY = "monomuse.cart.v2";
  const ORDER_KEY = "monomuse.lastOrder.v2";

  const pad = (n) => String(n).padStart(2, "0");
  const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseISO = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const money = (n) => "$" + Number(n).toLocaleString("en-US");
  const fmtLong = (d) => d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const fmtHour = (h) => (h === 12 ? "12 PM" : h > 12 ? `${h - 12} PM` : `${h} AM`);
  const hoursLabel = (d) => { const h = HOURS[d.getDay()]; return h ? `${fmtHour(h[0])} – ${fmtHour(h[1])}` : "Closed"; };
  const typeById = (id) => TICKET_TYPES.find((t) => t.id === id);

  /* ---------- Availability (deterministic, so every day has data) ---------- */
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function availability(date, now = new Date()) {
    const today = startOfDay(now);
    const day = startOfDay(date);
    const last = new Date(today); last.setDate(last.getDate() + BOOKING_WINDOW_DAYS);
    const hrs = HOURS[day.getDay()];
    if (day < today) return { status: "past", left: 0 };
    if (day > last) return { status: "far", left: 0 };
    if (!hrs) return { status: "closed", left: 0 };
    if (+day === +today && now.getHours() >= hrs[1]) return { status: "past", left: 0 };
    const cap = day.getDay() === 6 ? 120 : day.getDay() === 0 ? 90 : 60;
    const h = hash(toISO(day));
    let left = cap - Math.floor(cap * (0.15 + (h % 70) / 100));
    if (h % 11 === 0) left = 0;
    if (left === 0) return { status: "soldout", left: 0 };
    return { status: left <= 15 ? "low" : "open", left };
  }
  const isBookable = (date) => ["open", "low"].includes(availability(date).status);

  /* ---------- Cart ---------- */
  const emptyCart = () => ({ date: null, items: { general: 0, student: 0, member: 0 } });
  function loadCart() {
    const c = store.get(CART_KEY);
    if (!c || typeof c !== "object") return emptyCart();
    return { date: c.date || null, items: { ...emptyCart().items, ...(c.items || {}) } };
  }
  const saveCart = (c) => store.set(CART_KEY, c);
  const cartCount = (c) => Object.values(c.items).reduce((a, b) => a + b, 0);
  const ticketSubtotal = (c) => TICKET_TYPES.reduce((sum, t) => sum + t.price * (c.items[t.id] || 0), 0);

  /* ---------- Site chrome ---------- */
  function setupNav() {
    const header = $(".site-header");
    const toggle = $(".nav-toggle");
    if (!header || !toggle) return;
    const set = (open) => {
      header.classList.toggle("nav-open", open);
      toggle.setAttribute("aria-expanded", String(open));
    };
    toggle.addEventListener("click", () => set(!header.classList.contains("nav-open")));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") set(false); });
    document.addEventListener("click", (e) => { if (!header.contains(e.target)) set(false); });
    window.matchMedia("(min-width: 861px)").addEventListener("change", () => set(false));
  }

  function setupCartBadge() {
    const n = cartCount(loadCart());
    $$("[data-cart-count]").forEach((el) => { el.textContent = n > 0 ? n : ""; });
  }

  function setupYear() {
    $$("[data-year]").forEach((el) => { el.textContent = new Date().getFullYear(); });
  }

  function setupReveal() {
    const els = $$(".reveal");
    if (!els.length) return;
    if (!("IntersectionObserver" in window)) { els.forEach((e) => e.classList.add("in")); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
    }, { threshold: 0.12 });
    els.forEach((e) => io.observe(e));
  }

  /* ---------- Home ---------- */
  function setupGreeting() {
    const el = $("#greeting");
    if (!el) return;
    const h = new Date().getHours();
    const msg = h < 5 || h >= 20 ? "Good night" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
    el.textContent = `${msg}, welcome to MonoMuse Museum`;
  }

  function setupHours() {
    const now = new Date();
    const dow = now.getDay();
    $$("[data-days]").forEach((li) => {
      if (li.dataset.days.split(",").map(Number).includes(dow)) {
        li.classList.add("is-today");
        li.setAttribute("aria-label", li.textContent.trim() + " (today)");
      }
    });
    const status = $("#open-status");
    if (!status) return;
    const today = HOURS[dow];
    const hr = now.getHours() + now.getMinutes() / 60;
    if (today && hr >= today[0] && hr < today[1]) {
      status.classList.add("is-open");
      status.textContent = `Open today until ${fmtHour(today[1])}`;
      return;
    }
    let next = null;
    for (let i = 0; i < 8 && !next; i++) {
      const d = new Date(now); d.setDate(d.getDate() + i);
      const h = HOURS[d.getDay()];
      if (!h) continue;
      if (i === 0 && hr >= h[1]) continue;
      next = { d, h, i };
    }
    status.textContent = next
      ? `Closed now · Opens ${next.i === 0 ? "today" : next.i === 1 ? "tomorrow" : DAY_NAMES[next.d.getDay()]} at ${fmtHour(next.h[0])}`
      : "Closed";
  }

  function setupReadToggle() {
    const btn = $("#read-toggle");
    const more = $("#long-text");
    if (!btn || !more) return;
    btn.addEventListener("click", () => {
      const open = more.hidden;
      more.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
      btn.textContent = open ? "Read less" : "Read more";
    });
  }

  /* ---------- Map (Explore) ---------- */
  function setupMap() {
    const el = $("#map");
    if (!el) return;
    if (typeof L === "undefined") {
      el.innerHTML = '<p class="map-fallback">The map could not load. Use the directions links beside it instead.</p>';
      return;
    }
    const pos = [40.4390, -79.9480];
    const map = L.map(el, { scrollWheelZoom: false }).setView(pos, 14);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    L.marker(pos).addTo(map).bindPopup("<strong>MonoMuse Museum</strong><br>1 Schenley Park<br>Pittsburgh, PA 15213").openPopup();
    map.on("click", () => map.scrollWheelZoom.enable());
    setTimeout(() => map.invalidateSize(), 250);
  }

  /* ---------- Carousel (Exhibitions) ---------- */
  function setupCarousel() {
    const root = $("[data-carousel]");
    if (!root) return;
    const slides = $$(".carousel-slide", root);
    const dotsWrap = $(".carousel-dots", root);
    if (!slides.length) return;
    let index = 0, timer = null;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const dots = slides.map((_, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("aria-label", `Show slide ${i + 1} of ${slides.length}`);
      b.addEventListener("click", () => { go(i); restart(); });
      dotsWrap.appendChild(b);
      return b;
    });
    function go(i) {
      index = (i + slides.length) % slides.length;
      slides.forEach((s, n) => { s.classList.toggle("is-active", n === index); s.setAttribute("aria-hidden", String(n !== index)); });
      dots.forEach((d, n) => d.setAttribute("aria-current", String(n === index)));
    }
    const stop = () => { clearInterval(timer); timer = null; };
    const start = () => { if (!reduce && !timer) timer = setInterval(() => go(index + 1), 6000); };
    const restart = () => { stop(); start(); };

    $(".prev", root).addEventListener("click", () => { go(index - 1); restart(); });
    $(".next", root).addEventListener("click", () => { go(index + 1); restart(); });
    root.addEventListener("mouseenter", stop);
    root.addEventListener("mouseleave", start);
    root.addEventListener("focusin", stop);
    root.addEventListener("focusout", start);
    root.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") { go(index - 1); restart(); }
      if (e.key === "ArrowRight") { go(index + 1); restart(); }
    });
    let x0 = null;
    root.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; stop(); }, { passive: true });
    root.addEventListener("touchend", (e) => {
      if (x0 !== null) {
        const dx = e.changedTouches[0].clientX - x0;
        if (Math.abs(dx) > 40) go(index + (dx < 0 ? 1 : -1));
      }
      x0 = null; start();
    });
    go(0); start();
  }

  /* ---------- Tickets ---------- */
  function setupTickets() {
    const calEl = $("#calendar");
    if (!calEl) return;

    const cart = loadCart();
    const today = startOfDay(new Date());
    const lastDay = new Date(today); lastDay.setDate(lastDay.getDate() + BOOKING_WINDOW_DAYS);

    // Drop a stale/invalid saved date
    if (cart.date && !isBookable(parseISO(cart.date))) { cart.date = null; cart.items = emptyCart().items; }

    let view = cart.date ? parseISO(cart.date) : new Date(today);
    view = new Date(view.getFullYear(), view.getMonth(), 1);

    const title = $("#cal-title"), grid = $("#cal-grid"), prev = $("#cal-prev"), next = $("#cal-next");
    const rows = $("#ticket-rows"), lockWrap = $("#ticket-lock");
    const sumDate = $("#sum-date"), sumLines = $("#sum-lines"), sumTotal = $("#sum-total"), cont = $("#continue-btn"), contHint = $("#continue-hint");

    const maxAllowed = () => {
      if (!cart.date) return 0;
      return Math.min(MAX_PER_ORDER, availability(parseISO(cart.date)).left);
    };

    function renderCalendar() {
      title.textContent = view.toLocaleDateString("en-US", { month: "long", year: "numeric" });
      prev.disabled = view <= new Date(today.getFullYear(), today.getMonth(), 1);
      next.disabled = view >= new Date(lastDay.getFullYear(), lastDay.getMonth(), 1);
      grid.innerHTML = "";
      ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].forEach((d) => {
        const h = document.createElement("div"); h.className = "cal-dow"; h.textContent = d; h.setAttribute("aria-hidden", "true"); grid.appendChild(h);
      });
      for (let i = 0; i < view.getDay(); i++) { const b = document.createElement("div"); b.className = "cal-blank"; grid.appendChild(b); }
      const days = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
      for (let n = 1; n <= days; n++) {
        const d = new Date(view.getFullYear(), view.getMonth(), n);
        const a = availability(d);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "cal-day";
        const iso = toISO(d);
        btn.dataset.date = iso;
        let meta = "", label = fmtLong(d);
        if (a.status === "closed") { meta = "Closed"; label += ", museum closed"; }
        else if (a.status === "soldout") { meta = "Sold out"; label += ", sold out"; }
        else if (a.status === "past" || a.status === "far") { meta = ""; label += a.status === "past" ? ", unavailable" : ", not yet on sale"; }
        else { meta = `${a.left} left`; label += `, ${a.left} tickets left`; }
        btn.innerHTML = `<span class="cal-num">${n}</span><span class="cal-meta">${meta}</span>`;
        btn.setAttribute("aria-label", label);
        if (+d === +today) btn.classList.add("is-today");
        if (a.status === "low") btn.classList.add("is-low");
        if (!["open", "low"].includes(a.status)) btn.disabled = true;
        if (cart.date === iso) { btn.classList.add("is-selected"); btn.setAttribute("aria-pressed", "true"); }
        else btn.setAttribute("aria-pressed", "false");
        btn.addEventListener("click", () => selectDate(iso));
        grid.appendChild(btn);
      }
    }

    function selectDate(iso) {
      cart.date = iso;
      clamp();
      saveCart(cart);
      renderAll();
    }

    function clamp() {
      let allowed = maxAllowed();
      let total = cartCount(cart);
      // trim from the end of the list until we fit
      for (const t of [...TICKET_TYPES].reverse()) {
        while (total > allowed && cart.items[t.id] > 0) { cart.items[t.id]--; total--; }
      }
    }

    function renderRows() {
      rows.innerHTML = "";
      const total = cartCount(cart), allowed = maxAllowed();
      TICKET_TYPES.forEach((t) => {
        const qty = cart.items[t.id] || 0;
        const row = document.createElement("div");
        row.className = "ticket-row";
        row.innerHTML = `
          <div>
            <h4>${t.name} <span class="price">${t.price === 0 ? "Free" : money(t.price)}</span></h4>
            <p>${t.desc}</p>
          </div>
          <div class="stepper" role="group" aria-label="${t.name} tickets">
            <button type="button" data-act="dec" aria-label="Remove one ${t.name} ticket" ${qty <= 0 ? "disabled" : ""}>&minus;</button>
            <output aria-live="polite">${qty}</output>
            <button type="button" data-act="inc" aria-label="Add one ${t.name} ticket" ${total >= allowed ? "disabled" : ""}>+</button>
          </div>`;
        $('[data-act="dec"]', row).addEventListener("click", () => change(t.id, -1));
        $('[data-act="inc"]', row).addEventListener("click", () => change(t.id, +1));
        rows.appendChild(row);
      });
      lockWrap.classList.toggle("locked", !cart.date);
      $("#ticket-hint").textContent = cart.date
        ? (maxAllowed() < MAX_PER_ORDER ? `Only ${maxAllowed()} tickets left for this day.` : `Up to ${MAX_PER_ORDER} tickets per order.`)
        : "Pick a date above to choose tickets.";
    }

    function change(id, delta) {
      const total = cartCount(cart);
      if (delta > 0 && total >= maxAllowed()) return;
      cart.items[id] = Math.max(0, (cart.items[id] || 0) + delta);
      saveCart(cart);
      renderRows(); renderSummary(); setupCartBadge();
    }

    function renderSummary() {
      const count = cartCount(cart);
      if (cart.date) {
        const d = parseISO(cart.date), a = availability(d);
        sumDate.innerHTML = `<b>${fmtLong(d)}</b>Open ${hoursLabel(d)} · ${a.left} tickets left`;
      } else {
        sumDate.innerHTML = "<b>No date selected</b>Choose a day from the calendar.";
      }
      sumLines.innerHTML = "";
      if (!count) {
        sumLines.innerHTML = '<li class="muted"><span>No tickets yet</span><span></span></li>';
      } else {
        TICKET_TYPES.forEach((t) => {
          const q = cart.items[t.id];
          if (q) {
            const li = document.createElement("li");
            li.innerHTML = `<span>${t.name} × ${q}</span><span>${money(t.price * q)}</span>`;
            sumLines.appendChild(li);
          }
        });
      }
      sumTotal.textContent = money(ticketSubtotal(cart));
      const ready = !!cart.date && count > 0;
      cont.setAttribute("aria-disabled", String(!ready));
      cont.tabIndex = ready ? 0 : -1;
      cont.href = ready ? "checkout.html" : "#";
      contHint.textContent = ready ? "Add-ons and payment come next." : !cart.date ? "Select a date to continue." : "Add at least one ticket to continue.";
    }

    function renderAll() { renderCalendar(); renderRows(); renderSummary(); setupCartBadge(); }

    cont.addEventListener("click", (e) => { if (cont.getAttribute("aria-disabled") === "true") e.preventDefault(); });
    prev.addEventListener("click", () => { view = new Date(view.getFullYear(), view.getMonth() - 1, 1); renderCalendar(); });
    next.addEventListener("click", () => { view = new Date(view.getFullYear(), view.getMonth() + 1, 1); renderCalendar(); });

    clamp(); saveCart(cart); renderAll();
  }

  /* ---------- Checkout ---------- */
  function setupCheckout() {
    const form = $("#checkout-form");
    if (!form) return;

    const cart = loadCart();
    const layout = $("#checkout-layout"), emptyEl = $("#checkout-empty"), confirmEl = $("#confirmation");
    const stepsEls = $$(".steps li");

    const valid = cart.date && isBookable(parseISO(cart.date)) && cartCount(cart) > 0;
    if (!valid) {
      if (cart.date && !isBookable(parseISO(cart.date))) $("#empty-msg").textContent = "The date you picked is no longer available. Please choose another day.";
      emptyEl.hidden = false;
      return;
    }
    layout.hidden = false;

    const state = { membership: false, donation: 0 };
    const els = {
      lines: $("#co-lines"), total: $("#co-total"), date: $("#co-date"), submit: $("#submit-btn"),
      memberId: $("#member-id-field"), payment: $("#payment-fieldset"), donationCustom: $("#donation-custom"),
    };
    const hasMemberTickets = () => cart.items.member > 0;
    const grandTotal = () => ticketSubtotal(cart) + (state.membership ? MEMBERSHIP_PRICE : 0) + state.donation;

    function renderSummary() {
      const d = parseISO(cart.date);
      els.date.innerHTML = `<b>${fmtLong(d)}</b>Open ${hoursLabel(d)}`;
      els.lines.innerHTML = "";
      const add = (l, r, cls = "") => { const li = document.createElement("li"); if (cls) li.className = cls; li.innerHTML = `<span>${l}</span><span>${r}</span>`; els.lines.appendChild(li); };
      TICKET_TYPES.forEach((t) => { const q = cart.items[t.id]; if (q) add(`${t.name} × ${q}`, money(t.price * q)); });
      if (state.membership) add("MonoMuse membership", money(MEMBERSHIP_PRICE));
      if (state.donation > 0) add("Donation", money(state.donation));
      const total = grandTotal();
      els.total.textContent = money(total);
      els.submit.textContent = total > 0 ? `Complete purchase · ${money(total)}` : "Confirm free tickets";
      // Payment only needed when something costs money
      els.payment.hidden = total === 0;
      els.memberId.hidden = !(hasMemberTickets() && !state.membership);
    }

    // Membership
    $("#membership").addEventListener("change", (e) => { state.membership = e.target.checked; renderSummary(); });

    // Donation chips + custom amount
    const chips = $$("[data-donate]");
    const setDonation = (n) => {
      state.donation = n;
      chips.forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.donate !== "custom" && Number(c.dataset.donate) === n && !els.donationCustom.value)));
      renderSummary();
    };
    chips.forEach((c) => c.addEventListener("click", () => {
      if (c.dataset.donate === "custom") { els.donationCustom.focus(); return; }
      els.donationCustom.value = "";
      setDonation(Number(c.dataset.donate));
    }));
    els.donationCustom.addEventListener("input", () => {
      const n = Math.max(0, Math.min(10000, Math.floor(Number(els.donationCustom.value) || 0)));
      chips.forEach((c) => c.setAttribute("aria-pressed", "false"));
      state.donation = n;
      renderSummary();
    });

    // Input formatting
    const card = $("#card-number"), exp = $("#card-exp"), cvc = $("#card-cvc"), zip = $("#card-zip");
    card.addEventListener("input", () => {
      const digits = card.value.replace(/\D/g, "").slice(0, 16);
      card.value = digits.replace(/(.{4})/g, "$1 ").trim();
    });
    exp.addEventListener("input", (e) => {
      let v = exp.value.replace(/\D/g, "").slice(0, 4);
      if (e.inputType !== "deleteContentBackward" && v.length >= 2) v = v.slice(0, 2) + " / " + v.slice(2);
      exp.value = v;
    });
    cvc.addEventListener("input", () => { cvc.value = cvc.value.replace(/\D/g, "").slice(0, 4); });
    zip.addEventListener("input", () => { zip.value = zip.value.replace(/\D/g, "").slice(0, 5); });

    // Validation
    const rules = {
      name: (v) => (v.trim().length < 2 ? "Please enter your full name." : ""),
      email: (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? "" : "Please enter a valid email address."),
      "member-id": (v) => (v.trim().length < 3 ? "Enter your member ID, or add a membership above." : ""),
      "card-name": (v) => (v.trim().length < 2 ? "Enter the name on the card." : ""),
      "card-number": (v) => (v.replace(/\D/g, "").length === 16 ? "" : "Enter a 16-digit card number."),
      "card-exp": (v) => {
        const m = v.match(/^(\d{2}) \/ (\d{2})$/);
        if (!m) return "Use the format MM / YY.";
        const mm = +m[1], yy = 2000 + +m[2];
        if (mm < 1 || mm > 12) return "Month must be 01–12.";
        const now = new Date();
        if (yy < now.getFullYear() || (yy === now.getFullYear() && mm < now.getMonth() + 1)) return "This card has expired.";
        return "";
      },
      "card-cvc": (v) => (/^\d{3,4}$/.test(v) ? "" : "Enter the 3 or 4 digit code."),
      "card-zip": (v) => (/^\d{5}$/.test(v) ? "" : "Enter a 5-digit ZIP code."),
    };
    function validateField(input) {
      const rule = rules[input.id];
      if (!rule || input.closest("[hidden]")) return "";
      const msg = rule(input.value);
      const errEl = $("#err-" + input.id);
      input.setAttribute("aria-invalid", msg ? "true" : "false");
      if (errEl) errEl.textContent = msg;
      return msg;
    }
    $$("input[id]", form).forEach((i) => {
      if (rules[i.id]) {
        i.addEventListener("blur", () => { if (i.value || i.getAttribute("aria-invalid")) validateField(i); });
        i.addEventListener("input", () => { if (i.getAttribute("aria-invalid") === "true") validateField(i); });
      }
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      let firstBad = null;
      $$("input[id]", form).forEach((i) => { if (validateField(i) && !firstBad) firstBad = i; });
      if (firstBad) { firstBad.focus(); return; }

      els.submit.disabled = true;
      els.submit.textContent = "Processing…";
      setTimeout(() => {
        const id = "MM-" + Math.random().toString(36).slice(2, 8).toUpperCase();
        const order = {
          id, date: cart.date, items: { ...cart.items }, membership: state.membership, donation: state.donation,
          total: grandTotal(), name: $("#name").value.trim(), email: $("#email").value.trim(),
        };
        store.set(ORDER_KEY, order);
        store.remove(CART_KEY);
        showConfirmation(order);
      }, 700);
    });

    function showConfirmation(order) {
      layout.hidden = true;
      confirmEl.hidden = false;
      stepsEls.forEach((s, i) => { s.classList.toggle("is-done", i < 2); s.classList.toggle("is-current", i === 2); });
      const d = parseISO(order.date);
      $("#conf-name").textContent = order.name.split(" ")[0];
      $("#conf-id").textContent = order.id;
      $("#conf-email").textContent = order.email;
      const lines = [];
      TICKET_TYPES.forEach((t) => { const q = order.items[t.id]; if (q) lines.push(`<li><span>${t.name} × ${q}</span><span>${money(t.price * q)}</span></li>`); });
      if (order.membership) lines.push(`<li><span>MonoMuse membership</span><span>${money(MEMBERSHIP_PRICE)}</span></li>`);
      if (order.donation) lines.push(`<li><span>Donation</span><span>${money(order.donation)}</span></li>`);
      lines.push(`<li><strong>Total</strong><strong>${money(order.total)}</strong></li>`);
      $("#conf-receipt").innerHTML = `<li><span>Visit</span><span>${fmtLong(d)}</span></li><li><span>Hours</span><span>${hoursLabel(d)}</span></li>` + lines.join("");
      $("#ics-btn").addEventListener("click", () => downloadICS(order));
      setupCartBadge();
      window.scrollTo({ top: 0, behavior: "smooth" });
      confirmEl.focus();
    }

    function downloadICS(order) {
      const d = parseISO(order.date), h = HOURS[d.getDay()] || [10, 18];
      const stamp = (hour) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(hour)}0000`;
      const ics = [
        "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MonoMuse//Tickets//EN", "BEGIN:VEVENT",
        `UID:${order.id}@monomuse.example`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").split(".")[0]}Z`,
        `DTSTART:${stamp(h[0])}`, `DTEND:${stamp(h[1])}`,
        "SUMMARY:Visit MonoMuse Museum", "LOCATION:1 Schenley Park\\, Pittsburgh\\, PA 15213",
        `DESCRIPTION:Order ${order.id}`, "END:VEVENT", "END:VCALENDAR",
      ].join("\r\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
      a.download = "monomuse-visit.ics";
      document.body.appendChild(a); a.click(); a.remove();
    }

    renderSummary();
  }

  /* ---------- Init ---------- */
  document.addEventListener("DOMContentLoaded", () => {
    setupNav();
    setupYear();
    setupCartBadge();
    setupReveal();
    setupGreeting();
    setupHours();
    setupReadToggle();
    setupMap();
    setupCarousel();
    setupTickets();
    setupCheckout();
  });
})();
