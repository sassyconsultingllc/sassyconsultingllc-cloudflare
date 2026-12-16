// Copyright (c) 2026 Shane Smith / Sassy Consulting LLC. All rights reserved.
// Proprietary source. This notice is Copyright Management Information (17 U.S.C. 1202); removal or alteration prohibited.
// Moved out of app-testers.html so the CSP can drop 'unsafe-inline' for scripts. Runs at the
// same point in the document as the inline block it replaced (classic, not deferred).

// Device catalog — Brand → Make/Series → Model. "Other" at each level
// drops to a free-form text input.
const DEVICES = {
    "Samsung": {
        "Galaxy S": ["S24 Ultra", "S24+", "S24", "S23 Ultra", "S23+", "S23", "S23 FE", "S22 Ultra", "S22+", "S22", "S21 Ultra", "S21+", "S21", "S21 FE", "S20 Ultra", "S20+", "S20"],
        "Galaxy A": ["A55", "A54", "A35", "A34", "A25", "A15", "A14"],
        "Galaxy Z Fold": ["Z Fold 6", "Z Fold 5", "Z Fold 4", "Z Fold 3"],
        "Galaxy Z Flip": ["Z Flip 6", "Z Flip 5", "Z Flip 4", "Z Flip 3"],
        "Galaxy Note": ["Note 20 Ultra", "Note 20", "Note 10+", "Note 10"],
        "Galaxy Tab": ["Tab S10 Ultra", "Tab S10+", "Tab S9 Ultra", "Tab S9+", "Tab S9", "Tab S8 Ultra", "Tab S8+", "Tab A9+"]
    },
    "Google": {
        "Pixel Phone": ["Pixel 9 Pro XL", "Pixel 9 Pro", "Pixel 9", "Pixel 8 Pro", "Pixel 8", "Pixel 8a", "Pixel 7 Pro", "Pixel 7", "Pixel 7a", "Pixel 6 Pro", "Pixel 6", "Pixel 6a", "Pixel Fold"],
        "Pixel Tablet": ["Pixel Tablet"]
    },
    "OnePlus": {
        "OnePlus Flagship": ["12", "11", "10 Pro", "10T", "9 Pro", "9"],
        "Nord": ["Nord 4", "Nord 3", "Nord N30", "Nord CE 3"]
    },
    "Motorola": {
        "Edge": ["Edge 50 Ultra", "Edge 50 Pro", "Edge 40 Pro", "Edge 40", "Edge+ 2023"],
        "Moto G": ["G Power 5G", "G Stylus 5G", "G 5G", "G84", "G54", "G34"],
        "Razr": ["Razr 50 Ultra", "Razr 40 Ultra", "Razr+"]
    },
    "Xiaomi": {
        "Xiaomi": ["14 Ultra", "14", "13 Pro", "13", "12 Pro", "12"],
        "Redmi": ["Note 13 Pro+", "Note 13 Pro", "Note 13", "Note 12 Pro"],
        "POCO": ["F6 Pro", "F6", "X6 Pro", "X6", "M6 Pro"]
    },
    "Sony": {
        "Xperia": ["1 VI", "1 V", "5 V", "10 VI", "10 V"]
    },
    "Nothing": {
        "Phone": ["Phone (2a)", "Phone (2)", "Phone (1)"]
    },
    "ASUS": {
        "ROG Phone": ["ROG Phone 8 Pro", "ROG Phone 8", "ROG Phone 7", "ROG Phone 6"],
        "Zenfone": ["Zenfone 11 Ultra", "Zenfone 10", "Zenfone 9"]
    },
    "Apple": {
        "iPhone": ["15 Pro Max", "15 Pro", "15 Plus", "15", "14 Pro Max", "14 Pro", "14 Plus", "14", "13 Pro Max", "13 Pro", "13", "13 mini", "12 Pro Max", "12 Pro", "12", "12 mini", "SE (3rd gen)"],
        "iPad": ["iPad Pro M4 13", "iPad Pro M4 11", "iPad Air M2 13", "iPad Air M2 11", "iPad 10th gen", "iPad 9th gen", "iPad mini 6"],
        "Mac": ["MacBook Pro M3 16", "MacBook Pro M3 14", "MacBook Air M3 15", "MacBook Air M3 13", "MacBook Air M2", "Mac Studio M2", "Mac mini M2", "iMac M3"]
    },
    "Microsoft": {
        "Surface": ["Surface Pro 11", "Surface Pro 10", "Surface Pro 9", "Surface Laptop 7", "Surface Laptop Studio 2", "Surface Go 4"]
    },
    "Lenovo": {
        "ThinkPad": ["X1 Carbon Gen 12", "X1 Carbon Gen 11", "T14s Gen 5", "T16 Gen 3", "P1 Gen 7"],
        "LOQ": ["LOQ 15", "LOQ 16"],
        "Legion": ["Legion 9i", "Legion 7i", "Legion 5i", "Legion Slim 7", "Legion Go"],
        "IdeaPad": ["IdeaPad 5 Pro", "IdeaPad Slim 5", "IdeaPad Flex 5"]
    },
    "Dell": {
        "XPS": ["XPS 13", "XPS 14", "XPS 15", "XPS 16", "XPS 17"],
        "Latitude": ["Latitude 9450", "Latitude 7450", "Latitude 5450"],
        "Inspiron": ["Inspiron 14", "Inspiron 15", "Inspiron 16"],
        "Alienware": ["Alienware m18 R2", "Alienware m16 R2", "Alienware x16 R2"]
    },
    "HP": {
        "Spectre": ["Spectre x360 14", "Spectre x360 16"],
        "EliteBook": ["EliteBook 1040 G11", "EliteBook 840 G11"],
        "Omen": ["Omen 16", "Omen 17", "Omen Transcend 14"],
        "Pavilion": ["Pavilion 14", "Pavilion 15", "Pavilion Plus 14"]
    },
    "Framework": {
        "Framework Laptop": ["Framework 13", "Framework 16"]
    },
    "Other / Custom": {
        "Other": ["Other / Custom (describe in notes)"]
    }
};

