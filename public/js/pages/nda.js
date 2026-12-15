// Copyright (c) 2026 Shane Smith / Sassy Consulting LLC. All rights reserved.
// Proprietary source. This notice is Copyright Management Information (17 U.S.C. 1202); removal or alteration prohibited.
// Moved out of nda.html so the CSP can drop 'unsafe-inline' for scripts. Runs at the
// same point in the document as the inline block it replaced (classic, not deferred).

// ═══════════════════════════════════════════
// STATE
// ═══════════════════════════════════════════
let currentStep = 1;
let sigMode = 'draw';
let isDrawing = false;
let hasSig = false;
let selectedPlatform = null;
let signatureToken = null;
let ndaScrolledFully = false;

// ═══════════════════════════════════════════
// STEP NAVIGATION
// ═══════════════════════════════════════════
function goToStep(n) {
  currentStep = n;
  document.querySelectorAll('.step').forEach(s => {
    const sn = +s.dataset.step;
    s.classList.remove('active','done');
    if (sn < n) s.classList.add('done');
    if (sn === n) s.classList.add('active');
  });
  document.querySelectorAll('.section').forEach(s => s.classList.remove('visible'));
  const secs = ['sec-review','sec-sign','sec-download'];
  document.getElementById(secs[n-2]).classList.add('visible');
  window.scrollTo({top:0,behavior:'smooth'});
}

// Auto-init document scroll watcher on load
initDocScroll();

// ═══════════════════════════════════════════
// STEP 2: DOCUMENT SCROLL TRACKING
// ═══════════════════════════════════════════
function initDocScroll() {
  // For PDF iframe, we use a simple timer + manual acknowledgment approach
  // since cross-origin iframe scroll detection is unreliable
  const btn = document.getElementById('proceedToSign');
  // Enable after 30 seconds (reasonable reading time), or user can scroll to bottom
  setTimeout(() => {
    btn.disabled = false;
    ndaScrolledFully = true;
  }, 15000); // 15 second minimum review time

  // Also try to detect iframe scroll for embedded viewers
  try {
    const frame = document.getElementById('ndaFrame');
    frame.addEventListener('load', () => {
      try {
        const doc = frame.contentDocument || frame.contentWindow.document;
        doc.addEventListener('scroll', () => {
          const sh = doc.documentElement.scrollHeight;
          const st = doc.documentElement.scrollTop;
          const ch = doc.documentElement.clientHeight;
          if (st + ch >= sh - 100) {
            btn.disabled = false;
            ndaScrolledFully = true;
          }
        });
      } catch(e) { /* cross-origin - timer fallback handles it */ }
    });
  } catch(e) {}
}

// ═══════════════════════════════════════════
// STEP 3: SIGNATURE PAD
// ═══════════════════════════════════════════
const canvas = document.getElementById('sigCanvas');
const ctx = canvas.getContext('2d');

function resizeCanvas() {
  const rect = canvas.parentElement.getBoundingClientRect();
  canvas.width = rect.width;
  canvas.height = 160;
  ctx.strokeStyle = getComputedStyle(document.body).color || '#e8eaf0';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);
window.addEventListener('sc-themechange', () => { ctx.strokeStyle = getComputedStyle(document.body).color; });

function getPos(e) {
  const rect = canvas.getBoundingClientRect();
  const touch = e.touches ? e.touches[0] : e;
  return { x: touch.clientX - rect.left, y: touch.clientY - rect.top };
}

canvas.addEventListener('pointerdown', e => {
  isDrawing = true;
  const p = getPos(e);
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (!isDrawing) return;
  const p = getPos(e);
  ctx.lineTo(p.x, p.y);
  ctx.stroke();
  hasSig = true;
  canvas.classList.add('has-sig');
  updateSignBtn();
});
canvas.addEventListener('pointerup', () => { isDrawing = false; });
canvas.addEventListener('pointerleave', () => { isDrawing = false; });

function switchSigMode(mode, btn) {
  sigMode = mode;
  document.querySelectorAll('.sig-tab').forEach(t => t.classList.remove('active'));
  const tab = btn || document.querySelector('.sig-tab[data-arg="' + mode + '"]');
  if (tab) tab.classList.add('active');
  if (mode === 'draw') {
    document.getElementById('sigDrawArea').style.display = 'block';
    document.getElementById('sigTyped').classList.remove('visible');
  } else {
    document.getElementById('sigDrawArea').style.display = 'none';
    document.getElementById('sigTyped').classList.add('visible');
  }
  updateSignBtn();
}

function clearSignature() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  hasSig = false;
  canvas.classList.remove('has-sig');
  document.getElementById('sigTyped').value = '';
  updateSignBtn();
}

