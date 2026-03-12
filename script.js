/**
 * NoteHub — script.js
 * Full frontend logic: auth, notes, admin panel
 *
 * ⚠️ IMPORTANT: Replace the value of API_URL below with your
 *    deployed Google Apps Script Web App URL before using.
 */

// ═══════════════════════════════════════════════════
//  CONFIG — Update this after deploying Apps Script
// ═══════════════════════════════════════════════════
const API_URL = "https://script.google.com/macros/s/YOUR_SCRIPT_ID/exec";
// Example: "https://script.google.com/macros/s/AKfycbxABC123.../exec"

// ═══════════════════════════════════════════════════
//  UTILITY HELPERS
// ═══════════════════════════════════════════════════

function showMsg(id, text, type = "error") {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = text;
  el.className = "msg-box " + type;
}

function clearMsg(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = "";
  el.className = "msg-box";
}

function setLoading(btnId, loading) {
  const btn = document.getElementById(btnId);
  if (!btn) return;
  const text   = btn.querySelector(".btn-text");
  const loader = btn.querySelector(".btn-loader");
  btn.disabled = loading;
  if (text)   text.classList.toggle("hidden", loading);
  if (loader) loader.classList.toggle("hidden", !loading);
}

function togglePassword(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  if (input.type === "password") {
    input.type = "text";
    btn.textContent = "hide";
  } else {
    input.type = "password";
    btn.textContent = "show";
  }
}

// API helper — always returns parsed JSON or throws
async function api(action, payload = {}) {
  const params = new URLSearchParams({ action, ...payload });
  const res = await fetch(API_URL + "?" + params.toString());
  if (!res.ok) throw new Error("Network error: " + res.status);
  const data = await res.json();
  return data;
}

// POST version (for large content)
async function apiPost(action, payload = {}) {
  const body = JSON.stringify({ action, ...payload });
  const res = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain" }, // CORS workaround for Apps Script
    body,
  });
  if (!res.ok) throw new Error("Network error: " + res.status);
  return await res.json();
}

// Session
function getSession() {
  try { return JSON.parse(localStorage.getItem("notehub_session") || "null"); }
  catch { return null; }
}
function setSession(data) {
  localStorage.setItem("notehub_session", JSON.stringify(data));
}
function clearSession() {
  localStorage.removeItem("notehub_session");
}
function requireAuth() {
  const s = getSession();
  if (!s) { window.location.href = "index.html"; return null; }
  return s;
}
function requireAdmin() {
  const s = requireAuth();
  if (!s) return null;
  if (s.is_admin !== "TRUE" && s.is_admin !== true) {
    window.location.href = "notes.html";
    return null;
  }
  return s;
}
function logout() {
  clearSession();
  window.location.href = "index.html";
}
function goAdmin() {
  window.location.href = "admin.html";
}

// ═══════════════════════════════════════════════════
//  AUTH — LOGIN + SIGNUP (index.html)
// ═══════════════════════════════════════════════════

function switchTab(tab) {
  document.getElementById("panel-login").classList.toggle("hidden", tab !== "login");
  document.getElementById("panel-signup").classList.toggle("hidden", tab !== "signup");
  document.getElementById("tab-login").classList.toggle("active", tab === "login");
  document.getElementById("tab-signup").classList.toggle("active", tab === "signup");
}

function validateUsername(input) {
  const val = input.value;
  const hint = document.getElementById("username-hint");
  const valid = /^[a-zA-Z0-9]{3,16}$/.test(val);
  if (!hint) return valid;
  if (val.length === 0) { hint.textContent = ""; hint.className = "validation-hint"; return false; }
  if (val.length < 3)   { hint.textContent = "Too short (min 3 chars)"; hint.className = "validation-hint err"; return false; }
  if (val.length > 16)  { hint.textContent = "Too long (max 16 chars)";  hint.className = "validation-hint err"; return false; }
  if (!/^[a-zA-Z0-9]+$/.test(val)) {
    hint.textContent = "Only letters and numbers allowed";
    hint.className = "validation-hint err"; return false;
  }
  hint.textContent = "✓ Looks good"; hint.className = "validation-hint ok"; return true;
}