const errorBanner = document.getElementById('error-banner');
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ── Cyan spark burst — fires every time a checkbox flips ──
function spawnSpark(target) {
    const host = target.closest('.form-card, .device-picker, body') || document.body;
    const hostRect = host.getBoundingClientRect();
    const r = target.getBoundingClientRect();
    const cx = (r.left + r.right) / 2 - hostRect.left;
    const cy = (r.top + r.bottom) / 2 - hostRect.top;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';

    const burst = document.createElement('span');
    burst.className = 'spark-burst';
    burst.style.left = cx + 'px';
    burst.style.top = cy + 'px';
    host.appendChild(burst);
    burst.addEventListener('animationend', () => burst.remove());

    for (let i = 0; i < 6; i++) {
        const flicker = document.createElement('span');
        flicker.className = 'spark-flicker';
        flicker.style.left = cx + 'px';
        flicker.style.top = cy + 'px';
        const angle = (Math.random() * Math.PI * 2);
        const dist = 18 + Math.random() * 28;
        flicker.style.setProperty('--fx', Math.cos(angle) * dist + 'px');
        flicker.style.setProperty('--fy', Math.sin(angle) * dist + 'px');
        flicker.style.animationDelay = (i * 14) + 'ms';
        host.appendChild(flicker);
        flicker.addEventListener('animationend', () => flicker.remove());
    }
}
document.addEventListener('change', (e) => {
    if (e.target && e.target.type === 'checkbox' && e.target.checked) {
        // Honor reduced motion.
        if (!prefersReducedMotion) spawnSpark(e.target);
    }
});

