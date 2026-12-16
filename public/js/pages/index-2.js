// Copyright (c) 2026 Shane Smith / Sassy Consulting LLC. All rights reserved.
// Proprietary source. This notice is Copyright Management Information (17 U.S.C. 1202); removal or alteration prohibited.
// Moved out of index.html so the CSP can drop 'unsafe-inline' for scripts. Runs at the
// same point in the document as the inline block it replaced (classic, not deferred).

document.getElementById('analyze-btn').addEventListener('click', analyze);
document.getElementById('zip-input').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') analyze();
});

async function fetchAnalyze(zip, attempt) {
    const response = await fetch('/api/analyze', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ zip_code: zip })
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const ct = (response.headers.get('content-type') || '');
    if (!ct.includes('application/json')) {
        if (attempt < 2) {
            await new Promise(r => setTimeout(r, 1500));
            return fetchAnalyze(zip, attempt + 1);
        }
        throw new Error('Request was intercepted by Cloudflare security. Please refresh the page and try again.');
    }
    return response.json();
}

async function analyze() {
    const zip = document.getElementById('zip-input').value.trim();
    const btn = document.getElementById('analyze-btn');
    const errEl = document.getElementById('analyze-error');
    if (errEl) errEl.style.display = 'none';

    if (!zip || !/^\d{5}$/.test(zip)) {
        showError('Please enter a valid 5-digit ZIP code.');
        return;
    }

    btn.disabled = true;
    btn.textContent = 'Analyzing...';
    document.getElementById('loading-state').style.display = 'block';
    document.getElementById('results-container').style.display = 'none';

    try {
        const data = await fetchAnalyze(zip, 0);

        const banner = document.getElementById('status-banner');
        const statusIcon = document.getElementById('status-icon');
        banner.className = 'status-banner';

        if (data.connection_status === 'safe') {
            banner.classList.add('safe');
            statusIcon.textContent = '\u2705';
        } else if (data.connection_status === 'protected') {
            banner.classList.add('protected');
            statusIcon.textContent = '\uD83D\uDEE1\uFE0F';
        } else {
            banner.classList.add('warning');
            statusIcon.textContent = '\u26A0\uFE0F';
        }
        document.getElementById('status-title').textContent = data.status_message;

        document.getElementById('ip-address').textContent = data.ip || '--';
        const loc = data.location || {};
        document.getElementById('location').textContent = (loc.city && loc.city !== 'Unknown' ? loc.city + ', ' : '') + (loc.region || loc.country || '--');
        document.getElementById('location-sub').textContent = loc.country + (loc.postal && loc.postal !== 'N/A' ? ' \u2022 detected ZIP: ' + loc.postal : '');
        document.getElementById('isp').textContent = (data.isp?.name || '--').substring(0, 25);
        document.getElementById('asn').textContent = data.isp?.asn || '--';
        document.getElementById('ping').textContent = data.ping_ms || '--';

        const v = data.verification || {};
        const verifyBanner = document.getElementById('verify-banner');
        const verifyIcon = document.getElementById('verify-icon');
        const verifyTitle = document.getElementById('verify-title');
        const verifyMsg = document.getElementById('verify-message');
        verifyBanner.className = 'status-banner';

        if (v.zip_match === 'exact') {
            verifyBanner.classList.add('safe');
            verifyIcon.textContent = '\u2705';
            verifyTitle.textContent = 'Your ZIP matches exactly';
            verifyMsg.textContent = 'Websites can place you at ' + v.cf_postal + ', the same ZIP you entered (' + zip + '). Your location is not hidden.';
        } else if (v.zip_match === 'region') {
            verifyBanner.classList.add('safe');
            verifyIcon.textContent = '\u2705';
            verifyTitle.textContent = 'Your ZIP is close';
            verifyMsg.textContent = 'Websites can place you near ' + v.cf_postal + ', in the same area as the ZIP you entered (' + zip + ').';
        } else if (v.zip_match === 'mismatch') {
            verifyBanner.classList.add('warning');
            verifyIcon.textContent = '\u26A0\uFE0F';
            verifyTitle.textContent = 'Your ZIP doesn\u2019t match';
            verifyMsg.textContent = 'Websites think you\u2019re near ' + v.cf_postal + ', not ' + zip + '. A VPN or similar service is probably hiding your real location.';
        } else {
            verifyBanner.classList.add('protected');
            verifyIcon.textContent = '\uD83D\uDD0D';
            verifyTitle.textContent = 'Couldn\u2019t check your ZIP';
            verifyMsg.textContent = 'We couldn\u2019t tell where your connection is coming from, so there\u2019s nothing to compare your ZIP to.';
        }

        const vpnStatus = document.getElementById('vpn-status');
        vpnStatus.className = 'status-banner';
        if (data.vpn?.isVPN) {
            vpnStatus.classList.add('protected');
            document.getElementById('vpn-icon').textContent = '\uD83D\uDEE1\uFE0F';
            document.getElementById('vpn-title').textContent = 'Yes \u2014 a VPN or proxy is hiding you';
            document.getElementById('vpn-message').textContent = data.vpn.reason;
        } else {
            vpnStatus.classList.add('warning');
            document.getElementById('vpn-icon').textContent = '\u26A0\uFE0F';
            document.getElementById('vpn-title').textContent = 'No VPN found';
            document.getElementById('vpn-message').textContent = 'Websites can see roughly where you are and who your internet provider is. A VPN hides that. Free setup guides are below.';
        }

        document.getElementById('cf-colo').textContent = v.cf_colo || '--';
        document.getElementById('cf-tls').textContent = v.tls || '--';
        document.getElementById('cf-http').textContent = v.http || '--';

        document.getElementById('loading-state').style.display = 'none';
        document.getElementById('results-container').style.display = 'block';

    } catch (err) {
        document.getElementById('loading-state').style.display = 'none';
        showError(err.message);
    } finally {
        btn.disabled = false;
        btn.textContent = 'Analyze';
    }
}

function showError(msg) {
    let errEl = document.getElementById('analyze-error');
    if (!errEl) {
        errEl = document.createElement('div');
        errEl.id = 'analyze-error';
        errEl.style.cssText = 'max-width:500px;margin:1rem auto;padding:1rem 1.5rem;background:color-mix(in srgb, var(--sc-bad) 10%, transparent);border:1px solid var(--sc-bad);border-radius:var(--sc-radius-card, 8px);color:var(--sc-bad);font-size:0.9rem;text-align:center;';
        document.querySelector('.search-form').after(errEl);
    }
    errEl.textContent = msg;
    errEl.style.display = 'block';
}
