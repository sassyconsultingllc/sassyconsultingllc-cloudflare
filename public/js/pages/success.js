// Copyright (c) 2026 Shane Smith / Sassy Consulting LLC. All rights reserved.
// Proprietary source. This notice is Copyright Management Information (17 U.S.C. 1202); removal or alteration prohibited.
// Moved out of success.html so the CSP can drop 'unsafe-inline' for scripts. Runs at the
// same point in the document as the inline block it replaced (classic, not deferred).

const params = new URLSearchParams(window.location.search);
const sessionId = params.get('session_id');
const keyEl = document.getElementById('license-key');

// Show the key + the right download block once the webhook has landed.
function renderLicense(data) {
    keyEl.textContent = data.license_key;
    const primary = document.getElementById('apk-download');
    const secondary = document.getElementById('msi-download');
    if (data.product === 'sassy-talk') {
        // The APK is a public download; the key activates in-app.
        primary.textContent = 'Download Sassy-Talk (Android APK)';
        primary.href = '/download/sassy-talk/android/sassytalkie.apk';
        secondary.style.display = 'none';
        document.getElementById('download-note').textContent = 'Install the APK, then paste your license key on the activation screen.';
        document.getElementById('download-links').style.display = 'block';
    } else if (data.product === 'winforensics' || data.product === 'winforensics-tech') {
        const key = encodeURIComponent(data.license_key);
        primary.textContent = 'Download WinForensics-Pro (Windows)';
        primary.href = '/download/winforensics/windows/WinForensicsPro-GUI-latest.exe?key=' + key;
        secondary.style.display = 'none';
        document.getElementById('download-note').textContent = 'Activate in Settings > License Management with the key above.';
        document.getElementById('download-links').style.display = 'block';
    } else if (data.product && data.product.indexOf('mcp-') === 0) {
        primary.textContent = 'Download SassyMCP (GitHub, latest release)';
        primary.href = 'https://github.com/sassyconsultingllc/SassyMCP/releases/latest';
        secondary.style.display = 'none';
        document.getElementById('download-note').textContent = 'Every tool is already unlocked. Install, then run the setup wizard and paste your license key to register your seat.';
        document.getElementById('download-links').style.display = 'block';
    }
}

// The webhook can land a few seconds after the redirect, so /api/verify
// may answer 202 {pending:true} on the first hit. Poll for up to ~30s
// before falling back to the "check your email" message — never leave
// a paying customer staring at "Loading..." forever.
function verify(attempt) {
    fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId })
    })
    .then(r => r.json().then(data => ({ status: r.status, data })))
    .then(res => {
        if (res.data && res.data.license_key) {
            renderLicense(res.data);
            return;
        }
        if (attempt < 15) {
            setTimeout(() => verify(attempt + 1), 2000);
        } else {
            // Payment is recorded; the key is still being minted or was
            // emailed. Give a real message and a manual refresh path.
            keyEl.style.fontSize = '1rem';
            keyEl.style.wordBreak = 'normal';
            keyEl.innerHTML = 'Your payment is confirmed. Your license key has been emailed to you.<br>' +
                'It can take a minute to arrive — <a href="#" data-action="reload" style="color:var(--sc-accent)">refresh this page</a> ' +
                'or check your inbox (and spam). Still stuck? <a href="/contact" style="color:var(--sc-accent)">contact us</a>.';
            document.querySelector('.license-box .btn-primary').style.display = 'none';
        }
    })
    .catch(() => {
        if (attempt < 15) {
            setTimeout(() => verify(attempt + 1), 2000);
        } else {
            keyEl.style.fontSize = '1rem';
            keyEl.style.wordBreak = 'normal';
            keyEl.innerHTML = 'We could not load your key here, but your purchase is complete and the key was emailed to you.<br>' +
                '<a href="#" data-action="reload" style="color:var(--sc-accent)">Try again</a> or ' +
                '<a href="/contact" style="color:var(--sc-accent)">contact us</a>.';
            document.querySelector('.license-box .btn-primary').style.display = 'none';
        }
    });
}

if (sessionId) {
    verify(0);
} else {
    // Landed on /success with no ref (e.g. direct nav or a receipt link
    // that dropped the param). Point them at their email rather than a
    // permanent "Loading...".
    keyEl.style.fontSize = '1rem';
    keyEl.style.wordBreak = 'normal';
    keyEl.innerHTML = 'Your license key was emailed to you. Check your inbox (and spam).<br>' +
        'Lost it? <a href="/contact" style="color:var(--sc-accent)">Contact us</a> and we\'ll resend it.';
    document.querySelector('.license-box .btn-primary').style.display = 'none';
}

function copyLicense() {
    navigator.clipboard.writeText(keyEl.textContent);
    alert('License key copied!');
}
