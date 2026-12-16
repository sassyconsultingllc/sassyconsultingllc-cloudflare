// Copyright (c) 2026 Shane Smith / Sassy Consulting LLC. All rights reserved.
// Proprietary source. This notice is Copyright Management Information (17 U.S.C. 1202); removal or alteration prohibited.
// Moved out of index.html so the CSP can drop 'unsafe-inline' for scripts. Runs at the
// same point in the document as the inline block it replaced (classic, not deferred).

// Roll the hamster banner across the screen exactly once per session
// after the Turnstile verification clears. `force=true` (from a fresh
// verification this load) overrides the once-per-session guard for the
// VERY first verification, so the user sees the sign as a reward; if
// they're already verified from a prior cache, we skip silently.
function playHamsterBanner(force) {
    try {
        if (!force && sessionStorage.getItem('hamster_shown') === '1') return;
    } catch (e) {}
    const stage = document.getElementById('hamster-stage');
    if (!stage) return;
    stage.hidden = false;
    // requestAnimationFrame so the hidden -> shown reflow registers
    // before the animation class lands.
    requestAnimationFrame(() => stage.classList.add('run'));
    try { sessionStorage.setItem('hamster_shown', '1'); } catch (e) {}
    setTimeout(() => {
        stage.classList.remove('run');
        stage.hidden = true;
    }, 13400);
}

function onAppsCaptchaSuccess(token) {
    const grid = document.getElementById('apps-grid');
    const gate = document.getElementById('apps-captcha-gate');
    const hint = document.getElementById('apps-captcha-hint');
    if (grid) grid.dataset.locked = 'false';
    if (gate) gate.classList.add('verified');
    if (hint) hint.textContent = 'Verified — install links unlocked';
    const alreadyVerified = (() => { try { return sessionStorage.getItem('apps_captcha_verified') === '1'; } catch (e) { return false; } })();
    try { sessionStorage.setItem('apps_captcha_verified', '1'); } catch (e) {}
    // Only roll the banner on a real verification this load — not on
    // the cached replay during page hydration.
    if (token !== 'cached' && !alreadyVerified) playHamsterBanner(true);
}
(function () {
    try {
        if (sessionStorage.getItem('apps_captcha_verified') === '1') {
            onAppsCaptchaSuccess('cached');
        }
    } catch (e) {}
    document.addEventListener('click', function (e) {
        const link = e.target.closest('[data-play-link]');
        if (!link) return;
        const grid = document.getElementById('apps-grid');
        if (grid && grid.dataset.locked === 'true') {
            e.preventDefault();
            const gate = document.getElementById('apps-captcha-gate');
            if (gate) {
                gate.classList.add('shake');
                gate.scrollIntoView({ behavior: 'smooth', block: 'center' });
                setTimeout(() => gate.classList.remove('shake'), 600);
            }
        }
    });
})();
