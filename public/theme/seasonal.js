/*
 * Copyright (c) 2026 Shane Smith / Sassy Consulting LLC. All rights reserved.
 * Proprietary source. This notice is Copyright Management Information (17 U.S.C. 1202); removal or alteration prohibited.
 *
 * Seasonal theme runtime. Loaded synchronously in <head>, before any page CSS,
 * so the theme attribute is on <html> before the first paint (no flash).
 *
 *   - Theme: ?theme= -> localStorage(sc-theme) -> DEFAULT. Syncs across tabs.
 *   - Toggle: press-and-hold the footer element carrying [data-theme-toggle]
 *     (the copyright line), or hold Enter/Space on it, for HOLD_MS.
 *   - Particles:
 *       - Winter: glittery snowfall (colours --sc-snow-1..6);
 *       - Fall: falling autumn leaves (colours --sc-leaf-1..6);
 *       - Skipped entirely under prefers-reduced-motion; paused while tab is hidden.
 *
 * Everything this file injects carries [data-seasonal] so tooling can ignore it.
 * Nothing here may throw into the page: every entry point is guarded.
 * See docs/THEMING.md.
 */
(function () {
  'use strict';

  var THEMES = ['winter', 'fall', 'original'];
  var DEFAULT_THEME = 'winter';
  var KEY = 'sc-theme';
  var HOLD_MS = 700;
  var LABEL = { winter: 'Winter', fall: 'Fall', original: 'Original' };

  var WINTER_FONTS = 'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=DM+Serif+Display:ital@0;1&family=JetBrains+Mono:wght@400;600&display=swap';
  var FALL_FONTS = 'https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght,SOFT,WONK@9..144,400..700,0..100,0..1&family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&display=swap';

  var root = document.documentElement;

  function store(get, value) {
    try {
      if (get) return window.localStorage.getItem(KEY);
      window.localStorage.setItem(KEY, value);
    } catch (e) { /* private mode / blocked storage: theme won't persist */ }
    return null;
  }
  function valid(t) { return THEMES.indexOf(t) !== -1; }

  function resolve() {
    var fromUrl = null;
    try { fromUrl = new URLSearchParams(window.location.search).get('theme'); } catch (e) {}
    if (valid(fromUrl)) { store(false, fromUrl); return fromUrl; }
    var saved = store(true);
    return valid(saved) ? saved : DEFAULT_THEME;
  }

  // ---- 1. Pre-paint ------------------------------------------------------
  var current = resolve();
  root.setAttribute('data-theme', current);
  loadAssets(current);

  function loadAssets(theme) {
    try {
      var fontUrl = theme === 'winter' ? WINTER_FONTS : (theme === 'fall' ? FALL_FONTS : null);
      if (fontUrl && !document.querySelector('link[data-seasonal-font="' + theme + '"]')) {
        var lf = document.createElement('link');
        lf.rel = 'stylesheet';
        lf.href = fontUrl;
        lf.setAttribute('data-seasonal', '');
        lf.setAttribute('data-seasonal-font', theme);
        (document.head || root).appendChild(lf);
      }
      // Safety net for a page missing its static season <link>. Wait until the
      // DOM is parsed: pre-paint, the page's own <link> further down <head> does
      // not exist yet, and injecting here would load every season file twice.
      var cssFile = theme === 'winter' ? '/theme/winter.css' : (theme === 'fall' ? '/theme/fall.css' : null);
      if (cssFile && document.readyState !== 'loading' && !document.querySelector('link[href*="' + cssFile + '"]')) {
        var lc = document.createElement('link');
        lc.rel = 'stylesheet';
        lc.href = cssFile;
        lc.setAttribute('data-seasonal', '');
        lc.setAttribute('data-seasonal-css', theme);
        (document.head || root).appendChild(lc);
      }
    } catch (e) {}
  }

  // ---- 2. Applying a theme -----------------------------------------------
  function apply(theme, persist) {
    if (!valid(theme)) return;
    current = theme;
    root.setAttribute('data-theme', theme);
    if (persist) store(false, theme);
    loadAssets(theme);
    syncThemeColor();
    syncParticles();
    try { window.dispatchEvent(new CustomEvent('sc-themechange', { detail: { theme: theme } })); } catch (e) {}
  }

  var originalThemeColor = null;
  function syncThemeColor() {
    try {
      var meta = document.querySelector('meta[name="theme-color"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.name = 'theme-color';
        meta.setAttribute('data-seasonal', '');
        document.head.appendChild(meta);
      }
      if (originalThemeColor === null) originalThemeColor = meta.getAttribute('content') || '';
      var bg = getComputedStyle(root).getPropertyValue('--sc-bg').trim();
      meta.setAttribute('content', current === 'original' && originalThemeColor ? originalThemeColor : (bg || originalThemeColor || '#0b1320'));
    } catch (e) {}
  }

  // ---- 3. Toggle on the copyright line -----------------------------------
  function findToggles() {
    var marked = document.querySelectorAll('[data-theme-toggle]');
    if (marked.length) return Array.prototype.slice.call(marked);
    // Fallback for a page that has not been marked: the first element in the
    // footer whose own text carries a copyright sign.
    var footer = document.querySelector('footer');
    if (!footer) return [];
    var walker = document.createTreeWalker(footer, NodeFilter.SHOW_TEXT);
    for (var n = walker.nextNode(); n; n = walker.nextNode()) {
      if (/©/.test(n.nodeValue)) return [n.parentElement];
    }
    return [];
  }

  function next() {
    var idx = THEMES.indexOf(current);
    return THEMES[(idx + 1) % THEMES.length];
  }

  function wire(el) {
    if (el.__scWired) return;
    el.__scWired = true;
    el.classList.add('sc-toggle');
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
    el.setAttribute('role', 'button');
    var hint = document.createElement('span');
    hint.className = 'sc-vh';
    hint.setAttribute('data-seasonal', '');
    el.appendChild(hint);
    function describe() {
      var msg = 'Press and hold to switch to the ' + LABEL[next()] + ' theme';
      el.setAttribute('title', msg);
      hint.textContent = ' (' + msg.toLowerCase() + ')';
    }
    describe();
    window.addEventListener('sc-themechange', describe);

    var timer = null, startX = 0, startY = 0, fired = false;
    function start(x, y) {
      cancel();
      fired = false; startX = x; startY = y;
      el.classList.add('sc-holding');
      timer = window.setTimeout(function () {
        timer = null; fired = true;
        el.classList.remove('sc-holding');
        try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) {}
        apply(next(), true);
        toast();
      }, HOLD_MS);
    }
    function cancel() {
      if (timer) { window.clearTimeout(timer); timer = null; }
      el.classList.remove('sc-holding');
    }

    el.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      start(e.clientX, e.clientY);
    });
    el.addEventListener('pointermove', function (e) {
      // A scroll or a drag is not a hold.
      if (timer && (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10)) cancel();
    });
    ['pointerup', 'pointercancel', 'pointerleave', 'blur'].forEach(function (t) { el.addEventListener(t, cancel); });
    // Android raises the long-press context menu at ~500ms; it would steal the hold.
    el.addEventListener('contextmenu', function (e) { if (timer || fired) e.preventDefault(); });
    // A completed hold must not also follow a link the line might sit inside.
    el.addEventListener('click', function (e) { if (fired) { e.preventDefault(); e.stopPropagation(); fired = false; } }, true);

    el.addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); start(0, 0); }
      else if (e.key === ' ') e.preventDefault(); // stop page scroll on held Space
    });
    el.addEventListener('keyup', function (e) { if (e.key === 'Enter' || e.key === ' ') cancel(); });
  }

  var toastEl = null, toastTimer = null;
  function toast() {
    try {
      if (!toastEl) {
        toastEl = document.createElement('div');
        toastEl.className = 'sc-toast';
        toastEl.setAttribute('role', 'status');
        toastEl.setAttribute('aria-live', 'polite');
        toastEl.setAttribute('data-seasonal', '');
        document.body.appendChild(toastEl);
      }
      toastEl.textContent = LABEL[current] + ' theme. Hold © again for ' + LABEL[next()] + '.';
      toastEl.classList.add('sc-toast-on');
      window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(function () { toastEl.classList.remove('sc-toast-on'); }, 3200);
    } catch (e) {}
  }

  // Runtime UI styles. Not theme-scoped: the toggle has to work in every theme,
  // including original. Colours come from tokens with literal fallbacks.
  function injectStyles() {
    if (document.querySelector('style[data-seasonal-ui]')) return;
    var s = document.createElement('style');
    s.setAttribute('data-seasonal', '');
    s.setAttribute('data-seasonal-ui', '');
    s.textContent = [
      '.sc-toggle{cursor:pointer;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;touch-action:manipulation;-webkit-tap-highlight-color:transparent;position:relative}',
      '.sc-toggle:focus-visible{outline:2px solid var(--sc-accent,#38bdf8);outline-offset:3px;border-radius:4px}',
      '.sc-toggle.sc-holding::after{content:"";position:absolute;left:0;bottom:-4px;height:2px;width:100%;background:var(--sc-accent,#38bdf8);transform-origin:left;transform:scaleX(0);animation:sc-hold ' + HOLD_MS + 'ms linear forwards;border-radius:2px;pointer-events:none}',
      '@keyframes sc-hold{to{transform:scaleX(1)}}',
      '.sc-vh{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:nowrap!important;border:0!important}',
      '.sc-toast{position:fixed;left:50%;bottom:max(1.25rem,env(safe-area-inset-bottom));transform:translate(-50%,1rem);opacity:0;pointer-events:none;z-index:2147483000;',
      'max-width:calc(100vw - 2rem);padding:.7rem 1.1rem;border-radius:999px;font:600 .85rem/1.3 var(--sc-font-sans,system-ui,sans-serif);',
      'background:var(--sc-surface-2,#1c304d);color:var(--sc-text,#f0f6fc);border:1px solid var(--sc-border-2,#3d5e8c);box-shadow:0 12px 32px -12px rgba(0,0,0,.75);transition:opacity .25s,transform .25s;text-align:center}',
      '.sc-toast.sc-toast-on{opacity:1;transform:translate(-50%,0)}',
      '@media (prefers-reduced-motion:reduce){.sc-toggle.sc-holding::after{animation-duration:1ms}.sc-toast{transition:none}}'
    ].join('');
    document.head.appendChild(s);
  }

  // ---- 4. Seasonal Particles (Snow for Winter, Leaves for Fall) -----------
  // Leaf silhouettes on a 24x24 grid: sugar maple, red oak, birch, elm.
  // Placement is random per particle and per attribute: x is stratified (one
  // random spot inside each of `count` equal lanes, lanes shuffled) so the
  // field never clumps, while size, speed, delay, drift and colour are drawn
  // independently so nothing lines up. Each time a particle wraps back to the
  // top it is re-seeded at a new x and drift (see reseed()), so over time the
  // whole width is covered instead of fixed columns.
  var LEAF_PATHS = [
    'M12 1.6l1.5 3.4 3-1.3-.7 3.7 3.4.4-2.2 2.7 3.1 1.5-3.4 1.1.9 3.4-3.4-1.5-1.3 3.2-.4 3.8h-1l-.4-3.8-1.3-3.2-3.4 1.5.9-3.4-3.4-1.1 3.1-1.5-2.2-2.7 3.4-.4-.7-3.7 3 1.3z',
    'M12 2c1.4 1.3 1 2.9 2.4 3.4s2.4-1 3 .5-1.4 2.4-.5 3.4 2.4-.4 2.9 1-1.9 2.4-1 3.4 1.9 0 1.9 1.4-2.4 1.9-3.8 2.4c-1 .3-1.9 1.4-3.4 1.9V22h-1v-2.6c-1.5-.5-2.4-1.6-3.4-1.9-1.4-.5-3.8-1-3.8-2.4s1-1.4 1.9-1.4-1.4-1.9-1-3.4 1.9 0 2.9-1-1.4-1.9-1-3.4 1.9.5 2.9-1S10.6 3.3 12 2z',
    'M12 2.2C8.2 5.3 5.8 8.9 5.8 12.6c0 3.4 2.6 6 5.7 6.3V22h1v-3.1c3.1-.3 5.7-2.9 5.7-6.3 0-3.7-2.4-7.3-6.2-10.4z',
    'M12 2.5c-3 2.2-5.6 5.2-5.9 8.6-.2 1.9.5 3.6 1.8 4.9l-.9.6 1.5.5c1 .7 2.2 1.1 3 1.2V22h1v-3.7c.8-.1 2-.5 3-1.2l1.5-.5-.9-.6c1.3-1.3 2-3 1.8-4.9-.3-3.4-2.9-6.4-5.9-8.6z'
  ];

  var SNOW_PATHS = [
    // 6-arm dendritic star crystal
    'M11 1v3.2a7 7 0 0 0-2.3 1L6.4 3.4 4.9 4.9l1.8 1.8a7 7 0 0 0-1 2.3H2.5v2.2h3.2c.1.8.5 1.6 1 2.3L4.9 15.3l1.5 1.5 2.3-1.8a7 7 0 0 0 2.3 1V19.2h2.2v-3.2a7 7 0 0 0 2.3-1l2.3 1.8 1.5-1.5-1.8-1.8a7 7 0 0 0 1-2.3h3.2V9H18.3a7 7 0 0 0-1-2.3l1.8-1.8-1.5-1.5-2.3 1.8a7 7 0 0 0-2.3-1V1H11zm1.1 7.2a2.8 2.8 0 1 1 0 5.6 2.8 2.8 0 0 1 0-5.6z',
    // 6-point stellar crystal
    'M12 1l2.5 5 5.5.8-4 3.9 1 5.4L12 13.5l-5 2.6 1-5.4-4-3.9 5.5-.8z',
    // Hexagonal crystal plate
    'M12 2.5l7 4v11l-7 4-7-4v-11z',
    // Soft round snow puff
    'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 2.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13z'
  ];

  var particlesEl = null;
  var reduceMotion = null;

  function wantsParticles() {
    return (current === 'winter' || current === 'fall') && !(reduceMotion && reduceMotion.matches);
  }

  function rnd(a, b) { return a + Math.random() * (b - a); }
  // One random x per equal lane, in shuffled order: scattered but even.
  function lanes(n) {
    var xs = [];
    for (var i = 0; i < n; i++) xs.push((i + Math.random()) / n * 100);
    for (var j = n - 1; j > 0; j--) { var k = Math.floor(Math.random() * (j + 1)), t = xs[j]; xs[j] = xs[k]; xs[k] = t; }
    return xs;
  }
  // Re-seed a particle's lane each time its fall animation loops, while it is
  // above the viewport, so it never retraces the same column.
  function reseed(box, fallName, driftMax) {
    box.addEventListener('animationiteration', function (e) {
      if (e.animationName !== fallName || !e.target || !e.target.style) return;
      e.target.style.setProperty('--x', rnd(0, 100).toFixed(2) + 'vw');
      e.target.style.setProperty('--drift', Math.round(rnd(-driftMax, driftMax)) + 'px');
    });
  }


  // DOM-built glyphs: no innerHTML, so the effect stays clean under the site's
  // Trusted Types report-only policy and can survive it being enforced.
  var SVG_NS = 'http://www.w3.org/2000/svg';
  function el(tag, cls, child) {
    var n = document.createElement(tag);
    n.className = cls;
    if (child) n.appendChild(child);
    return n;
  }
  function glyph(size, paths) {
    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('focusable', 'false');
    for (var i = 0; i < paths.length; i++) {
      var p = document.createElementNS(SVG_NS, 'path');
      for (var k in paths[i]) p.setAttribute(k, paths[i][k]);
      svg.appendChild(p);
    }
    return svg;
  }

  function buildSnow() {
    var mobile = window.matchMedia && window.matchMedia('(max-width: 767px)').matches;
    var count = mobile ? 12 : 24;
    var box = document.createElement('div');
    box.className = 'sc-snowflakes';
    box.setAttribute('aria-hidden', 'true');
    box.setAttribute('data-seasonal', '');
    var xs = lanes(count);
    for (var i = 0; i < count; i++) {
      var flake = document.createElement('span');
      flake.className = 'sc-snowflake';
      var size = Math.round(rnd(6, 20));
      var dur = rnd(8, 17);
      flake.style.cssText =
        '--x:' + xs[i].toFixed(2) + 'vw;' +
        '--size:' + size + 'px;' +
        '--dur:' + dur.toFixed(2) + 's;' +
        '--delay:' + (-rnd(0, dur)).toFixed(2) + 's;' +
        '--sway:' + rnd(2.6, 5.4).toFixed(2) + 's;' +
        '--drift:' + Math.round(rnd(-55, 55)) + 'px;' +
        '--twinkle:' + rnd(1.4, 3).toFixed(2) + 's;' +
        '--o:' + rnd(0.55, 0.97).toFixed(2) + ';' +
        'color:var(--sc-snow-' + (1 + Math.floor(Math.random() * 6)) + ')';
      var glitter = el('span', 'sc-snow-glitter');
      glitter.appendChild(glyph(size, [
        { fill: 'currentColor', d: SNOW_PATHS[Math.floor(Math.random() * SNOW_PATHS.length)] },
      ]));
      flake.appendChild(el('span', 'sc-snow-sway', glitter));
      box.appendChild(flake);
    }
    reseed(box, 'sc-snowfall', 55);
    return box;
  }

  function buildLeaves() {
    var mobile = window.matchMedia && window.matchMedia('(max-width: 767px)').matches;
    var count = mobile ? 7 : 14;
    var box = document.createElement('div');
    box.className = 'sc-leaves';
    box.setAttribute('aria-hidden', 'true');
    box.setAttribute('data-seasonal', '');
    var xs = lanes(count);
    for (var i = 0; i < count; i++) {
      var leaf = document.createElement('span');
      leaf.className = 'sc-leaf';
      var size = Math.round(rnd(14, 30));
      var dur = rnd(13, 24);
      leaf.style.cssText =
        '--x:' + xs[i].toFixed(2) + 'vw;' +
        '--size:' + size + 'px;' +
        '--dur:' + dur.toFixed(2) + 's;' +
        '--delay:' + (-rnd(0, dur)).toFixed(2) + 's;' +
        '--sway:' + rnd(3, 6).toFixed(2) + 's;' +
        '--drift:' + Math.round(rnd(-70, 70)) + 'px;' +
        '--spin:' + Math.round(rnd(180, 540)) * (Math.random() < 0.5 ? 1 : -1) + 'deg;' +
        '--o:' + rnd(0.55, 0.9).toFixed(2) + ';' +
        'color:var(--sc-leaf-' + (1 + Math.floor(Math.random() * 6)) + ')';
      leaf.appendChild(el('span', 'sc-leaf-sway', glyph(size, [
        { fill: 'currentColor', d: LEAF_PATHS[Math.floor(Math.random() * LEAF_PATHS.length)] },
        { d: 'M12 6v14', stroke: 'currentColor', 'stroke-opacity': '.45', 'stroke-width': '.8', fill: 'none', style: 'filter:brightness(.55)' },
      ])));
      box.appendChild(leaf);
    }
    reseed(box, 'sc-fall', 70);
    return box;
  }

  function syncParticles() {
    try {
      if (!document.body) return;
      if (particlesEl) {
        particlesEl.parentNode.removeChild(particlesEl);
        particlesEl = null;
      }
      if (wantsParticles()) {
        particlesEl = current === 'winter' ? buildSnow() : (current === 'fall' ? buildLeaves() : null);
        if (particlesEl) document.body.insertBefore(particlesEl, document.body.firstChild);
      }
    } catch (e) {}
  }

  document.addEventListener('visibilitychange', function () {
    if (particlesEl) particlesEl.classList.toggle('sc-paused', document.hidden);
  });

  // ---- 5. Boot ------------------------------------------------------------
  // Keep other tabs in step with a switch made in this one.
  window.addEventListener('storage', function (e) {
    if (e.key === KEY && valid(e.newValue) && e.newValue !== current) apply(e.newValue, false);
  });

  function ready() {
    try {
      loadAssets(current);
      injectStyles();
      findToggles().forEach(wire);
      try {
        reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
        var onChange = function () { syncParticles(); };
        if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', onChange);
        else if (reduceMotion.addListener) reduceMotion.addListener(onChange);
      } catch (e) {}
      syncThemeColor();
      syncParticles();
      // Drop ?theme= once honoured so shared links stay clean.
      try {
        var u = new URL(window.location.href);
        if (u.searchParams.has('theme')) { u.searchParams.delete('theme'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); }
      } catch (e) {}
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready, { once: true });
  else ready();

  // Small public surface for support/debugging: window.scTheme.set('original').
  window.scTheme = { get: function () { return current; }, set: function (t) { apply(t, true); }, themes: THEMES.slice() };
})();
