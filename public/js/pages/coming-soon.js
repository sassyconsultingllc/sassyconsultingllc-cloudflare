// Copyright (c) 2026 Shane Smith / Sassy Consulting LLC. All rights reserved.
// Proprietary source. This notice is Copyright Management Information (17 U.S.C. 1202); removal or alteration prohibited.

// Fills the page from /status/*.json (kept in step with ACE docs/status/). The
// numbers typed into coming-soon.html are what shows before this runs or when
// it can't; scripts/test/status-page.test.mjs holds them to the same files.
(function () {
    const BADGE = { done: ['done', 'Done'], partial: ['wip', 'Partial'], planned: ['plan', 'Planned'] };
    const SMOKE_BADGE = { pass: ['done', 'Works'], partial: ['wip', 'Partly'], fail: ['plan', 'Doesn\u2019t work'] };

    const el = (tag, cls, text) => {
        const n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text != null) n.textContent = text;
        return n;
    };
    const set = (id, text) => { const n = document.getElementById(id); if (n && text != null) n.textContent = text; };
    const num = (n) => (n == null ? null : Number(n).toLocaleString('en-US'));
    const day = (iso) => {
        const d = new Date(iso + 'T00:00:00Z');
        return isNaN(d) ? null : d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
    };
    const badge = ([cls, label]) => {
        const b = el('span', 'badge ' + cls);
        b.append(el('span', 'bdot'), label);
        return b;
    };

    // Each cell is text or a node. On phones the rows are blocks (see the
    // page's CSS), which takes the table's meaning away; the roles keep it.
    function table(heads, rows) {
        const headRow = el('tr');
        headRow.setAttribute('role', 'row');
        for (const [text, cls] of heads) {
            const th = el('th', cls, text);
            th.scope = 'col';
            th.setAttribute('role', 'columnheader');
            headRow.append(th);
        }
        const head = el('thead');
        head.append(headRow);
        const body = el('tbody');
        for (const cells of rows) {
            const tr = el('tr');
            tr.setAttribute('role', 'row');
            cells.forEach((cell, i) => {
                const td = el('td', heads[i][1]);
                td.setAttribute('role', 'cell');
                td.append(cell);
                tr.append(td);
            });
            body.append(tr);
        }
        const t = el('table', 'feat-table');
        t.setAttribute('role', 'table');
        t.append(head, body);
        const box = el('div', 'table-scroll');
        box.append(t);
        return box;
    }

    function renderStatus(status) {
        const m = status.metrics || {};
        set('stat-counted', status.version);
        set('stat-lines', num(m.loc_rust_src));
        set('stat-files', num(m.source_files_rs));
        set('stat-tests', num(m.test_attributes));
        set('stat-wpt', num(m.wpt_subset_tests));
        set('stat-test262', m.test262_pass_percent == null ? null : m.test262_pass_percent + '%');
        set('stat-test262-files', num(m.test262_files));
        set('stat-test262-passed', num(m.test262_passed));
        set('stat-test262-date', day(m.test262_as_of));
        const checked = status.feature_matrix_checked || {};
        set('matrix-version', checked.version);
        set('matrix-date', day(checked.as_of));

        const next = status.next_version || {};
        const nm = next.metrics || {};
        set('next-date', day(next.as_of));
        set('next-lines', num(nm.loc_rust_src));
        set('next-files', num(nm.source_files_rs));
        set('next-tests', num(nm.test_attributes));
        document.getElementById('next-table').replaceChildren(table(
            [['Feature', 'col-feature'], ['What it brings', 'col-detail']],
            (next.items || []).map((it) => [el('strong', '', it.name), it.detail])
        ));

        const groups = status.feature_matrix || [];
        const all = groups.flatMap((g) => g.items);
        set('sum-done', String(all.filter((it) => it.status === 'done').length));
        set('sum-wip', String(all.filter((it) => it.status === 'partial').length));

        document.getElementById('planned-table').replaceChildren(table(
            [['Feature', 'col-feature'], ['Where it stands', 'col-detail']],
            all.filter((it) => it.status === 'planned').map((it) => [el('strong', '', it.name), it.detail])
        ));

        const root = document.getElementById('features');
        root.replaceChildren();
        for (const group of groups) {
            const items = group.items.filter((it) => it.status !== 'planned');
            if (!items.length) continue;
            const wrap = el('div', 'cat');
            wrap.append(el('h3', 'cat-h', group.cat), table(
                [['Status', 'col-status'], ['Feature', 'col-feature'], ['Detail', 'col-detail']],
                items.map((it) => [badge(BADGE[it.status]), el('strong', '', it.name), it.detail])
            ));
            root.append(wrap);
        }
    }

    function renderSmoke(smoke) {
        const sum = smoke.summary || {};
        set('smoke-version', smoke.version);
        set('smoke-date', day(smoke.as_of));
        set('smoke-method', smoke.method);
        set('smoke-pass', num(sum.pass));
        set('smoke-partial', num(sum.partial));
        set('smoke-fail', num(sum.fail));
        document.getElementById('smoke-table').replaceChildren(table(
            [['Result', 'col-status'], ['Site', 'col-feature'], ['What happened', 'col-detail']],
            (smoke.sites || []).map((site) => {
                const a = el('a', 'site-link', site.url.replace(/^https?:\/\/(www\.)?/, ''));
                a.href = site.url;
                a.target = '_blank';
                a.rel = 'noopener';
                return [badge(SMOKE_BADGE[site.result]), a, site.notes || ''];
            })
        ));
    }

    // One file that fails to load leaves the other's part of the page intact.
    const load = (path, render, ids) => fetch(path)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then(render)
        .catch(() => {
            for (const id of ids) {
                document.getElementById(id).replaceChildren(el('p', 'sd', 'This list couldn\u2019t be loaded just now. Try again in a minute.'));
            }
        });
    load('/status/product-status.json', renderStatus, ['next-table', 'planned-table', 'features']);
    load('/status/smoke-scoreboard.json', renderSmoke, ['smoke-table']);
})();