function showError(message) {
    errorBanner.textContent = message;
    errorBanner.style.display = 'block';
    errorBanner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ── Reply-email toggle ──
document.querySelectorAll('[data-reply-toggle]').forEach((toggle) => {
    toggle.addEventListener('change', () => {
        const wrap = toggle.closest('form').querySelector('[data-reply-email]');
        if (!wrap) return;
        wrap.classList.toggle('show', toggle.checked);
        const input = wrap.querySelector('input[type="email"]');
        if (input) {
            if (toggle.checked) {
                input.required = true;
                setTimeout(() => input.focus(), 80);
            } else {
                input.required = false;
                input.value = '';
            }
        }
    });
});

// ── Helpers to build elements without using innerHTML ──
function el(tag, opts) {
    const node = document.createElement(tag);
    if (!opts) return node;
    if (opts.className) node.className = opts.className;
    if (opts.text != null) node.textContent = opts.text;
    if (opts.type) node.type = opts.type;
    if (opts.placeholder) node.placeholder = opts.placeholder;
    if (opts.maxLength) node.maxLength = opts.maxLength;
    if (opts.value != null) node.value = opts.value;
    if (opts.disabled) node.disabled = true;
    if (opts.selected) node.selected = true;
    if (opts.style) Object.assign(node.style, opts.style);
    return node;
}

function buildStepLabel(stepLabelEl, stepNum, stepName, suffix) {
    stepLabelEl.replaceChildren();
    stepLabelEl.appendChild(document.createTextNode('Step ' + stepNum + ' of 3 — '));
    stepLabelEl.appendChild(el('strong', { text: stepName }));
    if (suffix) stepLabelEl.appendChild(document.createTextNode(' ' + suffix));
}

function buildCompleteLabel(stepLabelEl) {
    stepLabelEl.replaceChildren();
    stepLabelEl.appendChild(el('strong', { text: 'Device captured.' }));
    stepLabelEl.appendChild(document.createTextNode(' Reset below to change.'));
}

// ── Cascading device picker ──
function renderDevicePicker(picker) {
    const crumbs = picker.querySelector('[data-crumbs]');
    const stepLabel = picker.querySelector('[data-step-label]');
    const control = picker.querySelector('[data-control]');
    const hidden = picker.querySelector('[data-device-value]');

    if (!picker._state) {
        picker._state = { brand: '', make: '', model: '', otherBrand: '', otherMake: '', otherModel: '' };
    }
    const state = picker._state;

    // Build breadcrumbs
    crumbs.replaceChildren();
    const parts = [];
    if (state.brand) parts.push(state.brand === '__OTHER__' ? (state.otherBrand || 'Other') : state.brand);
    if (state.make)  parts.push(state.make  === '__OTHER__' ? (state.otherMake  || 'Other') : state.make);
    if (state.model) parts.push(state.model === '__OTHER__' ? (state.otherModel || 'Other') : state.model);
    if (parts.length === 0) {
        crumbs.appendChild(el('span', { className: 'placeholder', text: 'No device selected yet.' }));
    } else {
        parts.forEach((label, idx) => {
            if (idx > 0) crumbs.appendChild(el('span', { className: 'arrow', text: '→' }));
            crumbs.appendChild(el('span', { className: 'device-crumb', text: label }));
        });
    }

    // Determine current step
    control.replaceChildren();
    let stepNum, stepName, options, currentKey;

    if (!state.brand) {
        stepNum = 1; stepName = 'Brand'; options = Object.keys(DEVICES); currentKey = 'brand';
    } else if (state.brand === '__OTHER__' && !state.otherBrand) {
        buildStepLabel(stepLabel, 1, 'Brand', '(type custom)');
        renderOtherInput(control, picker, 'otherBrand', 'Type your brand');
        updateHidden(picker, hidden);
        return;
    } else if (!state.make) {
        const brandKey = state.brand === '__OTHER__' ? null : state.brand;
        options = brandKey ? Object.keys(DEVICES[brandKey]) : ['Other'];
        stepNum = 2; stepName = 'Make / Series'; currentKey = 'make';
    } else if (state.make === '__OTHER__' && !state.otherMake) {
        buildStepLabel(stepLabel, 2, 'Make / Series', '(type custom)');
        renderOtherInput(control, picker, 'otherMake', 'Type your series');
        updateHidden(picker, hidden);
        return;
    } else if (!state.model) {
        const brandKey = state.brand === '__OTHER__' ? null : state.brand;
        const makeKey  = state.make  === '__OTHER__' ? null : state.make;
        options = (brandKey && makeKey && DEVICES[brandKey] && DEVICES[brandKey][makeKey]) ? DEVICES[brandKey][makeKey] : ['Other'];
        stepNum = 3; stepName = 'Model'; currentKey = 'model';
    } else if (state.model === '__OTHER__' && !state.otherModel) {
        buildStepLabel(stepLabel, 3, 'Model', '(type custom)');
        renderOtherInput(control, picker, 'otherModel', 'Type your model');
        updateHidden(picker, hidden);
        return;
    } else {
        // Complete
        picker.classList.add('complete');
        buildCompleteLabel(stepLabel);
        const reset = el('button', { type: 'button', className: 'btn-reset', text: 'Reset device' });
        reset.addEventListener('click', () => resetPicker(picker));
        control.appendChild(reset);
        updateHidden(picker, hidden);
        return;
    }

    buildStepLabel(stepLabel, stepNum, stepName, '');

    const select = document.createElement('select');
    select.appendChild(el('option', { value: '', disabled: true, selected: true, text: 'Choose ' + stepName.toLowerCase() + '…' }));
    options.forEach((opt) => select.appendChild(el('option', { value: opt, text: opt })));
    select.appendChild(el('option', { value: '__OTHER__', text: 'Other / not listed…' }));
    select.addEventListener('change', () => {
        state[currentKey] = select.value;
        renderDevicePicker(picker);
    });
    control.appendChild(select);

    if (state.brand || state.make || state.model) {
        const reset = el('button', { type: 'button', className: 'btn-reset', text: 'Reset' });
        reset.addEventListener('click', () => resetPicker(picker));
        control.appendChild(reset);
    }

    updateHidden(picker, hidden);
}

function renderOtherInput(control, picker, key, placeholder) {
    const input = el('input', { type: 'text', placeholder: placeholder, maxLength: 80 });
    input.addEventListener('change', () => {
        const v = input.value.trim();
        if (v) { picker._state[key] = v; renderDevicePicker(picker); }
    });
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); input.dispatchEvent(new Event('change')); }
    });
    const reset = el('button', { type: 'button', className: 'btn-reset', text: 'Reset' });
    reset.addEventListener('click', () => resetPicker(picker));
    control.appendChild(input);
    control.appendChild(reset);
    setTimeout(() => input.focus(), 50);
}

