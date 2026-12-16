// Copyright (c) 2026 Shane Smith / Sassy Consulting LLC. All rights reserved.
// Proprietary source. This notice is Copyright Management Information (17 U.S.C. 1202); removal or alteration prohibited.
// Moved out of store.html so the CSP can drop 'unsafe-inline' for scripts. Runs at the
// same point in the document as the inline block it replaced (classic, not deferred).

(function () {
  // Catalog is fetched from /api/catalog, which derives purchasability from the
  // same variant resolution /api/checkout performs. Nothing about which SKUs are
  // buyable is hardcoded here any more — set an LS_VARIANT_* secret, deploy, and
  // this page corrects itself on the next load. The markup ships in its buy
  // state (both SKUs are wired) so visitors never see a flash of "offline"; an
  // unwired SKU is flipped back to the contact-link state here. A failed fetch
  // leaves the href pointing at /contact, so the button still goes somewhere.
  var CATALOG = {};

  function applyCatalog(products) {
    document.querySelectorAll("[data-product]").forEach(function (card) {
      var slug  = card.getAttribute("data-product");
      var entry = products[slug];
      if (!entry) return;
      var cta  = card.querySelector("[data-cta]");
      var note = card.querySelector("[data-offline-note]");
      if (entry.purchasable) {
        CATALOG[slug] = { name: entry.name, price: entry.price || "" };
        if (note) note.style.display = "none";
        if (cta) {
          cta.setAttribute("data-buy", slug);
          cta.textContent = cta.getAttribute("data-label-buy") || ("Buy " + entry.name);
          if (cta.tagName === "A") cta.removeAttribute("href");
          cta.style.cursor = "pointer";
        }
      } else {
        delete CATALOG[slug];
        if (note) note.style.display = "";
        if (cta) {
          cta.removeAttribute("data-buy");
          if (cta.tagName === "A") cta.setAttribute("href", "/contact?product=" + encodeURIComponent(slug));
        }
      }
    });
  }

  var modal    = document.getElementById("modal");
  var form     = document.getElementById("checkout-form");
  var emailEl  = document.getElementById("email");
  var subEl    = document.getElementById("modal-sub");
  var titleEl  = document.getElementById("modal-title");
  var errorEl  = document.getElementById("modal-error");
  var submitBt = document.getElementById("submit-btn");
  var current  = null;
  var lastFocus = null;

  function openModal(product) {
    if (!CATALOG[product]) return;
    current = product;
    var p = CATALOG[product];
    titleEl.textContent = "Buy " + p.name;
    subEl.innerHTML = "One-time payment of <span class=\"modal-price\">" + p.price + "</span> · own it forever.";
    errorEl.style.display = "none";
    submitBt.disabled = false;
    submitBt.textContent = "Continue to payment";
    lastFocus = document.activeElement;
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
    setTimeout(function () { emailEl.focus(); }, 50);
  }

  function closeModal() {
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
    current = null;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  // Delegated so buttons promoted to buy-state by applyCatalog() are live too,
  // without rebinding. A [data-cta] that never gained data-buy stays a plain
  // link to /contact and is not intercepted here.
  document.addEventListener("click", function (e) {
    var btn = e.target.closest ? e.target.closest("[data-buy]") : null;
    if (!btn) return;
    e.preventDefault();
    openModal(btn.getAttribute("data-buy"));
  });

  document.getElementById("modal-close").addEventListener("click", closeModal);
  modal.addEventListener("click", function (e) { if (e.target === modal) closeModal(); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && modal.classList.contains("open")) closeModal();
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!current) return;
    var email = emailEl.value.trim();
    errorEl.style.display = "none";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errorEl.textContent = "Enter a valid email address.";
      errorEl.style.display = "block";
      return;
    }
    submitBt.disabled = true;
    submitBt.textContent = "Redirecting to Lemon Squeezy…";

    fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ product: current, email: email })
    })
      .then(function (res) { return res.json().then(function (d) { return { ok: res.ok, data: d }; }); })
      .then(function (r) {
        var url = r.data && r.data.checkout_url;
        if (!r.ok || !url) throw new Error((r.data && r.data.error) || "Checkout failed");
        // Full redirect. Checkout URLs are signed: appending embed=1 for the
        // lemon.js overlay invalidated the signature ("Invalid signature").
        window.location.href = url;
      })
      .catch(function (err) {
        errorEl.textContent = err.message || "Something went wrong, please try again.";
        errorEl.style.display = "block";
        submitBt.disabled = false;
        submitBt.textContent = "Continue to payment";
      });
  });

  // Load the live catalog, reconcile the cards, then honour the deep link.
  // /store?buy=<product> opens the modal pre-selected — this is how legacy
  // buyProduct() buttons on the product pages reach checkout. The deep link is
  // resolved only after applyCatalog() so it cannot open a modal for a SKU that
  // would 503, and a buyer who deep-linked to an unwired SKU is handed the
  // contact route instead of a dead form.
  function deepLink() {
    try {
      var q = new URLSearchParams(window.location.search).get("buy");
      if (!q) return;
      if (CATALOG[q]) openModal(q);
      else if (document.querySelector('[data-product="' + q.replace(/"/g, "") + '"]')) {
        window.location.replace("/contact?product=" + encodeURIComponent(q));
      }
    } catch (_) {}
  }

  fetch("/api/catalog", { credentials: "omit" })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) { if (d && d.products) applyCatalog(d.products); })
    .catch(function () { /* keep the shipped honest state */ })
    .then(deepLink);
})();