function checkPasswordStrength(password) {
  const bar   = document.getElementById("strength-bar");
  const label = document.getElementById("strength-label");
  if (!bar || !label) return;
  if (!password) { bar.style.width = "0"; label.textContent = ""; return; }
  let score = 0;
  if (password.length >= 8)  score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^a-zA-Z0-9]/.test(password)) score++;
  if (score <= 1) {
    bar.style.width = "28%"; bar.style.background = "#e74c3c";
    label.textContent = "Weak"; label.style.color = "#e74c3c";
  } else if (score <= 3) {
    bar.style.width = "58%"; bar.style.background = "#e67e22";
    label.textContent = "Medium"; label.style.color = "#e67e22";
  } else {
    bar.style.width = "100%"; bar.style.background = "#2e7d5a";
    label.textContent = "Strong"; label.style.color = "#2e7d5a";
  }
}

async function handleLogin(e) {
  e.preventDefault();
  clearMsg("login-msg");
  const username = document.getElementById("login-username").value.trim();
  const password = document.getElementById("login-password").value;
  if (!username || !password) { showMsg("login-msg", "Please fill in all fields."); return; }
  setLoading("login-btn", true);
  try {
    const res = await api("loginUser", { username, password });
    if (res.success) {
      setSession(res.user);
      window.location.href = res.user.is_admin === "TRUE" ? "admin.html" : "notes.html";
    } else {
      showMsg("login-msg", res.message || "Invalid username or password.");
    }
  } catch (err) {
    showMsg("login-msg", "Connection error. Is the API URL set?");
    console.error(err);
  }
  setLoading("login-btn", false);
}

async function handleSignup(e) {
  e.preventDefault();
  clearMsg("signup-msg");
  const username = document.getElementById("signup-username").value.trim();
  const password = document.getElementById("signup-password").value;
  const confirm  = document.getElementById("signup-confirm").value;
  const human    = document.getElementById("signup-human").value.trim();

  if (!validateUsername(document.getElementById("signup-username"))) {
    showMsg("signup-msg", "Please enter a valid username (3–16 chars, letters & numbers only)."); return;
  }
  if (password.length < 8) {
    showMsg("signup-msg", "Password must be at least 8 characters."); return;
  }
  if (password !== confirm) {
    showMsg("signup-msg", "Passwords do not match."); return;
  }
  if (human.toUpperCase() !== "HUMAN") {
    showMsg("signup-msg", "Human verification failed. Type the word HUMAN."); return;
  }

  setLoading("signup-btn", true);
  try {
    const res = await api("createUser", { username, password });
    if (res.success) {
      showMsg("signup-msg", "Account created! Signing you in…", "success");
      setTimeout(async () => {
        const loginRes = await api("loginUser", { username, password });
        if (loginRes.success) {
          setSession(loginRes.user);
          window.location.href = "notes.html";
        }
      }, 900);
    } else {
      showMsg("signup-msg", res.message || "Could not create account.");
    }
  } catch (err) {
    showMsg("signup-msg", "Connection error. Is the API URL set?");
    console.error(err);
  }
  setLoading("signup-btn", false);
}

// ═══════════════════════════════════════════════════
//  NOTES PAGE (notes.html)
// ═══════════════════════════════════════════════════

let allNotes = [];
let pendingDeleteId = null;

function initNotesPage() {
  const session = requireAuth();
  if (!session) return;

  document.getElementById("nav-username").textContent = session.username;
  if (session.is_admin === "TRUE") {
    const adminBtn = document.getElementById("admin-btn");
    if (adminBtn) adminBtn.style.display = "inline-flex";
  }

  // Char counter
  const textarea = document.getElementById("note-content");
  if (textarea) {
    textarea.addEventListener("input", () => {
      const count = textarea.value.length;
      document.getElementById("char-count").textContent = count + " / 2000";
      if (count > 2000) textarea.value = textarea.value.slice(0, 2000);
    });
  }

  loadNotes();
}