function resetPicker(picker) {
    picker._state = { brand: '', make: '', model: '', otherBrand: '', otherMake: '', otherModel: '' };
    picker.classList.remove('complete', 'surge');
    picker.dataset.lastFill = '0';
    picker.style.setProperty('--device-fill', '0%');
    picker.style.setProperty('--device-fill-vis', '0');
    renderDevicePicker(picker);
}

function updateHidden(picker, hidden) {
    const s = picker._state;
    const brand = s.brand === '__OTHER__' ? s.otherBrand : s.brand;
    const make  = s.make  === '__OTHER__' ? s.otherMake  : s.make;
    const model = s.model === '__OTHER__' ? s.otherModel : s.model;
    if (brand && make && model) hidden.value = brand + ' / ' + make + ' / ' + model;
    else hidden.value = '';
    updateLiquidLevel(picker, brand, make, model);
}

// Compute % completion for the device picker and lift the blue liquid
// up the inside of the card. Surge animation fires when the picker
// crosses into the fully complete state.
function updateLiquidLevel(picker, brand, make, model) {
    let steps = 0;
    if (brand) steps++;
    if (make)  steps++;
    if (model) steps++;
    const pct = (steps / 3) * 100;
    const prev = parseFloat(picker.dataset.lastFill || '0');
    picker.style.setProperty('--device-fill', pct + '%');
    picker.style.setProperty('--device-fill-vis', steps > 0 ? '1' : '0');
    picker.dataset.lastFill = String(pct);
    // Surge when we cross over to fully complete.
    if (pct === 100 && prev < 100 && !prefersReducedMotion) {
        picker.classList.remove('surge');
        // restart animation cleanly
        void picker.offsetWidth;
        picker.classList.add('surge');
        setTimeout(() => picker.classList.remove('surge'), 760);
    }
}

document.querySelectorAll('[data-device-picker]').forEach((picker) => {
    renderDevicePicker(picker);
});

// ── Second-device toggle ──
document.querySelectorAll('[data-second-device-toggle]').forEach((toggle) => {
    toggle.addEventListener('change', () => {
        const wrap = toggle.closest('form').querySelector('[data-second-device-wrap]');
        if (!wrap) return;
        wrap.classList.toggle('show', toggle.checked);
        if (!toggle.checked) {
            const picker = wrap.querySelector('[data-device-picker]');
            if (picker) {
                resetPicker(picker);
                picker.querySelector('[data-device-value]').value = '';
            }
        }
    });
});

