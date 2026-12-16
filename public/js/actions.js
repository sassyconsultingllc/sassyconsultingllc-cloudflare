// Copyright (c) 2026 Shane Smith / Sassy Consulting LLC. All rights reserved.
// Proprietary source. This notice is Copyright Management Information (17 U.S.C. 1202); removal or alteration prohibited.
//
// Click delegation for markup that used inline onclick="..." handlers. The
// site CSP no longer allows 'unsafe-inline' scripts, so inline handlers and
// javascript: URLs do not run. Buttons declare data-action="<name>" (and an
// optional data-arg) instead; this file maps the name to an allowlisted page
// function. Delegated at the document so markup inserted later (innerHTML)
// works without rebinding. Unknown names are ignored, never evaluated.
(function () {
  'use strict';

  // Page functions that markup may call by name. Each must be a global
  // function defined by the page's own script; anything else is refused.
  var PAGE_FUNCTIONS = {
    buyProduct: true,
    unlockDownloads: true,
    copyLicense: true,
    goToStep: true,
    switchSigMode: true,
    clearSignature: true,
    submitSignature: true
  };

  // Built-in actions that need no page function.
  var BUILTINS = {
    'reload': function () { window.location.reload(); },
    'toggle-class': function (el) {
      var target = document.getElementById(el.getAttribute('data-target') || '');
      var cls = el.getAttribute('data-class') || 'open';
      if (!target) return;
      var open = target.classList.toggle(cls);
      el.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
  };

  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
    if (!el || el.disabled) return;
    var name = el.getAttribute('data-action');
    if (Object.prototype.hasOwnProperty.call(BUILTINS, name)) {
      e.preventDefault();
      BUILTINS[name](el, e);
      return;
    }
    if (!Object.prototype.hasOwnProperty.call(PAGE_FUNCTIONS, name)) return;
    var fn = window[name];
    if (typeof fn !== 'function') return;
    e.preventDefault();
    var arg = el.getAttribute('data-arg');
    if (arg !== null && /^-?\d+$/.test(arg) && el.hasAttribute('data-arg-number')) arg = Number(arg);
    fn.call(el, arg === null ? undefined : arg, el, e);
  });
})();