async function loadNotes() {
  const session = getSession();
  document.getElementById("notes-loading").classList.remove("hidden");
  document.getElementById("notes-grid").innerHTML = "";
  document.getElementById("notes-empty").classList.add("hidden");

  try {
    const res = await api("getNotes", { username: session.username });
    document.getElementById("notes-loading").classList.add("hidden");
    if (res.success) {
      allNotes = res.notes || [];
      renderNotes(allNotes);
    } else {
      document.getElementById("notes-empty").classList.remove("hidden");
    }
  } catch (err) {
    document.getElementById("notes-loading").classList.add("hidden");
    document.getElementById("notes-empty").classList.remove("hidden");
    console.error(err);
  }
}

function renderNotes(notes) {
  const grid = document.getElementById("notes-grid");
  const count = document.getElementById("note-count");
  if (count) count.textContent = "(" + notes.length + ")";

  if (notes.length === 0) {
    document.getElementById("notes-empty").classList.remove("hidden");
    grid.innerHTML = "";
    return;
  }
  document.getElementById("notes-empty").classList.add("hidden");

  grid.innerHTML = notes.map(n => `
    <div class="note-card" data-id="${n.note_id}">
      <div class="note-body">${escapeHtml(n.content)}</div>
      <div class="note-meta">
        <span class="note-time">${formatTime(n.timestamp)}</span>
        <button class="note-delete-btn" onclick="openDeleteModal('${n.note_id}')">✕ Delete</button>
      </div>
    </div>
  `).join("");
}

function filterNotes(query) {
  const q = query.toLowerCase();
  const filtered = allNotes.filter(n => n.content.toLowerCase().includes(q));
  renderNotes(filtered);
}

async function saveNote() {
  clearMsg("note-msg");
  const session = getSession();
  const content = document.getElementById("note-content").value.trim();
  if (!content) { showMsg("note-msg", "Write something first!"); return; }
  if (content.length > 2000) { showMsg("note-msg", "Note too long (max 2000 chars)."); return; }

  const btn = document.querySelector(".composer-card .btn-primary");
  const textEl  = btn.querySelector(".btn-text");
  const loadEl  = btn.querySelector(".btn-loader");
  btn.disabled = true;
  textEl.classList.add("hidden");
  loadEl.classList.remove("hidden");

  try {
    const res = await apiPost("saveNote", { username: session.username, content });
    if (res.success) {
      document.getElementById("note-content").value = "";
      document.getElementById("char-count").textContent = "0 / 2000";
      showMsg("note-msg", "Note saved!", "success");
      await loadNotes();
      setTimeout(() => clearMsg("note-msg"), 2000);
    } else {
      showMsg("note-msg", res.message || "Could not save note.");
    }
  } catch (err) {
    showMsg("note-msg", "Connection error.");
    console.error(err);
  }
  btn.disabled = false;
  textEl.classList.remove("hidden");
  loadEl.classList.add("hidden");
}

function openDeleteModal(noteId) {
  pendingDeleteId = noteId;
  document.getElementById("delete-modal").classList.remove("hidden");
}
function closeDeleteModal() {
  pendingDeleteId = null;
  document.getElementById("delete-modal").classList.add("hidden");
}
async function confirmDelete() {
  if (!pendingDeleteId) return;
  const btn = document.getElementById("confirm-delete-btn");
  btn.disabled = true; btn.textContent = "Deleting…";
  try {
    const res = await api("deleteNote", { note_id: pendingDeleteId });
    if (res.success) {
      closeDeleteModal();
      allNotes = allNotes.filter(n => n.note_id !== pendingDeleteId);
      renderNotes(allNotes);
    }
  } catch (err) { console.error(err); }
  btn.disabled = false; btn.textContent = "Delete";
}