// ── Query-string error replay (worker redirects back here on validation fail) ──
const params = new URLSearchParams(window.location.search);
const messages = {
    name: 'Please enter a name, username, or pseudonym (2–100 characters).',
    email: 'Please enter a valid email address (or uncheck "want a reply").',
    apps: 'Please select at least one app to test.',
    device: 'Please pick a device — brand, make, and model.',
    rating: 'Please rate the app from 1 to 5.',
};
const errorParam = params.get('error');
if (errorParam) showError(messages[errorParam] || 'Something went wrong. Please try again.');

// ── Advanced Review gate: install duration ≥ 7 days unlocks the toggle ──
const ADVANCED_UNLOCK_DURATIONS = new Set(['1-2w', '2w+']);
const installSelect = document.querySelector('[data-install-duration]');
const advancedToggle = document.querySelector('[data-advanced-toggle]');
const advancedGate = document.querySelector('[data-advanced-gate]');
const advancedSection = document.querySelector('[data-advanced-section]');

function updateAdvancedGate() {
    if (!installSelect || !advancedToggle) return;
    const eligible = ADVANCED_UNLOCK_DURATIONS.has(installSelect.value);
    advancedToggle.disabled = !eligible;
    if (advancedGate) {
        advancedGate.classList.toggle('unlocked', eligible);
        advancedGate.replaceChildren();
        if (eligible) {
            const strong = document.createElement('strong');
            strong.textContent = 'Unlocked';
            advancedGate.appendChild(strong);
            advancedGate.appendChild(document.createTextNode(' — you can fill in the detailed report card.'));
        } else {
            advancedGate.appendChild(document.createTextNode('Unlocks after '));
            const strong = document.createElement('strong');
            strong.textContent = '7+ days';
            advancedGate.appendChild(strong);
            advancedGate.appendChild(document.createTextNode(" of installed use. Modeled on the report card professional game testers use."));
        }
    }
    if (!eligible) {
        advancedToggle.checked = false;
        if (advancedSection) advancedSection.hidden = true;
    }
}
if (installSelect) installSelect.addEventListener('change', updateAdvancedGate);
if (advancedToggle) {
    advancedToggle.addEventListener('change', () => {
        if (!advancedSection) return;
        advancedSection.hidden = !advancedToggle.checked;
    });
}
updateAdvancedGate();

// ── Composite rubric score (weighted mean across all 8 categories) ──
const RUBRIC_WEIGHTS = {
    rubric_stability: 1.4,      // crashes outweigh polish
    rubric_performance: 1.2,
    rubric_functionality: 1.4,
    rubric_ux: 1.1,
    rubric_visual: 0.7,
    rubric_accessibility: 0.9,
    rubric_onboarding: 0.8,
    rubric_engagement: 1.1,
};
const compositeValue = document.querySelector('[data-composite-value]');
const compositeBar   = document.querySelector('[data-composite-bar]');
const compositeHelp  = document.querySelector('[data-composite-help]');

function updateComposite() {
    if (!compositeValue) return;
    let weighted = 0, totalWeight = 0, filled = 0;
    for (const [name, weight] of Object.entries(RUBRIC_WEIGHTS)) {
        const sel = document.querySelector('select[name="' + name + '"]');
        if (!sel || !sel.value) continue;
        const v = parseFloat(sel.value);
        if (isNaN(v)) continue;
        weighted += v * weight;
        totalWeight += weight;
        filled++;
    }
    if (filled === 0) {
        compositeValue.textContent = '—';
        compositeValue.classList.add('empty');
        if (compositeBar) compositeBar.style.width = '0%';
        if (compositeHelp) compositeHelp.textContent = 'Fill in the report card above to see your overall score.';
        return;
    }
    const score = weighted / totalWeight;
    compositeValue.textContent = score.toFixed(2);
    compositeValue.classList.remove('empty');
    if (compositeBar) compositeBar.style.width = ((score / 5) * 100) + '%';
    if (compositeHelp) {
        const remaining = 8 - filled;
        compositeHelp.textContent = remaining > 0
            ? ('Weighted across ' + filled + ' of 8 categories — ' + remaining + ' to go.')
            : 'All 8 categories scored. Stability + Functionality weigh heaviest.';
    }
}
document.querySelectorAll('.rubric-score').forEach((sel) => {
    sel.addEventListener('change', updateComposite);
});

