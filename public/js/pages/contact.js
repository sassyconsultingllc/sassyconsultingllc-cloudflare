// Copyright (c) 2026 Shane Smith / Sassy Consulting LLC. All rights reserved.
// Proprietary source. This notice is Copyright Management Information (17 U.S.C. 1202); removal or alteration prohibited.
// Moved out of contact.html so the CSP can drop 'unsafe-inline' for scripts. Runs at the
// same point in the document as the inline block it replaced (classic, not deferred).

// /contact?product=<slug> — pre-fills a checkout-link request so the buyer
// does not have to explain themselves. Slugs match PRODUCTS in src/worker.js.
(function () {
    var PRODUCTS = {
        'sassy-talk':   { name: 'Sassy-Talk',      price: '$3.99' },
        'winforensics':      { name: 'WinForensics-Pro Home',       price: '$29' },
        'winforensics-tech': { name: 'WinForensics-Pro Technician', price: '$149' },
        'mcp-commercial':    { name: 'SassyMCP Commercial License', price: '$99 per seat' }
    };
    var slug;
    try { slug = new URLSearchParams(window.location.search).get('product'); } catch (e) { return; }
    var p = slug && PRODUCTS[slug];
    if (!p) return;

    var notice = document.getElementById('product-notice');
    notice.innerHTML = '<strong>' + p.name + ' &mdash; ' + p.price + ' one-time.</strong><br>' +
        'You can <a href="/store?buy=' + encodeURIComponent(slug) + '">buy it directly by card</a> right now, or send this and we&rsquo;ll reply with a direct checkout link.';
    notice.style.display = 'block';

    var msg = document.getElementById('message');
    if (msg && !msg.value) {
        msg.value = 'I would like a checkout link for ' + p.name + ' (' + p.price + ').';
    }
})();
