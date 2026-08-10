const API_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:8787/api'
    : 'https://winter-cloud-04a2.dtech2services.workers.dev/api';

let session = null;
let currentSection = null;
let currentData = null;

// Sections Definition
const SECTIONS = [
    { id: 'home', label: 'Home Page' },
    { id: 'about', label: 'About Us' },
    { id: 'solutions', label: 'Solutions/Services' },
    { id: 'impact', label: 'Impact' },
    { id: 'portfolio', label: 'Portfolio' },
    { id: 'products', label: 'Products' },
    { id: 'news', label: 'News & Specials' },
    { id: 'team', label: 'Team' },
    { id: 'clients', label: 'Clients & Partners' },
    { id: 'gallery', label: 'Gallery' },
    { id: 'testimonials', label: 'Testimonials' },
    { id: 'contact', label: 'Contact' },
    { id: 'users', label: 'Manage Users', adminOnly: true },
    { id: 'drafts', label: 'Review Drafts', adminOnly: true },
    { id: 'trash', label: 'Trash / Restore', adminOnly: true }
];

document.addEventListener('DOMContentLoaded', () => {
    checkSession();

    document.getElementById('login-form').addEventListener('submit', handleLogin);
    document.getElementById('logout-btn').addEventListener('click', handleLogout);
});