document.getElementById('sigTyped').addEventListener('input', updateSignBtn);

// Consent checkboxes
['consentRead','consentElectronic','consentBind','consentRetention'].forEach(id => {
  document.getElementById(id).addEventListener('change', updateSignBtn);
});

function updateSignBtn() {
  const allChecked = ['consentRead','consentElectronic','consentBind','consentRetention'].every(
    id => document.getElementById(id).checked
  );
  const hasSigInput = sigMode === 'draw' ? hasSig : document.getElementById('sigTyped').value.trim().length > 2;
  document.getElementById('signBtn').disabled = !(allChecked && hasSigInput);
}

// ═══════════════════════════════════════════
// STEP 3: SUBMIT
// ═══════════════════════════════════════════
async function submitSignature() {
  // Validate fields
  const fields = [
    {id:'sigName',req:true},
    {id:'sigAddress',req:true},
    {id:'sigJurisdiction',req:true},
    {id:'sigEmail',req:true,email:true},
    {id:'sigTitle',req:true},
    {id:'sigInitials',req:true}
  ];
  let valid = true;
  fields.forEach(f => {
    const el = document.getElementById(f.id);
    const field = el.closest('.field');
    const val = el.value.trim();
    if (f.req && !val) { field.classList.add('invalid'); valid = false; }
    else if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) { field.classList.add('invalid'); valid = false; }
    else { field.classList.remove('invalid'); }
  });
  if (!valid) { showToast('Please complete all required fields.','error'); return; }

  const btn = document.getElementById('signBtn');
  btn.classList.add('loading');
  btn.disabled = true;

  // Capture signature data
  let signatureData;
  if (sigMode === 'draw') {
    signatureData = canvas.toDataURL('image/png');
  } else {
    signatureData = 'typed:' + document.getElementById('sigTyped').value.trim();
  }

  const payload = {
    name: document.getElementById('sigName').value.trim(),
    organization: document.getElementById('sigOrg').value.trim(),
    address: document.getElementById('sigAddress').value.trim(),
    jurisdiction: document.getElementById('sigJurisdiction').value.trim(),
    email: document.getElementById('sigEmail').value.trim(),
    title: document.getElementById('sigTitle').value.trim(),
    initials: document.getElementById('sigInitials').value.trim().toUpperCase(),
    signature_data: signatureData,
    signature_mode: sigMode,
    consents: {
      read: document.getElementById('consentRead').checked,
      electronic: document.getElementById('consentElectronic').checked,
      bind: document.getElementById('consentBind').checked,
      retention: document.getElementById('consentRetention').checked
    },
    user_agent: navigator.userAgent,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    screen: `${screen.width}x${screen.height}`
  };

  try {
    const res = await fetch('/api/nda/sign', {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.success) {
      signatureToken = data.token;
      document.getElementById('dlEmail').textContent = payload.email;
      document.getElementById('dlAgreementNo').textContent = data.agreement_no;
      document.getElementById('dlTimestamp').textContent = data.signed_at;
      document.getElementById('dlDocHash').textContent = data.doc_hash;
      goToStep(4);
      showToast('NDA executed successfully!','success');
    } else {
      showToast(data.error || 'Signing failed. Please try again.','error');
    }
  } catch(e) {
    showToast('Connection error. Please try again.','error');
  }
  btn.classList.remove('loading');
  btn.disabled = false;
}

// ═══════════════════════════════════════════
// STEP 4: DOWNLOAD
// ═══════════════════════════════════════════
function selectPlatform(p) {
  selectedPlatform = p;
  document.querySelectorAll('.platform-btn').forEach(b => b.classList.remove('selected'));
  document.querySelector(`[data-platform="${p}"]`).classList.add('selected');
  document.getElementById('downloadBtn').disabled = false;
}

async function startDownload() {
  if (!selectedPlatform || !signatureToken) return;
  const btn = document.getElementById('downloadBtn');
  btn.classList.add('loading');

  try {
    const res = await fetch('/api/nda/download', {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({token: signatureToken, platform: selectedPlatform})
    });
    const data = await res.json();
    if (data.download_url) {
      window.location.href = data.download_url;
      showToast('Download starting...','success');
    } else {
      showToast(data.error || 'Download unavailable.','error');
    }
  } catch(e) {
    showToast('Connection error.','error');
  }
  btn.classList.remove('loading');
}

// ═══════════════════════════════════════════
// TOAST
// ═══════════════════════════════════════════
function showToast(msg, type='') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'toast show ' + type;
  setTimeout(() => t.classList.remove('show'), 4000);
}