// ── File Scrubber — strip to printable ASCII (+ LF/CR/TAB), client-side only ──
(function () {
    const MAX_BYTES = 5 * 1024 * 1024; // 5 MB hard cap
    const drop      = document.querySelector('[data-scrub-drop]');
    const input     = document.querySelector('[data-scrub-input]');
    const output    = document.querySelector('[data-scrub-output]');
    const stats     = document.querySelector('[data-scrub-stats]');
    const errorBox  = document.getElementById('scrub-error');
    const btnCopy   = document.querySelector('[data-scrub-copy]');
    const btnDl     = document.querySelector('[data-scrub-download]');
    const btnInsert = document.querySelector('[data-scrub-insert]');
    const btnClear  = document.querySelector('[data-scrub-clear]');
    if (!drop || !input || !output) return;

    let currentName = 'scrubbed.txt';

    function setBtns(on) {
        [btnCopy, btnDl, btnInsert, btnClear].forEach((b) => { if (b) b.disabled = !on; });
    }

    function showScrubError(msg) {
        if (!errorBox) return;
        errorBox.textContent = msg;
        errorBox.style.display = 'block';
    }
    function clearScrubError() {
        if (!errorBox) return;
        errorBox.textContent = '';
        errorBox.style.display = 'none';
    }

    // Byte-level filter: keep only printable ASCII (0x20-0x7E) plus
    // TAB (0x09), LF (0x0A), CR (0x0D). Everything else — control
    // chars, NUL, high-byte UTF-8, anything that could carry an
    // injection payload — is dropped. We never interpret the bytes
    // as anything other than text codepoints.
    function scrubBytes(bytes) {
        const out = new Uint8Array(bytes.length);
        let kept = 0, dropped = 0;
        for (let i = 0; i < bytes.length; i++) {
            const b = bytes[i];
            if (b === 0x09 || b === 0x0A || b === 0x0D || (b >= 0x20 && b <= 0x7E)) {
                out[kept++] = b;
            } else {
                dropped++;
            }
        }
        // Build the string in chunks to avoid stack-overflow on very large arrays.
        let text = '';
        const CHUNK = 0x8000;
        for (let i = 0; i < kept; i += CHUNK) {
            text += String.fromCharCode.apply(null, out.subarray(i, Math.min(i + CHUNK, kept)));
        }
        // Normalize CRLF / lone CR to LF for clean paste targets.
        text = text.replace(/\r\n?/g, '\n');
        return { text, kept, dropped };
    }

    // Second pass: defang shell/batch command-line syntax so the output
    // can't act as a payload when pasted into a terminal or interpreted
    // by anything that parses command-line dialect. We replace, not
    // strip, so the text stays readable in a bug report.
    //
    //   `cmd`               backticks (POSIX command substitution + MD)
    //   $(cmd)  ${VAR}      bash command + variable expansion
    //   %VAR%               batch variable expansion
    //   && / ||             shell command chaining
    //   leading "rm "/"del "/"curl "/"powershell "/etc → prefix with "# SCRUB: "
    const SHELL_LEAD_RE = /^(\s*)(sudo\s|su\s|rm\s|del\s|erase\s|format\s|shutdown\s|reboot\s|mkfs\b|dd\s+if=|fdisk\b|chmod\s|chown\s|curl\s|wget\s|powershell\b|pwsh\b|cmd\s*\/c\b|cmd\s*\/k\b|bash\s|sh\s+-c\b|zsh\s|python\s|python3\s|node\s|deno\s|npm\s|npx\s|pip\s|exec\s|eval\s|source\s|@echo\b|net\s+user\b|reg\s+add\b|reg\s+delete\b|schtasks\b|wmic\b|certutil\b|bitsadmin\b|Invoke-(WebRequest|Expression|RestMethod)\b|iex\b|iwr\b)/gim;
    function neutralizeShell(text) {
        let count = 0;
        const bump = (m) => { count++; return m; };

        // Backticks → apostrophes. Breaks bash command substitution and
        // Markdown code fences in one swing.
        text = text.replace(/`/g, () => { count++; return "'"; });

        // $(cmd) → $ (cmd) — broken substitution, still readable.
        text = text.replace(/\$\(/g, () => { count++; return '$ ('; });
        // ${VAR} → $ {VAR}
        text = text.replace(/\$\{/g, () => { count++; return '$ {'; });

        // %VAR% (batch) → [%]VAR[%]
        text = text.replace(/%([A-Za-z_][A-Za-z0-9_]*)%/g, (_, v) => { count++; return '[%]' + v + '[%]'; });

        // && and || (command chains) → & & / | |
        text = text.replace(/&&/g, () => { count++; return '& &'; });
        text = text.replace(/\|\|/g, () => { count++; return '| |'; });

        // Lines starting with a known-dangerous command word get
        // prefixed with "# SCRUB: " — comment in bash, harmless text
        // in cmd.exe (which doesn't recognize "#" so won't execute it
        // either since the original verb is no longer at line-start).
        text = text.replace(SHELL_LEAD_RE, (_, lead, cmd) => {
            count++;
            return lead + '# SCRUB: ' + cmd;
        });

        return { text, count };
    }

    function fmt(n) { return n.toLocaleString('en-US'); }

    function showStats(file, kept, dropped, neutralized) {
        stats.replaceChildren();
        const txt = (t) => document.createTextNode(t);
        const strong = (t, cls) => {
            const s = document.createElement('strong');
            if (cls) s.className = cls;
            s.textContent = t;
            return s;
        };
        stats.appendChild(txt('Read '));
        stats.appendChild(strong(fmt(file.size) + ' bytes'));
        stats.appendChild(txt(' from '));
        stats.appendChild(strong(file.name));
        stats.appendChild(document.createElement('br'));
        stats.appendChild(txt('Kept '));
        stats.appendChild(strong(fmt(kept) + ' ASCII chars'));
        stats.appendChild(txt(' · Dropped '));
        stats.appendChild(strong(fmt(dropped) + ' non-ASCII bytes', 'scrub-stat-dropped'));
        stats.appendChild(txt(' · Defanged '));
        stats.appendChild(strong(fmt(neutralized) + ' shell pattern' + (neutralized === 1 ? '' : 's'), 'scrub-stat-dropped'));
        stats.hidden = false;
    }

    // Hidden inputs the worker reads to build the PDF attachment.
    // Populated whenever the scrubber has fresh output; cleared when
    // the tester clicks Clear or no file is loaded.
    function setHiddenFormState(text, originalName) {
        const form = document.querySelector('[data-app-tester-form]');
        if (!form) return;
        let hText = form.querySelector('input[name="scrub_text"]');
        let hName = form.querySelector('input[name="scrub_original_name"]');
        if (!hText) {
            hText = document.createElement('input');
            hText.type = 'hidden';
            hText.name = 'scrub_text';
            form.appendChild(hText);
        }
        if (!hName) {
            hName = document.createElement('input');
            hName.type = 'hidden';
            hName.name = 'scrub_original_name';
            form.appendChild(hName);
        }
        hText.value = text || '';
        hName.value = originalName || '';
    }

    async function handleFile(file) {
        clearScrubError();
        if (!file) return;
        if (file.size === 0) {
            showScrubError('That file is empty.');
            return;
        }
        if (file.size > MAX_BYTES) {
            showScrubError('File is ' + fmt(file.size) + ' bytes. Max is 5,242,880 (5 MB).');
            return;
        }
        try {
            const buf = await file.arrayBuffer();
            let bytes = new Uint8Array(buf);
            // Strip UTF-8 BOM if present — otherwise it'd show as garbage.
            if (bytes.length >= 3 && bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) {
                bytes = bytes.subarray(3);
            }
            const ascii = scrubBytes(bytes);
            const neut  = neutralizeShell(ascii.text);
            output.value = neut.text;
            const baseName = (file.name || 'scrubbed').replace(/\.[^./\\]+$/, '') || 'scrubbed';
            currentName = baseName + '.ascii.txt';
            showStats(file, ascii.kept, ascii.dropped, neut.count);
            setBtns(true);
            setHiddenFormState(neut.text, file.name || '');
            if (neut.text.length === 0) {
                showScrubError('Nothing left after scrubbing — the file had no printable ASCII bytes.');
            }
        } catch (err) {
            showScrubError('Could not read file: ' + (err && err.message ? err.message : 'unknown error'));
        }
    }

    // Click anywhere on the drop zone opens the file picker.
    drop.addEventListener('click', () => input.click());
    drop.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            input.click();
        }
    });
    input.addEventListener('change', () => {
        const file = input.files && input.files[0];
        if (file) handleFile(file);
    });

    // Drag and drop. preventDefault on dragover is required for drop to fire.
    ['dragenter', 'dragover'].forEach((evt) => {
        drop.addEventListener(evt, (e) => {
            e.preventDefault();
            e.stopPropagation();
            drop.classList.add('dragover');
        });
    });
    drop.addEventListener('dragleave', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (drop.contains(e.relatedTarget)) return;
        drop.classList.remove('dragover');
    });
    drop.addEventListener('drop', (e) => {
        e.preventDefault();
        e.stopPropagation();
        drop.classList.remove('dragover');
        const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (file) handleFile(file);
    });
    // Block the entire page from hijacking a missed drop and navigating away.
    ['dragover', 'drop'].forEach((evt) => {
        window.addEventListener(evt, (e) => {
            if (!drop.contains(e.target)) e.preventDefault();
        });
    });

    // Buttons
    if (btnCopy) btnCopy.addEventListener('click', async () => {
        if (!output.value) return;
        try {
            await navigator.clipboard.writeText(output.value);
            btnCopy.textContent = 'Copied!';
        } catch (e) {
            output.select();
            try { document.execCommand('copy'); btnCopy.textContent = 'Copied!'; }
            catch (_) { btnCopy.textContent = 'Copy failed'; }
        }
        setTimeout(() => { btnCopy.textContent = 'Copy to clipboard'; }, 1400);
    });

    if (btnDl) btnDl.addEventListener('click', () => {
        if (!output.value) return;
        const blob = new Blob([output.value], { type: 'text/plain;charset=us-ascii' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = currentName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

    // Insert into the best visible form target — prefer bug_steps when
    // the Advanced Review section is open (it has 1000 char headroom),
    // otherwise fall back to notes (500 char limit).
    if (btnInsert) btnInsert.addEventListener('click', () => {
        if (!output.value) return;
        const advSection = document.querySelector('[data-advanced-section]');
        const bugSteps = document.getElementById('bug-steps');
        const notes = document.getElementById('already-notes');
        let target = null;
        if (bugSteps && advSection && !advSection.hidden) target = bugSteps;
        else if (notes) target = notes;
        if (!target) return;
        const max = target.maxLength || 1000;
        const sep = target.value && !target.value.endsWith('\n') ? '\n\n' : '';
        target.value = (target.value + sep + output.value).slice(0, max);
        target.focus();
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const label = target === bugSteps ? 'Inserted into Steps' : 'Inserted into Notes';
        btnInsert.textContent = label;
        setTimeout(() => { btnInsert.textContent = 'Insert into form'; }, 1600);
    });

    if (btnClear) btnClear.addEventListener('click', () => {
        input.value = '';
        output.value = '';
        stats.hidden = true;
        stats.replaceChildren();
        clearScrubError();
        setBtns(false);
        setHiddenFormState('', '');
    });
})();

// ── Submit validation ──
document.querySelectorAll('[data-app-tester-form]').forEach((form) => {
    form.addEventListener('submit', (event) => {
        const checkedApps = form.querySelectorAll('input[name="apps"]:checked');
        if (checkedApps.length === 0) {
            event.preventDefault();
            showError('Please select at least one app to test.');
            return;
        }
        const primaryDevice = form.querySelector('input[name="device"]');
        if (primaryDevice && !primaryDevice.value) {
            event.preventDefault();
            showError('Please pick a device — brand, make, and model.');
            return;
        }
        const replyToggle = form.querySelector('[data-reply-toggle]');
        if (replyToggle && replyToggle.checked) {
            const email = form.querySelector('input[type="email"]');
            if (!email || !email.value || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value)) {
                event.preventDefault();
                showError('Please enter a valid email address (or uncheck "want a reply").');
                return;
            }
        }
        const ratingSelect = form.querySelector('select[name="app_rating"]');
        if (ratingSelect && !ratingSelect.value) {
            event.preventDefault();
            showError('Please rate the app from 1 to 5.');
        }
    });
});
