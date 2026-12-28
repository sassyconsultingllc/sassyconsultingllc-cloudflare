// Copyright (c) 2026 Shane Smith / Sassy Consulting LLC. All rights reserved.
// Proprietary source. This notice is Copyright Management Information (17 U.S.C. 1202); removal or alteration prohibited.
// Moved out of coming-soon.html so the CSP can drop 'unsafe-inline' for scripts. Runs at the
// same point in the document as the inline block it replaced (classic, not deferred).

// Product truth: load /status/*.json (copied from ACE docs/status/). Map
// done|partial|planned → done|wip|plan for existing badge CSS.
(function () {
    const el = (tag, cls) => { const n = document.createElement(tag); if (cls) n.className = cls; return n; };
    const fmt = (n) => (n == null ? '—' : Number(n).toLocaleString('en-US'));
    const mapStatus = (s) => {
        if (s === 'done') return 'done';
        if (s === 'partial' || s === 'wip') return 'wip';
        return 'plan';
    };
    const labels = { done: 'Done', wip: 'Partial', plan: 'Planned' };
    const smokeLabels = { pass: 'Pass', partial: 'Partial', fail: 'Fail' };
    const smokeBadge = { pass: 'done', partial: 'wip', fail: 'plan' };

    function applyMetrics(status) {
        const m = status.metrics || {};
        const set = (id, text) => { const n = document.getElementById(id); if (n) n.textContent = text; };
        // stat-version is stamped server-side from the live uploads (data-sb-version); not overwritten here.
        set('stat-lines', fmt(m.loc_rust_src));
        set('stat-files', fmt(m.source_files_rs));
        set('stat-tests', fmt(m.test_attributes));
        set('stat-wpt', (m.wpt_subset_passing_recorded || 124) + '/' + (m.wpt_subset_tests || 124));
        set('stat-warnings', String(m.compiler_warnings_release != null ? m.compiler_warnings_release : 0));
        const dl = status.download || {};
        const dev = dl.dev_build || {};
        if (dl.public_binaries_available) {
            set('stat-download', 'Available');
        } else if (dev.available || dl.cta_policy === 'dev_build') {
            set('stat-download', 'Test');
        } else {
            set('stat-download', 'Gated');
        }
        const dlCell = document.querySelector('[data-stat="download"] .stat-sub');
        if (dlCell) {
            // With a test build out, the text the server stamped names the systems.
            if (dev.available) { /* keep */ }
            else if (dl.signed_manifest_status === '404') dlCell.textContent = 'Finished release not out yet';
            else dlCell.textContent = dl.notes || 'See INSTALL.md / update-server';
        }
        const meta = document.getElementById('lead-meta');
        if (meta) {
            meta.textContent = 'Version ' + (((document.getElementById('stat-version') || {}).textContent) || status.version || '')
                + ' · as of ' + (status.as_of || '—')
                + ' · ' + fmt(m.loc_rust_src) + ' lines of code · straight from our project files';
        }
    }

    function renderFeatures(matrix) {
        const root = document.getElementById('features');
        if (!root || !Array.isArray(matrix)) return;
        root.textContent = '';
        const totals = { done: 0, wip: 0, plan: 0 };

        for (const group of matrix) {
            const wrap = el('div', 'cat');
            const heading = el('div', 'cat-h');
            heading.textContent = group.cat;
            wrap.appendChild(heading);

            const table = el('table', 'feat-table');
            const thead = el('thead');
            const headRow = el('tr');
            [{ cls: 'col-status', text: 'Status' }, { cls: 'col-feature', text: 'Feature' }, { cls: '', text: 'Detail' }, { cls: 'col-meta', text: 'Component' }]
                .forEach((h) => { const th = el('th', h.cls); th.textContent = h.text; headRow.appendChild(th); });
            thead.appendChild(headRow);
            table.appendChild(thead);

            const tbody = el('tbody');
            for (const it of (group.items || [])) {
                const st = mapStatus(it.status);
                totals[st]++;
                const row = el('tr');
                const statusCell = el('td', 'col-status');
                const badge = el('span', 'badge ' + st);
                badge.appendChild(el('span', 'bdot'));
                badge.appendChild(document.createTextNode(labels[st]));
                statusCell.appendChild(badge);

                const featCell = el('td', 'col-feature');
                const strong = el('strong');
                strong.textContent = it.name;
                featCell.appendChild(strong);

                const detailCell = el('td', 'col-detail');
                detailCell.textContent = it.detail || '';
                const metaCell = el('td', 'col-meta');
                metaCell.textContent = it.meta || '';

                row.appendChild(statusCell);
                row.appendChild(featCell);
                row.appendChild(detailCell);
                row.appendChild(metaCell);
                tbody.appendChild(row);
            }
            table.appendChild(tbody);
            // width:100% is only a *minimum* for a table: these run 374-822px
            // wide once the Detail column has real text in it, and the page
            // clips (body{overflow-x:hidden}) rather than scrolls, so anything
            // past the viewport was silently unreachable on a phone. Let the
            // table scroll inside its own box instead.
            const scroller = el('div', 'table-scroll');
            scroller.appendChild(table);
            wrap.appendChild(scroller);
            root.appendChild(wrap);
        }

        const total = totals.done + totals.wip + totals.plan;
        document.getElementById('sum-done').textContent = String(totals.done);
        document.getElementById('sum-wip').textContent = String(totals.wip);
        document.getElementById('sum-plan').textContent = String(totals.plan);
        const pct = total ? Math.round(((totals.done + totals.wip * 0.5) / total) * 100) : 0;
        document.getElementById('sum-pct').textContent = pct + '%';
        if (total) {
            document.getElementById('bar-done').style.width = (totals.done / total * 100) + '%';
            document.getElementById('bar-wip').style.width = (totals.wip / total * 100) + '%';
            document.getElementById('bar-plan').style.width = (totals.plan / total * 100) + '%';
        }
    }

    function renderSmoke(smoke) {
        if (!smoke) return;
        const sum = smoke.summary || {};
        document.getElementById('smoke-pass').textContent = String(sum.pass != null ? sum.pass : '—');
        document.getElementById('smoke-partial').textContent = String(sum.partial != null ? sum.partial : '—');
        document.getElementById('smoke-fail').textContent = String(sum.fail != null ? sum.fail : '—');
        document.getElementById('smoke-total').textContent = String(sum.total != null ? sum.total : (smoke.sites || []).length);

        const root = document.getElementById('smoke-table');
        if (!root) return;
        root.textContent = '';
        const table = el('table', 'feat-table');
        const thead = el('thead');
        const headRow = el('tr');
        ['Result', 'Site', 'Notes'].forEach((t) => { const th = el('th'); th.textContent = t; headRow.appendChild(th); });
        thead.appendChild(headRow);
        table.appendChild(thead);
        const tbody = el('tbody');
        for (const site of (smoke.sites || [])) {
            const row = el('tr');
            const st = smokeBadge[site.result] || 'plan';
            const statusCell = el('td', 'col-status');
            const badge = el('span', 'badge ' + st);
            badge.appendChild(el('span', 'bdot'));
            badge.appendChild(document.createTextNode(smokeLabels[site.result] || site.result));
            statusCell.appendChild(badge);
            const urlCell = el('td', 'col-feature');
            const a = el('a');
            a.href = site.url;
            a.target = '_blank';
            a.rel = 'noopener';
            a.textContent = site.url.replace(/^https?:\/\//, '');
            a.style.color = 'var(--sc-accent)';
            a.style.textDecoration = 'none';
            urlCell.appendChild(a);
            const noteCell = el('td', 'col-detail');
            noteCell.textContent = site.notes || '';
            row.appendChild(statusCell);
            row.appendChild(urlCell);
            row.appendChild(noteCell);
            tbody.appendChild(row);
        }
        table.appendChild(tbody);
        const scroller = el('div', 'table-scroll');
        scroller.appendChild(table);
        root.appendChild(scroller);
    }

    // The ACE repository is private, so there are no public GitHub stats to
    // fetch and the three cells that displayed them have been replaced with
    // static truth (repo private / no signed installer / price). Kept as a
    // no-op so the call sites stay intact for the day the repo goes public.
    function optionalGithub() {
        return;
        /* eslint-disable no-unreachable */
        const REPO = 'sassyconsultingllc/ACE';
        const setCell = (key, value, sub) => {
            const cell = document.querySelector('[data-stat="' + key + '"]');
            if (!cell) return;
            cell.classList.remove('loading');
            const v = cell.querySelector('.stat-val');
            const s = cell.querySelector('.stat-sub');
            if (value != null) v.textContent = value;
            if (sub != null) s.textContent = sub;
        };
        const fail = (key) => {
            const cell = document.querySelector('[data-stat="' + key + '"]');
            if (!cell) return;
            cell.classList.remove('loading');
            const v = cell.querySelector('.stat-val');
            const s = cell.querySelector('.stat-sub');
            v.classList.add('dim');
            v.textContent = 'Private / N/A';
            s.textContent = 'Optional GitHub field — truth layer does not depend on this.';
        };
        const ago = (iso) => {
            const t = new Date(iso).getTime();
            if (isNaN(t)) return '—';
            const d = Math.floor((Date.now() - t) / 86400000);
            if (d <= 0) return 'today';
            if (d === 1) return 'yesterday';
            if (d < 30) return d + ' days ago';
            return Math.floor(d / 30) + ' mo ago';
        };
        const hdr = { 'Accept': 'application/vnd.github+json' };
        fetch('https://api.github.com/repos/' + REPO, { headers: hdr })
            .then((r) => r.ok ? r.json() : Promise.reject(r.status))
            .then((data) => setCell('stars', String(data.stargazers_count), (data.forks_count || 0) + ' forks'))
            .catch(() => fail('stars'));
        fetch('https://api.github.com/repos/' + REPO + '/commits?per_page=1', { headers: hdr })
            .then((r) => r.ok ? r.json() : Promise.reject(r.status))
            .then((arr) => {
                if (!arr || !arr[0]) throw new Error('none');
                setCell('commit', ago(arr[0].commit.author.date), (arr[0].sha || '').substring(0, 7));
            })
            .catch(() => fail('commit'));
        fetch('https://api.github.com/repos/' + REPO + '/releases?per_page=20', { headers: hdr })
            .then((r) => r.ok ? r.json() : Promise.reject(r.status))
            .then((arr) => setCell('releases', String(arr.length), arr[0] ? ('Latest: ' + (arr[0].tag_name || '')) : 'None yet'))
            .catch(() => fail('releases'));
    }

    Promise.all([
        fetch('/status/product-status.json').then((r) => r.ok ? r.json() : Promise.reject(r.status)),
        fetch('/status/smoke-scoreboard.json').then((r) => r.ok ? r.json() : Promise.reject(r.status))
    ]).then(([status, smoke]) => {
        applyMetrics(status);
        renderFeatures(status.feature_matrix || []);
        renderSmoke(smoke);
        optionalGithub();
    }).catch(() => {
        document.getElementById('sum-done').textContent = 'err';
        document.getElementById('sum-wip').textContent = 'err';
        document.getElementById('sum-plan').textContent = 'err';
        document.getElementById('sum-pct').textContent = '—';
        const root = document.getElementById('features');
        if (root) {
            const p = el('p', 'sd');
            p.textContent = 'We couldn\u2019t load the latest status just now. Try refreshing in a minute.';
            root.appendChild(p);
        }
        optionalGithub();
    });
})();
