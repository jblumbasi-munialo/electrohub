import { auth } from './firebase-init.js';
import { onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
import { getStorage, ref as storageRef, uploadBytes, getDownloadURL } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-storage.js';

const $ = (id) => document.getElementById(id);
const state = { user: null, profile: null, original: null, dirty: false, saving: false };
const ALLOWED = ['display_name', 'phone', 'avatar_url'];
const SELLER_FIELDS = ['business_name', 'location', 'bio', 'mpesa_phone', 'mpesa_till'];
let eventsWired = false;

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    location.href = '/';
    return;
  }
  state.user = user;
  await loadProfile();
});

async function loadProfile() {
  try {
    const token = await state.user.getIdToken();
    const res = await fetch('/api/profile', { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
    const profile = await res.json();
    state.profile = profile;
    state.original = { ...profile };
    render(profile);
    $('loading').classList.add('hidden');
    $('content').classList.remove('hidden');
    $('save-bar').classList.remove('hidden');
    if (!eventsWired) wireEvents();
  } catch (err) {
    $('loading').innerHTML = `<div style="padding:24px;color:var(--danger)"><strong>Couldn't load profile.</strong><br><small>${escapeHtml(err.message)}</small><br><br><button class="btn btn-primary" onclick="location.reload()">Retry</button></div>`;
  }
}

function render(p) {
  const name = p.display_name || (p.email || '').split('@')[0] || 'User';
  $('hero-name').textContent = name;
  $('hero-email').textContent = p.email || '';
  $('avatar-initials').textContent = initials(name);
  if (p.avatar_url) $('avatar').innerHTML = `<img src="${escapeAttr(p.avatar_url)}" alt="">`;
  const chips = [];
  if (p.role && p.role !== 'buyer') chips.push(`<span class="chip role-${p.role}"><i class="fa-solid fa-${p.role === 'admin' ? 'shield' : 'store'}"></i> ${p.role}</span>`);
  if (p.verified) chips.push('<span class="chip verified"><i class="fa-solid fa-circle-check"></i> Verified</span>');
  $('chips').innerHTML = chips.join('');
  for (const key of [...ALLOWED, ...SELLER_FIELDS]) {
    const el = $(key);
    if (el && p[key] != null) el.value = p[key];
  }
  $('email-readonly').value = p.email || '';
  if (p.role === 'seller' || p.role === 'admin') {
    $('tab-seller').hidden = false;
  }
  state.dirty = false;
  updateSaveBar();
}

function wireEvents() {
  eventsWired = true;
  document.querySelectorAll('.input:not(:disabled)').forEach((input) => {
    input.addEventListener('input', () => {
      state.dirty = true;
      updateSaveBar();
      if (input.id === 'phone') validatePhone();
    });
  });
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((t) => t.setAttribute('aria-selected', 'false'));
      document.querySelectorAll('.panel').forEach((p) => p.removeAttribute('data-active'));
      tab.setAttribute('aria-selected', 'true');
      document.querySelector(`.panel[data-panel="${tab.dataset.tab}"]`).setAttribute('data-active', 'true');
    });
  });
  $('save-btn').addEventListener('click', save);
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); if (state.dirty) save(); }
  });
  $('avatar-btn').addEventListener('click', () => $('avatar-input').click());
  $('avatar-input').addEventListener('change', onAvatarChange);
  $('signout-all').addEventListener('click', async () => { await signOut(auth); location.href = '/'; });
  $('delete-account').addEventListener('click', () => confirmDialog('Delete your account?', 'This permanently removes your profile. Orders are kept for records.', () => toast('Account deletion is not yet available. Contact support.', 'error')));
  window.addEventListener('beforeunload', (e) => { if (state.dirty) { e.preventDefault(); e.returnValue = ''; } });
}

async function save() {
  if (state.saving || !state.dirty) return;
  if (!validatePhone()) return;
  state.saving = true;
  $('save-btn').innerHTML = '<span class="spinner"></span> Saving...';
  $('save-btn').disabled = true;
  try {
    const token = await state.user.getIdToken();
    const profilePayload = {};
    for (const k of ALLOWED) {
      const el = $(k);
      if (el && el.value !== (state.original[k] ?? '')) profilePayload[k] = el.value;
    }
    const sellerPayload = {};
    for (const k of SELLER_FIELDS) {
      const el = $(k);
      if (el && el.value !== (state.original[k] ?? '')) sellerPayload[k] = el.value;
    }
    if (Object.keys(profilePayload).length) {
      const res = await fetch('/api/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(profilePayload) });
      if (!res.ok) throw new Error(`Profile: ${await res.text()}`);
    }
    if (Object.keys(sellerPayload).length) {
      const res = await fetch('/api/seller-profile', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(sellerPayload) });
      if (!res.ok) throw new Error(`Seller: ${await res.text()}`);
    }
    await loadProfile();
    toast('Profile saved', 'success');
  } catch (err) {
    toast(`Save failed: ${err.message}`, 'error');
  } finally {
    state.saving = false;
    updateSaveBar();
  }
}

function updateSaveBar() {
  $('save-btn').disabled = !state.dirty || state.saving;
  $('save-btn').innerHTML = state.saving ? '<span class="spinner"></span> Saving...' : 'Save changes';
  const s = $('save-status');
  s.textContent = state.dirty ? 'Unsaved changes' : 'All changes saved';
  s.classList.toggle('dirty', state.dirty);
}

async function onAvatarChange(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  if (file.size > 3 * 1024 * 1024) return toast('Image must be under 3 MB', 'error');
  if (!file.type.startsWith('image/')) return toast('Please choose an image', 'error');
  const objectUrl = URL.createObjectURL(file);
  $('avatar').innerHTML = `<img src="${objectUrl}" alt="">`;
  try {
    const storage = getStorage();
    const path = `avatars/${state.user.uid}.${(file.name.split('.').pop() || 'jpg').toLowerCase()}`;
    const sRef = storageRef(storage, path);
    await uploadBytes(sRef, file);
    const downloadUrl = await getDownloadURL(sRef);
    const token = await state.user.getIdToken();
    const res = await fetch('/api/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ avatar_url: downloadUrl }) });
    if (!res.ok) throw new Error(await res.text());
    state.original.avatar_url = downloadUrl;
    state.profile.avatar_url = downloadUrl;
    toast('Photo updated', 'success');
  } catch (err) {
    toast(`Upload failed: ${err.message}`, 'error');
  }
}

function validatePhone() {
  const el = $('phone');
  const field = $('phone-field');
  if (!el.value) { field.classList.remove('has-error'); el.classList.remove('has-error'); return true; }
  const ok = /^\+254[17]\d{8}$/.test(el.value.replace(/\s+/g, ''));
  field.classList.toggle('has-error', !ok);
  el.classList.toggle('has-error', !ok);
  return ok;
}

function toast(msg, type = 'success') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<i class="fa-solid fa-${type === 'success' ? 'check' : 'exclamation-triangle'}"></i> ${escapeHtml(msg)}`;
  $('toasts').appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

function confirmDialog(title, message, onConfirm) {
  const d = $('confirm-dialog');
  $('confirm-title').textContent = title;
  $('confirm-message').textContent = message;
  $('confirm-ok').onclick = () => { d.close(); onConfirm(); };
  $('confirm-cancel').onclick = () => d.close();
  d.showModal();
}

function initials(str) { return (str || 'U').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase(); }
function escapeHtml(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function escapeAttr(s) { return escapeHtml(s); }