function showToast(msg, type='success') {
    const area = document.getElementById('notification-area');
    const toast = document.createElement('div');
    toast.className = `toast show ${type}`;
    toast.textContent = msg;
    area.appendChild(toast);
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

async function fetchWithAuth(url, options = {}) {
    if (!options.headers) options.headers = {};
    if (session && session.token) {
        options.headers['Authorization'] = `Bearer ${session.token}`;
    }
    const res = await fetch(url, options);
    if (res.status === 401) {
        handleLogout();
        throw new Error('Session expired');
    }
    return res;
}

function checkSession() {
    const stored = localStorage.getItem('admin_session');
    if (stored) {
        session = JSON.parse(stored);
        showDashboard();
    } else {
        showLogin();
    }
}

async function handleLogin(e) {
    e.preventDefault();
    const u = document.getElementById('username').value;
    const p = document.getElementById('password').value;
    const errEl = document.getElementById('login-error');
    errEl.textContent = '';

    try {
        const res = await fetch(`${API_URL}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: u, password: p })
        });
        const data = await res.json();
        if (data.success) {
            session = { token: data.token, user: data.user };
            localStorage.setItem('admin_session', JSON.stringify(session));
            showDashboard();
        } else {
            errEl.textContent = data.error || 'Login failed';
        }
    } catch (err) {
        errEl.textContent = 'Server error. Try again later.';
    }
}

function handleLogout() {
    if (session) {
        fetchWithAuth(`${API_URL}/logout`, { method: 'POST' }).catch(() => {});
    }
    localStorage.removeItem('admin_session');
    session = null;
    showLogin();
}

function showLogin() {
    document.getElementById('login-screen').classList.remove('hidden');
    document.getElementById('dashboard-screen').classList.add('hidden');
}

function showDashboard() {
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('dashboard-screen').classList.remove('hidden');
    document.getElementById('current-user').textContent = session.user.username;

    renderSidebar();
}

function hasAccess(sectionId) {
    if (session.user.permissions?.fullAccess) return true;
    const perms = session.user.permissions?.[sectionId];
    return perms && (perms.view || perms.edit || perms.add);
}

function renderSidebar() {
    const nav = document.getElementById('admin-nav');
    nav.innerHTML = '';

    SECTIONS.forEach(sec => {
        if (sec.adminOnly && !session.user.permissions?.fullAccess) return;
        if (!sec.adminOnly && !hasAccess(sec.id)) return;

        const a = document.createElement('a');
        a.className = 'admin-nav-item';
        a.textContent = sec.label;
        a.onclick = () => loadSection(sec.id, sec.label);
        nav.appendChild(a);
    });

    // Load first available
    const first = nav.querySelector('.admin-nav-item');
    if (first) first.click();
}

async function loadSection(id, label) {
    currentSection = id;
    document.getElementById('current-section-title').textContent = label;

    // Update active class
    document.querySelectorAll('.admin-nav-item').forEach(el => el.classList.remove('active'));
    event.target.classList.add('active');

    const area = document.getElementById('admin-content-area');
    area.innerHTML = '<p>Loading...</p>';
    document.getElementById('header-actions').innerHTML = '';

    try {
        if (id === 'users') {
            await renderUsersManager(area);
        } else if (id === 'drafts') {
            await renderDraftsManager(area);
        } else if (id === 'trash') {
            await renderTrashManager(area);
        } else {
            await renderContentEditor(id, area);
        }
    } catch (e) {
        area.innerHTML = `<p class="error-text">Failed to load section: ${e.message}</p>`;
    }
}

// --- Dynamic Content Editor ---
async function renderContentEditor(sectionId, container) {
    const res = await fetchWithAuth(`${API_URL}/admin/content?section=${sectionId}`);
    const { data } = await res.json();
    currentData = data;

    container.innerHTML = '';
    const form = document.createElement('div');
    form.className = 'admin-section-form';

    // A very simplistic dynamic form generation based on the JSON structure
    // For a real non-tech user, we would hardcode specific templates for each page,
    // but a generic recursive builder is faster for this scope.
    form.appendChild(buildFormEditor(currentData, []));
    container.appendChild(form);

    // Header Actions based on permissions
    const actions = document.getElementById('header-actions');
    actions.innerHTML = '';

    const perms = session.user.permissions?.fullAccess ? { publish: true, submit: true } : session.user.permissions?.[sectionId] || {};

    if (perms.publish || session.user.permissions?.fullAccess) {
        const pubBtn = document.createElement('button');
        pubBtn.className = 'btn btn-primary';
        pubBtn.textContent = 'Publish Changes';
        pubBtn.onclick = () => saveContent(sectionId, 'publish');
        actions.appendChild(pubBtn);
    } else if (perms.submit || perms.edit) {
        const subBtn = document.createElement('button');
        subBtn.className = 'btn btn-secondary';
        subBtn.textContent = 'Submit for Review';
        subBtn.onclick = () => saveContent(sectionId, 'draft');
        actions.appendChild(subBtn);
    }
}

function buildFormEditor(data, path) {
    const wrapper = document.createElement('div');

    if (typeof data === 'string') {
        const group = document.createElement('div');
        group.className = 'form-group';

        // Check if it looks like an image URL
        const isImage = data.match(/\.(jpeg|jpg|gif|png)$/i) || data.includes('imgur.com') || data.includes('imgbb.com');

        if (isImage) {
            const label = document.createElement('label');
            label.textContent = path[path.length - 1];
            group.appendChild(label);

            const imgPreview = document.createElement('img');
            imgPreview.src = data;
            imgPreview.className = 'image-preview';
            group.appendChild(imgPreview);

            const fileInput = document.createElement('input');
            fileInput.type = 'file';
            fileInput.accept = 'image/*';
            fileInput.onchange = async (e) => {
                if (e.target.files[0]) {
                    const url = await uploadImage(e.target.files[0]);
                    if (url) {
                        imgPreview.src = url;
                        updateDataByPath(path, url);
                        showToast('Image uploaded');
                    }
                }
            };
            group.appendChild(fileInput);
        } else if (data.length > 100) {
            const label = document.createElement('label');
            label.textContent = path[path.length - 1];
            const input = document.createElement('textarea');
            input.value = data;
            input.onchange = (e) => updateDataByPath(path, e.target.value);
            group.appendChild(label);
            group.appendChild(input);
        } else {
            const label = document.createElement('label');
            label.textContent = path[path.length - 1];
            const input = document.createElement('input');
            input.type = 'text';
            input.value = data;
            input.onchange = (e) => updateDataByPath(path, e.target.value);
            group.appendChild(label);
            group.appendChild(input);
        }
        wrapper.appendChild(group);
    } else if (Array.isArray(data)) {
        const title = document.createElement('h3');
        title.textContent = path[path.length - 1] || 'Items';
        title.style.marginTop = '1.5rem';
        title.style.borderBottom = '1px solid #ccc';
        wrapper.appendChild(title);

        const listContainer = document.createElement('div');
        data.forEach((item, index) => {
            const itemBox = document.createElement('div');
            itemBox.className = 'repeatable-item';

            const removeBtn = document.createElement('button');
            removeBtn.className = 'remove-item-btn';
            removeBtn.textContent = 'Remove';
            removeBtn.onclick = () => {
                data.splice(index, 1);
                renderContentEditor(currentSection, document.getElementById('admin-content-area')); // re-render
            };
            itemBox.appendChild(removeBtn);

            itemBox.appendChild(buildFormEditor(item, [...path, index]));
            listContainer.appendChild(itemBox);
        });
        wrapper.appendChild(listContainer);

        const addBtn = document.createElement('button');
        addBtn.className = 'btn btn-secondary btn-sm';
        addBtn.textContent = `+ Add ${path[path.length - 1] || 'Item'}`;
        addBtn.style.marginTop = '0.5rem';
        addBtn.onclick = () => {
            // Very naive template cloning
            let newItem = {};
            if (data.length > 0) {
                newItem = JSON.parse(JSON.stringify(data[0]));
                // clear values
                const clearVals = (obj) => {
                    for (let k in obj) {
                        if (typeof obj[k] === 'string') obj[k] = '';
                        else if (typeof obj[k] === 'object') clearVals(obj[k]);
                    }
                };
                clearVals(newItem);
                if (newItem.id) newItem.id = `new-${Date.now()}`;
            } else {
                newItem = ""; // fallback
            }
            data.push(newItem);
            renderContentEditor(currentSection, document.getElementById('admin-content-area'));
        };
        wrapper.appendChild(addBtn);

    } else if (typeof data === 'object' && data !== null) {
        for (const key in data) {
            // Hide IDs from editor
            if (key !== 'id') {
                const subEditor = buildFormEditor(data[key], [...path, key]);
                wrapper.appendChild(subEditor);
            }
        }
    }

    return wrapper;
}

function updateDataByPath(path, value) {
    let target = currentData;
    for (let i = 0; i < path.length - 1; i++) {
        target = target[path[i]];
    }
    target[path[path.length - 1]] = value;
}

async function uploadImage(file) {
    const fd = new FormData();
    fd.append('image', file);
    try {
        const res = await fetchWithAuth(`${API_URL}/admin/upload`, {
            method: 'POST',
            body: fd
        });
        const data = await res.json();
        if (data.success) return data.url;
        showToast('Upload failed: ' + data.error, 'error');
    } catch (e) {
        showToast('Upload failed', 'error');
    }
    return null;
}

async function saveContent(sectionId, status) {
    try {
        const res = await fetchWithAuth(`${API_URL}/admin/content`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ section: sectionId, data: currentData, status })
        });
        const out = await res.json();
        if (out.success) {
            showToast(out.message);
        } else {
            showToast('Save failed: ' + out.error, 'error');
        }
    } catch (e) {
        showToast('Save error', 'error');
    }
}

// --- Users Manager ---
async function renderUsersManager(container) {
    const res = await fetchWithAuth(`${API_URL}/admin/users`);
    const { data } = await res.json();

    container.innerHTML = `
        <div style="display:flex; justify-content:space-between; margin-bottom:1rem;">
            <h3>User Accounts</h3>
            <button class="btn btn-primary" id="add-user-btn">Add New User</button>
        </div>
        <div id="users-list"></div>
    `;

    const list = document.getElementById('users-list');
    data.users.forEach(u => {
        const div = document.createElement('div');
        div.className = 'admin-section-form';
        div.innerHTML = `
            <h4>${u.username} (${u.role})</h4>
            <p>${u.permissions?.fullAccess ? 'Full Access (Admin)' : 'Restricted Access'}</p>
        `;
        list.appendChild(div);
    });

    document.getElementById('add-user-btn').onclick = () => showUserForm(container);
}

function showUserForm(container) {
    container.innerHTML = `
        <div class="admin-section-form">
            <h3>Create/Edit User</h3>
            <div class="form-group">
                <label>Username</label>
                <input type="text" id="nu-username">
            </div>
            <div class="form-group">
                <label>Password (leave blank to keep current if editing)</label>
                <input type="text" id="nu-password">
            </div>
            <div class="form-group">
                <label>Role / Title</label>
                <input type="text" id="nu-role">
            </div>
            <div class="form-group">
                <label>
                    <input type="checkbox" id="nu-full-access"> Full Administrator Access
                </label>
            </div>

            <div id="granular-perms" class="permissions-grid">
                <!-- Built dynamically -->
            </div>

            <button class="btn btn-primary" onclick="saveUser()">Save User</button>
        </div>
    `;

    const perms = document.getElementById('granular-perms');
    SECTIONS.filter(s => !s.adminOnly).forEach(s => {
        perms.innerHTML += `
            <div class="perm-box">
                <h4>${s.label}</h4>
                <label><input type="checkbox" id="perm-${s.id}-view"> View</label><br>
                <label><input type="checkbox" id="perm-${s.id}-edit"> Add/Edit</label><br>
                <label><input type="checkbox" id="perm-${s.id}-publish"> Publish</label><br>
            </div>
        `;
    });
}

window.saveUser = async function() {
    const payload = {
        username: document.getElementById('nu-username').value,
        password: document.getElementById('nu-password').value,
        role: document.getElementById('nu-role').value,
        permissions: {
            fullAccess: document.getElementById('nu-full-access').checked
        }
    };

    if (!payload.permissions.fullAccess) {
        SECTIONS.filter(s => !s.adminOnly).forEach(s => {
            payload.permissions[s.id] = {
                view: document.getElementById(`perm-${s.id}-view`).checked,
                edit: document.getElementById(`perm-${s.id}-edit`).checked,
                add: document.getElementById(`perm-${s.id}-edit`).checked, // simplifying add/edit together
                publish: document.getElementById(`perm-${s.id}-publish`).checked
            };
        });
    }

    try {
        const res = await fetchWithAuth(`${API_URL}/admin/users`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(payload)
        });
        const out = await res.json();
        if (out.success) {
            showToast('User saved');
            loadSection('users', 'Manage Users');
        } else {
            showToast('Failed to save user', 'error');
        }
    } catch(e) {
        showToast('Error saving user', 'error');
    }
}

// --- Drafts Manager ---
async function renderDraftsManager(container) {
    const res = await fetchWithAuth(`${API_URL}/admin/drafts`);
    const { data } = await res.json();

    container.innerHTML = `<h3>Pending Reviews</h3><div id="drafts-list"></div>`;
    const list = document.getElementById('drafts-list');

    if (!data.items || data.items.length === 0) {
        list.innerHTML = '<p>No pending drafts.</p>';
        return;
    }

    data.items.forEach(d => {
        const div = document.createElement('div');
        div.className = 'admin-section-form';
        div.innerHTML = `
            <h4>Section: ${d.section}</h4>
            <p>Submitted by: ${d.author} on ${new Date(d.timestamp).toLocaleString()}</p>
            <div style="margin-top:1rem;">
                <button class="btn btn-primary" onclick="actionDraft('${d.id}', 'approve')">Approve & Publish</button>
                <button class="btn btn-secondary" onclick="actionDraft('${d.id}', 'reject')" style="background:red; color:white; border:none;">Reject</button>
            </div>
        `;
        list.appendChild(div);
    });
}

window.actionDraft = async function(id, action) {
    try {
        const res = await fetchWithAuth(`${API_URL}/admin/drafts/action`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ draftId: id, action })
        });
        const out = await res.json();
        if (out.success) {
            showToast(out.message);
            loadSection('drafts', 'Review Drafts');
        }
    } catch (e) {
        showToast('Action failed', 'error');
    }
}

// --- Trash Manager ---
async function renderTrashManager(container) {
    const res = await fetchWithAuth(`${API_URL}/admin/trash`);
    const { data } = await res.json();
    container.innerHTML = `<h3>Trash / Restore</h3><p>Deleted items will appear here (Not fully implemented in UI editor yet).</p>`;
}
