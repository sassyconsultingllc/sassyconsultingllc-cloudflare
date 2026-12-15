// Copyright (c) 2026 Shane Smith / Sassy Consulting LLC. All rights reserved.
// Proprietary source. This notice is Copyright Management Information (17 U.S.C. 1202); removal or alteration prohibited.
// Moved out of sassy-talk.html so the CSP can drop 'unsafe-inline' for scripts. Runs at the
// same point in the document as the inline block it replaced (classic, not deferred).

async function unlockDownloads() {
    const key = document.getElementById('license-input').value.trim();
    const errorEl = document.getElementById('license-error');
    errorEl.style.display = 'none';

    if (!key || !key.startsWith('SASSY-')) {
        errorEl.textContent = 'Enter a valid license key (starts with SASSY-)';
        errorEl.style.display = 'block';
        return;
    }

    try {
        const res = await fetch('/api/validate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ license_key: key })
        });
        const data = await res.json();
        if (data.valid) {
            document.getElementById('license-gate').style.display = 'none';
            document.getElementById('download-links').style.display = 'block';
            // Canonical alias keys served by the worker (see the alias
            // map in src/worker.js). The old /download/sassytalk/...
            // /SassyTalk-latest.apk path 404'd — the bucket prefix is
            // `sassy-talk` and the file is `sassytalkie.apk`.
            document.getElementById('apk-download').href = '/download/sassy-talk/android/sassytalkie.apk?key=' + encodeURIComponent(key);
            // No Windows build has shipped, so there is nothing to link.
        } else {
            errorEl.textContent = data.error || 'Invalid license key';
            errorEl.style.display = 'block';
        }
    } catch (e) {
        errorEl.textContent = 'Validation failed. Try again.';
        errorEl.style.display = 'block';
    }
}

// Auto-fill license from URL param (redirect from success page)
(function() {
    const params = new URLSearchParams(window.location.search);
    const key = params.get('key');
    if (key) {
        document.getElementById('license-input').value = key;
        unlockDownloads();
    }
})();