// ═══════════════════════════════════════════════════
//  ADMIN PAGE (admin.html)
// ═══════════════════════════════════════════════════

let adminAction = null; // { type: 'deleteUser'|'deleteNote', id }

function initAdminPage() {
  const session = requireAdmin();
  if (!session) return;
  loadAdminUsers();
  loadAdminStats();
}

function switchAdminTab(tab) {
  ["users","notes","logs"].forEach(t => {
    document.getElementById("apanel-" + t).classList.toggle("hidden", t !== tab);
    document.getElementById("atab-"   + t).classList.toggle("active", t === tab);
  });
  if (tab === "notes") loadAdminNotes();
  if (tab === "logs")  loadAdminLogs();
}

async function loadAdminStats() {
  try {
    const [usersRes, notesRes, logsRes] = await Promise.all([
      api("getAllUsers"),
      api("getAllNotes"),
      api("getLogs"),
    ]);
    if (usersRes.success) document.getElementById("stat-users").textContent = usersRes.users.length;
    if (notesRes.success) document.getElementById("stat-notes").textContent = notesRes.notes.length;
    if (logsRes.success)  document.getElementById("stat-logs").textContent  = logsRes.logs.length;
  } catch(e) { console.error(e); }
}

async function loadAdminUsers() {
  const tbody = document.getElementById("users-tbody");
  tbody.innerHTML = `<tr><td colspan="4" class="loading-row"><div class="spinner sm"></div> Loading…</td></tr>`;
  try {
    const res = await api("getAllUsers");
    if (!res.success) { tbody.innerHTML = `<tr><td colspan="4" class="loading-row">Error loading users.</td></tr>`; return; }
    tbody.innerHTML = res.users.map(u => `
      <tr>
        <td><span style="font-family:var(--font-mono);font-size:0.88rem;">${escapeHtml(u.username)}</span></td>
        <td>${formatTime(u.created_at)}</td>
        <td><span class="badge ${u.is_admin === 'TRUE' ? 'admin' : 'user'}">${u.is_admin === 'TRUE' ? 'Admin' : 'User'}</span></td>
        <td>${u.is_admin === 'TRUE' ? '<span style="opacity:0.3;font-size:0.78rem;">Protected</span>' :
          `<button class="admin-delete-btn" onclick="adminDeleteUser('${escapeHtml(u.username)}')">Delete</button>`}
        </td>
      </tr>
    `).join("");
  } catch(e) {
    tbody.innerHTML = `<tr><td colspan="4" class="loading-row">Connection error.</td></tr>`;
  }
}

async function loadAdminNotes() {
  const tbody = document.getElementById("notes-tbody");
  tbody.innerHTML = `<tr><td colspan="5" class="loading-row"><div class="spinner sm"></div> Loading…</td></tr>`;
  try {
    const res = await api("getAllNotes");
    if (!res.success) { tbody.innerHTML = `<tr><td colspan="5" class="loading-row">Error.</td></tr>`; return; }
    tbody.innerHTML = res.notes.map(n => `
      <tr>
        <td><span style="font-family:var(--font-mono);font-size:0.75rem;opacity:0.6">${escapeHtml(n.note_id)}</span></td>
        <td><span style="font-family:var(--font-mono);font-size:0.85rem;">${escapeHtml(n.username)}</span></td>
        <td><span class="note-preview">${escapeHtml(n.content)}</span></td>
        <td>${formatTime(n.timestamp)}</td>
        <td><button class="admin-delete-btn" onclick="adminDeleteNote('${escapeHtml(n.note_id)}')">Delete</button></td>
      </tr>
    `).join("");
  } catch(e) {
    tbody.innerHTML = `<tr><td colspan="5" class="loading-row">Connection error.</td></tr>`;
  }
}

async function loadAdminLogs() {
  const tbody = document.getElementById("logs-tbody");
  tbody.innerHTML = `<tr><td colspan="4" class="loading-row"><div class="spinner sm"></div> Loading…</td></tr>`;
  try {
    const res = await api("getLogs");
    if (!res.success) { tbody.innerHTML = `<tr><td colspan="4" class="loading-row">Error.</td></tr>`; return; }
    tbody.innerHTML = res.logs.slice().reverse().map(l => `
      <tr>
        <td>${formatTime(l.timestamp)}</td>
        <td><span style="font-family:var(--font-mono);font-size:0.8rem;color:#c9622a;">${escapeHtml(l.event)}</span></td>
        <td>${escapeHtml(l.username)}</td>
        <td style="font-size:0.82rem;opacity:0.65;">${escapeHtml(l.details)}</td>
      </tr>
    `).join("");
  } catch(e) {
    tbody.innerHTML = `<tr><td colspan="4" class="loading-row">Connection error.</td></tr>`;
  }
}

function adminDeleteUser(username) {
  adminAction = { type: "deleteUser", id: username };
  document.getElementById("modal-title-text").textContent = "Delete User?";
  document.getElementById("modal-body-text").textContent  = `Delete user "${username}" and all their notes? This cannot be undone.`;
  document.getElementById("admin-modal").classList.remove("hidden");
  document.getElementById("modal-confirm-btn").onclick = executeAdminAction;
}

function adminDeleteNote(noteId) {
  adminAction = { type: "deleteNote", id: noteId };
  document.getElementById("modal-title-text").textContent = "Delete Note?";
  document.getElementById("modal-body-text").textContent  = "Permanently delete this note? This cannot be undone.";
  document.getElementById("admin-modal").classList.remove("hidden");
  document.getElementById("modal-confirm-btn").onclick = executeAdminAction;
}

function closeAdminModal() {
  adminAction = null;
  document.getElementById("admin-modal").classList.add("hidden");
}

async function executeAdminAction() {
  if (!adminAction) return;
  const btn = document.getElementById("modal-confirm-btn");
  btn.disabled = true; btn.textContent = "Working…";
  try {
    let res;
    if (adminAction.type === "deleteUser") {
      res = await api("deleteUser", { username: adminAction.id });
      if (res.success) { closeAdminModal(); loadAdminUsers(); loadAdminStats(); }
    } else if (adminAction.type === "deleteNote") {
      res = await api("deleteNote", { note_id: adminAction.id });
      if (res.success) { closeAdminModal(); loadAdminNotes(); loadAdminStats(); }
    }
  } catch(e) { console.error(e); }
  btn.disabled = false; btn.textContent = "Confirm";
}

function filterTable(tableId, query) {
  const table = document.getElementById(tableId);
  if (!table) return;
  const q = query.toLowerCase();
  Array.from(table.querySelectorAll("tbody tr")).forEach(row => {
    row.style.display = row.textContent.toLowerCase().includes(q) ? "" : "none";
  });
}

// ═══════════════════════════════════════════════════
//  UTILS
// ═══════════════════════════════════════════════════
function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatTime(ts) {
  if (!ts) return "—";
  try {
    const d = new Date(ts);
    return d.toLocaleDateString("en-US", { month:"short", day:"numeric", year:"numeric" })
      + " " + d.toLocaleTimeString("en-US", { hour:"2-digit", minute:"2-digit" });
  } catch { return ts; }
}

// ═══════════════════════════════════════════════════
//  PAGE ROUTER — run correct init per page
// ═══════════════════════════════════════════════════
document.addEventListener("DOMContentLoaded", () => {
  const path = window.location.pathname;
  if (path.endsWith("notes.html"))  initNotesPage();
  if (path.endsWith("admin.html"))  initAdminPage();
  // index.html: redirect if already logged in
  if (path.endsWith("index.html") || path.endsWith("/")) {
    const s = getSession();
    if (s) window.location.href = s.is_admin === "TRUE" ? "admin.html" : "notes.html";
  }
});
