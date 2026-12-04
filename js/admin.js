const API_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:8787/api'
    : 'https://sweet-cloud-2579.yolomthi.workers.dev/api';

let session = null;
let currentSection = null;
let currentData = null;

const SECTIONS = [
    { id: 'home', label: 'Home Page' },
    { id: 'about', label: 'About Us' },
    { id: 'solutions', label: 'Services Catalogue' },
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
    { id: 'trash', label: 'Trash / Restore', adminOnly: true },
    { id: 'settings', label: 'System Settings', adminOnly: true }
];

document.addEventListener('DOMContentLoaded', () => {
    checkSession();
    document.getElementById('login-form').addEventListener('submit', handleLogin);
    document.getElementById('logout-btn').addEventListener('click', handleLogout);

    const mobileSidebarToggle = document.querySelector('.mobile-sidebar-toggle');
    const closeSidebarBtn = document.querySelector('.close-sidebar-btn');
    const sidebar = document.getElementById('admin-sidebar');

    if (mobileSidebarToggle && sidebar) {
        mobileSidebarToggle.addEventListener('click', () => {
            sidebar.classList.add('open');
        });
    }

    if (closeSidebarBtn && sidebar) {
        closeSidebarBtn.addEventListener('click', () => {
            sidebar.classList.remove('open');
        });
    }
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
            localStorage.setItem('admin_session', JSON.stringify(data.user));
            localStorage.setItem('admin_token', data.token);
            session = data.user;
            showDashboard();
        } else {
            errEl.textContent = data.error || 'Login failed';
        }
    } catch (error) {
        errEl.textContent = 'Network error';
    }
}

function handleLogout() {
    const token = localStorage.getItem('admin_token');
    if (token) {
        fetch(`${API_URL}/logout`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` }
        }).catch(e => console.error(e));
    }
    localStorage.removeItem('admin_session');
    localStorage.removeItem('admin_token');
    session = null;
    showLogin();
}

function showLogin() {
    document.getElementById('dashboard-screen').classList.add('hidden');
    document.getElementById('login-screen').classList.remove('hidden');
}

function showDashboard() {
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('dashboard-screen').classList.remove('hidden');

    document.getElementById('user-info').textContent = `Logged in as ${session.username} (${session.role})`;

    renderSidebar();

    // Check for automatic migration if fullAccess
    if (session.permissions && session.permissions.fullAccess) {
        checkAndRunMigration();
    }

    // Load first non-admin section by default
    const defaultSec = SECTIONS.find(s => !s.adminOnly);
    if (defaultSec) loadSection(defaultSec.id, defaultSec.label);
}

function renderSidebar() {
    const nav = document.getElementById('sidebar-nav');
    nav.innerHTML = '';

    SECTIONS.forEach(sec => {
        if (sec.adminOnly && (!session.permissions || !session.permissions.fullAccess)) {
            return; // Skip admin-only sections for non-admins
        }

        const a = document.createElement('a');
        a.className = 'nav-item';
        a.textContent = sec.label;
        a.dataset.id = sec.id;
        a.onclick = (e) => {
            document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
            a.classList.add('active');
            loadSection(sec.id, sec.label);
            const sidebar = document.getElementById('admin-sidebar');
            if (sidebar) {
                sidebar.classList.remove('open');
            }
        };
        nav.appendChild(a);
    });
}

async function fetchWithAuth(url, options = {}) {
    const token = localStorage.getItem('admin_token');
    const headers = {
        ...options.headers,
        'Authorization': `Bearer ${token}`
    };
    return fetch(url, { ...options, headers });
}

async function loadSection(id, label) {
    currentSection = id;
    document.getElementById('content-title').textContent = label;
    const container = document.getElementById('admin-content-area');
    container.innerHTML = '<p>Loading...</p>';

    try {
        if (id === 'users') {
            await renderUserManager(container);
        } else if (id === 'drafts') {
            await renderDraftsManager(container);
        } else if (id === 'trash') {
            await renderTrashManager(container);
        } else if (id === 'settings') {
            // Settings needs data to render the theme editor
            const res = await fetchWithAuth(`${API_URL}/admin/content?section=${id}`);
            const data = await res.json();
            if (data.success) {
                currentData = data.data;
                if (!currentData || typeof currentData !== 'object' || Object.keys(currentData).length === 0) {
                    try {
                        const fallbackRes = await fetch('../data.json');
                        if (fallbackRes.ok) {
                            const fallbackData = await fallbackRes.json();
                            if (fallbackData[`site:${id}`]) {
                                currentData = fallbackData[`site:${id}`];
                            }
                        }
                    } catch (e) {
                        console.error('Failed to load fallback data', e);
                    }
                }
            }
            renderSettingsManager(container);
        } else {
            // Standard Content
            const [res, servicesDefaults] = await Promise.all([
                fetchWithAuth(`${API_URL}/admin/content?section=${id}`),
                id === 'solutions' ? loadServicesDefaults() : null
            ]);
            const data = await res.json();
            if (currentSection !== id) return;

            if (data.success) {
                if (id === 'solutions') {
                    if (!servicesDefaults?.catalogue && !data.data?.catalogue) {
                        container.textContent = 'Could not load the services catalogue. Reload the page and try again.';
                        return;
                    }
                    currentData = mergeServicesContent(data.data, servicesDefaults);
                    renderContentEditor(id, container);
                    return;
                }
                currentData = data.data;
                if (!currentData || typeof currentData !== 'object' || Object.keys(currentData).length === 0) {
                    // Try to fetch fallback data from local data.json if KV is empty for this section
                    try {
                        const fallbackRes = await fetch('../data.json');
                        if (fallbackRes.ok) {
                            const fallbackData = await fallbackRes.json();
                            if (fallbackData[`site:${id}`]) {
                                currentData = fallbackData[`site:${id}`];
                            }
                        }
                    } catch(e) {
                        console.log("Could not load fallback data", e);
                    }
                }

                if (!currentData) currentData = {};

                renderContentEditor(id, container);
            } else {
                container.innerHTML = `<p class="error-message">Error loading section: ${data.error}</p>`;
            }
        }
    } catch (e) {
        if (currentSection !== id) return;
        container.innerHTML = `<p class="error-message">Failed to load content.</p>`;
        console.error(e);

        // As a last resort fallback, still try to render empty editor
        if (id !== 'users' && id !== 'drafts' && id !== 'trash' && id !== 'solutions') {
            try {
                currentData = {};
                renderContentEditor(id, container);
            } catch(renderErr) {
                console.error("Failed to render fallback editor", renderErr);
            }
        }
    }
}

const friendlyLabels = {
    "title": "Title / Heading",
    "description": "Description",
    "whatsappNumber": "WhatsApp Number for Inquiries",
    "buttonText": "Button Text",
    "name": "Full Name",
    "role": "Job Role / Position",
    "content": "Content / Paragraph",
    "url": "Image URL (Upload to update)",
    "image": "Image URL (Upload to update)",
    "subtitle": "Subtitle",
    "email": "Email Address",
    "phone": "Phone Number",
    "address": "Physical Address",
    "primaryColor": "Headings and buttons colour",
    "secondaryColor": "Bullets point color",
    "accentColor": "Lines and footer Colour",
    "textColor": "Navigation buttons colour",
    "textLightColor": "Paragraphs color",
    "bgColor": "Background color"
};

function getFriendlyLabel(key) {
    if (typeof key !== 'string') return key;
    return friendlyLabels[key] || key.charAt(0).toUpperCase() + key.slice(1).replace(/([A-Z])/g, ' $1');
}

const servicesLabels = {
    catalogue: 'Catalogue pages and categories',
    hero: 'Catalogue introduction',
    websites: 'Websites & hosting',
    businessTools: 'Business tools',
    nonprofits: 'Nonprofit packages',
    businessServices: 'Brand & business services navigation and pricing note',
    callToAction: 'Consultation call to action',
    header: 'Brand & business services heading',
    services: 'Brand & business service cards',
    price: 'Display price (e.g. R 500 or Contact for pricing)',
    priceNote: 'Price note (e.g. once-off)',
    priceLink: 'Price link (optional)',
    turnaround: 'Turnaround time',
    hosting: 'Hosting cost or note',
    menuLabel: 'Jump button label'
};

// Recursive function to build UI forms from JSON
function buildFormEditor(data, path = []) {
    if (data === undefined || data === null) {
        return document.createElement('div');
    }

    const wrapper = document.createElement('div');
    const editingServices = currentSection === 'solutions';
    const keyAtPath = path[path.length - 1];

    if (typeof data === 'string' || typeof data === 'number') {
        const group = document.createElement('div');
        group.className = 'form-group';

        const pathKey = path.length > 0 ? String(path[path.length - 1]) : 'Value';
        const pathKeyLower = pathKey.toLowerCase();

        const isImage = !editingServices && typeof data === 'string' && (data.match(/\.(jpeg|jpg|gif|png)$/i) || data.includes('imgur.com') || data.includes('imgbb.com') || (pathKeyLower.includes('image') && !pathKeyLower.includes('alt')));
        const isColor = !editingServices && typeof data === 'string' && (pathKeyLower.includes('color') || data.startsWith('#'));
        const isFontFamily = !editingServices && pathKeyLower.includes('font') && !pathKeyLower.includes('size');
        const isFontSize = !editingServices && pathKeyLower.includes('size');

        const labelText = editingServices && path[path.length - 2] === 'items'
            ? `Feature ${keyAtPath + 1}`
            : (editingServices && servicesLabels[pathKey]) || getFriendlyLabel(pathKey);

        if (isImage) {
            const label = document.createElement('label');
            label.textContent = labelText;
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
            label.textContent = labelText;
            const input = document.createElement('textarea');
            input.value = data;
            input.onchange = (e) => updateDataByPath(path, e.target.value);
            group.appendChild(label);
            group.appendChild(input);
        } else if (isColor) {
            const label = document.createElement('label');
            label.textContent = labelText;

            const colorContainer = document.createElement('div');
            colorContainer.style.display = 'flex';
            colorContainer.style.alignItems = 'center';
            colorContainer.style.gap = '10px';

            const input = document.createElement('input');
            input.type = 'color';
            input.value = typeof data === 'string' && data.startsWith('#') && data.length <= 9 ? data : '#000000';
            input.style.width = '50px';
            input.style.height = '40px';
            input.style.padding = '0';
            input.style.border = 'none';
            input.style.cursor = 'pointer';

            const textInput = document.createElement('input');
            textInput.type = 'text';
            textInput.value = data;
            textInput.style.flex = '1';

            input.onchange = (e) => {
                textInput.value = e.target.value;
                updateDataByPath(path, e.target.value);
            };
            textInput.onchange = (e) => {
                if (e.target.value.startsWith('#')) {
                    input.value = e.target.value.substring(0, 7);
                }
                updateDataByPath(path, e.target.value);
            };

            colorContainer.appendChild(input);
            colorContainer.appendChild(textInput);

            group.appendChild(label);
            group.appendChild(colorContainer);
        } else if (isFontFamily) {
            const label = document.createElement('label');
            label.textContent = labelText;

            const select = document.createElement('select');
            const fonts = [
                "'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
                "'Georgia', serif",
                "'Roboto', sans-serif",
                "'Open Sans', sans-serif",
                "'Montserrat', sans-serif",
                "'Lato', sans-serif",
                "'Oswald', sans-serif",
                "'Playfair Display', serif",
                "'Poppins', sans-serif",
                "'Merriweather', serif"
            ];

            // Extract current font name for display comparison
            const currentFontStr = String(data);

            let foundMatch = false;
            fonts.forEach(font => {
                const option = document.createElement('option');
                option.value = font;

                // Display friendly name
                let displayName = font.split(',')[0].replace(/'/g, '');
                option.textContent = displayName;

                if (font === currentFontStr) {
                    option.selected = true;
                    foundMatch = true;
                }
                select.appendChild(option);
            });

            // If the current font isn't in the standard list, add it
            if (!foundMatch && currentFontStr) {
                 const customOption = document.createElement('option');
                 customOption.value = currentFontStr;
                 customOption.textContent = currentFontStr.split(',')[0].replace(/'/g, '') + " (Custom)";
                 customOption.selected = true;
                 select.appendChild(customOption);
            }

            select.onchange = (e) => updateDataByPath(path, e.target.value);

            group.appendChild(label);
            group.appendChild(select);
        } else if (isFontSize) {
            const label = document.createElement('label');
            label.textContent = labelText + ' (px)';

            const input = document.createElement('input');
            input.type = 'number';
            input.value = parseInt(data) || 16;
            input.min = 8;
            input.max = 120;
            input.onchange = (e) => updateDataByPath(path, Number(e.target.value));

            group.appendChild(label);
            group.appendChild(input);
        } else {
            const label = document.createElement('label');
            label.textContent = labelText;
            const input = document.createElement('input');
            input.type = 'text';
            input.value = data;
            input.onchange = (e) => updateDataByPath(path, e.target.value);
            group.appendChild(label);
            group.appendChild(input);
        }
        if (editingServices) {
            const label = group.querySelector('label');
            const field = group.querySelector('input, textarea');
            field.id = `service-field-${path.join('-')}`;
            label.htmlFor = field.id;
            field.oninput = field.onchange;
        }
        wrapper.appendChild(group);

    } else if (Array.isArray(data)) {
        const isServiceList = editingServices && keyAtPath === 'services';
        const isFeatureList = editingServices && keyAtPath === 'items';
        const isProcessList = editingServices && keyAtPath === 'steps';
        if (isServiceList || isFeatureList || isProcessList) {
            wrapper.className = 'service-editor-list';
            const heading = document.createElement('h4');
            heading.textContent = isFeatureList ? 'Included features' : isProcessList ? 'Process steps' : path.length === 1 ? servicesLabels.services : 'Service cards';
            wrapper.appendChild(heading);
        }
        // Repeatable List
        data.forEach((item, index) => {
            const itemPath = [...path, index];
            const itemBox = document.createElement(isServiceList ? 'details' : 'div');
            itemBox.className = 'repeatable-item';

            const removeBtn = document.createElement('button');
            removeBtn.className = 'remove-item-btn';
            removeBtn.textContent = isServiceList ? 'Remove service' : 'Remove';
            removeBtn.onclick = async () => {
                const deletedItem = data[index];

                try {
                    await fetchWithAuth(`${API_URL}/admin/trash/add`, {
                        method: 'POST',
                        headers: {'Content-Type': 'application/json'},
                        body: JSON.stringify({
                            section: currentSection,
                            itemData: deletedItem,
                            path: itemPath
                        })
                    });
                } catch (e) {
                    console.error("Trash add failed", e);
                }

                data.splice(index, 1);
                renderContentEditor(currentSection, document.getElementById('admin-content-area')); // re-render
            };
            const fields = buildFormEditor(item, itemPath);
            if (isServiceList) {
                itemBox.classList.add('service-editor-card');
                itemBox.id = `service-editor-${itemPath.join('-')}`;
                const summary = document.createElement('summary');
                summary.textContent = item.title || 'Untitled service';
                fields.classList.add('service-editor-fields');
                fields.querySelector(`#service-field-${itemPath.join('-')}-title`).addEventListener('input', event => {
                    summary.textContent = event.target.value || 'Untitled service';
                });
                itemBox.append(summary, fields, removeBtn);
            } else {
                itemBox.append(removeBtn, fields);
            }
            wrapper.appendChild(itemBox);
        });

        const addBtn = document.createElement('button');
        addBtn.className = 'btn btn-secondary';
        addBtn.textContent = isServiceList ? '+ Add service' : isFeatureList ? '+ Add feature' : isProcessList ? '+ Add step' : '+ Add Item';
        addBtn.style.marginTop = '0.5rem';
        addBtn.onclick = () => {
            let newItem = {};
            if (isServiceList) {
                newItem = newService();
            } else if (isFeatureList) {
                newItem = '';
            } else if (isProcessList) {
                newItem = { number: '', title: '', description: '' };
            } else if (data.length > 0) {
                newItem = JSON.parse(JSON.stringify(data[0]));
                const clearVals = (obj) => {
                    for (let k in obj) {
                        if (typeof obj[k] === 'string') obj[k] = '';
                        else if (typeof obj[k] === 'object') clearVals(obj[k]);
                    }
                };
                clearVals(newItem);
                if (newItem.id) newItem.id = `new-${Date.now()}`;
            } else {
                newItem = "";
            }
            data.push(newItem);
            const container = document.getElementById('admin-content-area');
            renderContentEditor(currentSection, container);
            if (isServiceList) {
                const card = document.getElementById(`service-editor-${[...path, data.length - 1].join('-')}`);
                card.open = true;
                card.querySelector('input')?.focus();
            }
        };
        wrapper.appendChild(addBtn);

    } else if (typeof data === 'object' && data !== null) {
        // If this is an object (like 'theme' or 'header' in settings), optionally add a heading
        const isRootObject = path.length === 0;

        for (const key in data) {
            if (key !== 'id') {
                // To prevent deeply nested divs from breaking the grid layout,
                // we can just unwrap them if they are simple objects being built
                const subEditor = buildFormEditor(data[key], [...path, key]);

                // If subEditor only contains form-groups (like when parsing the theme object),
                // it might be wrapped in another div.
                if (typeof data[key] !== 'object' || Array.isArray(data[key])) {
                     wrapper.appendChild(subEditor);
                } else {
                     // It's a nested object (e.g. 'header' or 'theme' inside settings).
                     // Add a small section title.
                     const sectionTitle = document.createElement('h4');
                     sectionTitle.textContent = (editingServices && servicesLabels[key]) || getFriendlyLabel(key);
                     sectionTitle.style.gridColumn = '1 / -1'; // Span full width if in a grid
                     sectionTitle.style.marginTop = '1rem';
                     sectionTitle.style.marginBottom = '0.5rem';
                     sectionTitle.style.borderBottom = '1px solid #ddd';
                     sectionTitle.style.paddingBottom = '0.25rem';
                     sectionTitle.style.width = '100%';

                     wrapper.appendChild(sectionTitle);

                     // SubEditor is a wrapper containing the fields of that object
                     // We can style it as a sub-grid to maintain layout
                     subEditor.style.display = 'grid';
                     subEditor.style.gridTemplateColumns = 'repeat(auto-fill, minmax(250px, 1fr))';
                     subEditor.style.gap = '1rem';
                     subEditor.style.gridColumn = '1 / -1'; // Ensure it spans the parent grid

                     wrapper.appendChild(subEditor);
                }
            }
        }
    }

    return wrapper;
}

function updateDataByPath(path, value) {
    let target = currentData;
    for (let i = 0; i < path.length - 1; i++) {
        if (!target[path[i]]) {
             target[path[i]] = typeof path[i+1] === 'number' ? [] : {};
        }
        target = target[path[i]];
    }
    target[path[path.length - 1]] = value;
}

function renderContentEditor(id, container) {
    const openServices = id === 'solutions'
        ? [...container.querySelectorAll('.service-editor-card[open]')].map(card => card.id)
        : [];
    container.innerHTML = '';

    const formContainer = document.createElement('div');
    formContainer.className = 'admin-section-form';

    const editor = buildFormEditor(currentData);
    formContainer.appendChild(editor);

    const actionBar = document.createElement('div');
    actionBar.className = 'action-bar';

    const saveBtn = document.createElement('button');
    saveBtn.className = 'btn btn-primary';
    saveBtn.textContent = 'Save / Publish';
    saveBtn.onclick = () => saveContent(id, currentData, 'publish');

    const draftBtn = document.createElement('button');
    draftBtn.className = 'btn btn-secondary';
    draftBtn.textContent = 'Save as Draft';
    draftBtn.onclick = () => saveContent(id, currentData, 'draft');

    actionBar.appendChild(saveBtn);
    actionBar.appendChild(draftBtn);

    container.appendChild(formContainer);
    container.appendChild(actionBar);
    for (const cardId of openServices) {
        const card = document.getElementById(cardId);
        if (card) card.open = true;
    }
}

async function uploadImage(file) {
    const formData = new FormData();
    formData.append('image', file);

    try {
        const res = await fetchWithAuth(`${API_URL}/admin/upload`, {
            method: 'POST',
            body: formData // do not set Content-Type header for FormData!
        });
        const data = await res.json();
        if (data.success) {
            return data.url;
        } else {
            showToast('Image upload failed: ' + data.error, 'error');
            return null;
        }
    } catch (e) {
        showToast('Network error during upload', 'error');
        return null;
    }
}

async function saveContent(section, data, status) {
    try {
        const res = await fetchWithAuth(`${API_URL}/admin/content`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ section, data, status })
        });
        const out = await res.json();
        if (out.success) {
            showToast(out.message || 'Saved successfully');
        } else {
            showToast('Error saving: ' + out.error, 'error');
        }
    } catch (e) {
        showToast('Network error during save', 'error');
    }
}

// --- Trash Manager ---
async function renderTrashManager(container) {
    container.innerHTML = `<h3>Trash / Restore</h3><div id="trash-list">Loading trash...</div>`;
    try {
        const res = await fetchWithAuth(`${API_URL}/admin/trash`);
        const result = await res.json();

        const listDiv = document.getElementById('trash-list');
        listDiv.innerHTML = '';

        if (result.success && result.data && result.data.items && result.data.items.length > 0) {
            result.data.items.forEach(item => {
                const itemDiv = document.createElement('div');
                itemDiv.className = 'admin-section-form';

                const title = item.itemData.title || item.itemData.name || 'Unnamed Item';

                itemDiv.innerHTML = `
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                        <div>
                            <h4 style="margin:0; margin-bottom:0.5rem;">Section: ${item.section}</h4>
                            <p style="margin:0; color:#666; font-size:0.9em;">Item: ${title}</p>
                            <p style="margin:0; color:#666; font-size:0.9em;">Deleted by: ${item.deletedBy} on ${new Date(item.timestamp).toLocaleString()}</p>
                        </div>
                        <div>
                            <button class="btn btn-primary btn-sm restore-btn" data-id="${item.id}">Restore</button>
                            <button class="btn btn-secondary btn-sm delete-btn" data-id="${item.id}" style="background:red; color:white; border:none;">Delete Permanently</button>
                        </div>
                    </div>
                `;

                listDiv.appendChild(itemDiv);
            });

            document.querySelectorAll('.restore-btn').forEach(btn => {
                btn.addEventListener('click', async (e) => {
                    const id = e.target.getAttribute('data-id');
                    try {
                        const r = await fetchWithAuth(`${API_URL}/admin/trash/restore`, {
                            method: 'POST',
                            headers: {'Content-Type': 'application/json'},
                            body: JSON.stringify({ trashId: id })
                        });
                        const out = await r.json();
                        if (out.success) {
                            showToast('Item restored');
                            loadSection('trash', 'Trash / Restore');
                        } else {
                            showToast('Failed to restore: ' + out.error, 'error');
                        }
                    } catch (e) {
                        showToast('Error restoring item', 'error');
                    }
                });
            });

            document.querySelectorAll('.delete-btn').forEach(btn => {
                btn.addEventListener('click', async (e) => {
                    if (confirm("Are you sure you want to permanently delete this item?")) {
                        const id = e.target.getAttribute('data-id');
                        try {
                            const r = await fetchWithAuth(`${API_URL}/admin/trash/delete`, {
                                method: 'POST',
                                headers: {'Content-Type': 'application/json'},
                                body: JSON.stringify({ trashId: id })
                            });
                            const out = await r.json();
                            if (out.success) {
                                showToast('Item deleted');
                                loadSection('trash', 'Trash / Restore');
                            } else {
                                showToast('Failed to delete: ' + out.error, 'error');
                            }
                        } catch (e) {
                            showToast('Error deleting item', 'error');
                        }
                    }
                });
            });
        } else {
            listDiv.innerHTML = '<p>Trash is empty.</p>';
        }
    } catch (e) {
        document.getElementById('trash-list').innerHTML = `<p>Error loading trash: ${e.message}</p>`;
    }
}

// --- Users Manager ---
async function renderUserManager(container) {
    container.innerHTML = `<h3>Manage Users</h3><div id="users-list">Loading users...</div><button class="btn btn-secondary" onclick="showUserForm(document.getElementById('admin-content-area'))" style="margin-top:1rem;">+ Add New User</button>`;
    try {
        const res = await fetchWithAuth(`${API_URL}/admin/users`);
        const result = await res.json();

        const listDiv = document.getElementById('users-list');
        listDiv.innerHTML = '';

        if (result.success && result.data && result.data.users) {
            result.data.users.forEach(u => {
                const uDiv = document.createElement('div');
                uDiv.className = 'admin-section-form';
                uDiv.innerHTML = `
                    <h4>${u.username} (${u.role})</h4>
                    <button class="btn btn-primary btn-sm" onclick='editUser(${JSON.stringify(u)})'>Edit</button>
                `;
                listDiv.appendChild(uDiv);
            });
        }
    } catch(e) {
        document.getElementById('users-list').innerHTML = `<p>Error loading users.</p>`;
    }
}

window.editUser = function(u) {
    showUserForm(document.getElementById('admin-content-area'), u);
}

window.showUserForm = function(container, user = null) {
    container.innerHTML = `
        <div class="admin-section-form">
            <h3>${user ? 'Edit' : 'Create'} User</h3>
            <div class="form-group">
                <label>Username</label>
                <input type="text" id="nu-username" value="${user ? user.username : ''}">
            </div>
            <div class="form-group">
                <label>Password (leave blank to keep current if editing)</label>
                <input type="password" id="nu-password">
            </div>
            <div class="form-group">
                <label>Role / Title</label>
                <input type="text" id="nu-role" value="${user ? user.role : ''}">
            </div>
            <div class="form-group">
                <label>
                    <input type="checkbox" id="nu-full-access" ${user && user.permissions && user.permissions.fullAccess ? 'checked' : ''}> Full Administrator Access
                </label>
            </div>

            <div id="granular-perms" class="permissions-grid" style="margin-bottom: 1rem;">
                <h4>Section Permissions (if not Full Admin)</h4>
                ${SECTIONS.filter(s => !s.adminOnly).map(s => `
                    <div class="perm-box" style="margin-bottom: 0.5rem; padding: 0.5rem; border: 1px solid #eee;">
                        <strong>${s.label}</strong><br>
                        <label><input type="checkbox" class="perm-cb" data-section="${s.id}" data-action="view" ${user && user.permissions && user.permissions[s.id] && user.permissions[s.id].view ? 'checked' : ''}> View</label>
                        <label><input type="checkbox" class="perm-cb" data-section="${s.id}" data-action="edit" ${user && user.permissions && user.permissions[s.id] && user.permissions[s.id].edit ? 'checked' : ''}> Edit</label>
                        <label><input type="checkbox" class="perm-cb" data-section="${s.id}" data-action="publish" ${user && user.permissions && user.permissions[s.id] && user.permissions[s.id].publish ? 'checked' : ''}> Publish</label>
                    </div>
                `).join('')}
            </div>

            <button class="btn btn-primary" onclick="saveUser('${user ? user.id : ''}')">Save User</button>
            <button class="btn btn-secondary" onclick="loadSection('users', 'Manage Users')">Cancel</button>
        </div>
    `;
}

window.saveUser = async function(id) {
    const payload = {
        id: id || undefined,
        username: document.getElementById('nu-username').value,
        role: document.getElementById('nu-role').value,
        permissions: {
            fullAccess: document.getElementById('nu-full-access').checked
        }
    };

    // Add granular
    document.querySelectorAll('.perm-cb').forEach(cb => {
        const sec = cb.dataset.section;
        const act = cb.dataset.action;
        if (!payload.permissions[sec]) payload.permissions[sec] = {};
        payload.permissions[sec][act] = cb.checked;
    });


    const pw = document.getElementById('nu-password').value;
    if (pw) payload.password = pw;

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

// --- Settings & Migration ---
async function checkAndRunMigration() {
    try {
        // Check if home section exists to determine if we need to migrate
        const res = await fetchWithAuth(`${API_URL}/admin/content?section=home`);
        const data = await res.json();

        // If data is empty or missing, run migration
        if (data.success && (!data.data || Object.keys(data.data).length === 0)) {
            console.log("KV store seems empty. Running automatic migration...");
            showToast('Initializing site data...', 'info');
            await runMigration();
        }
    } catch (e) {
        console.error("Error checking migration status", e);
    }
}

async function runMigration() {
    try {
        // Fetch data.json from the root
        const dataRes = await fetch('../data.json');
        if (!dataRes.ok) throw new Error('Could not fetch data.json');

        const jsonData = await dataRes.json();

        // Post to migration endpoint
        const migrateRes = await fetchWithAuth(`${API_URL}/admin/migrate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(jsonData)
        });

        const migrateResult = await migrateRes.json();

        if (migrateResult.success) {
            showToast('Migration completed successfully', 'success');
            // Reload the current section if needed
            if (currentSection && currentSection !== 'settings' && currentSection !== 'users' && currentSection !== 'drafts' && currentSection !== 'trash') {
                const sec = SECTIONS.find(s => s.id === currentSection);
                if (sec) loadSection(sec.id, sec.label);
            }
        } else {
            showToast('Migration failed: ' + migrateResult.error, 'error');
        }
    } catch (e) {
        showToast('Migration error: ' + e.message, 'error');
        console.error("Migration error", e);
    }
}

function renderSettingsManager(container) {
    container.innerHTML = `
        <div class="admin-section-form" id="theme-settings-container">
            <h3>System Settings</h3>
            <p>Manage website theme and advanced system settings.</p>

            <div id="theme-editor-wrapper" style="margin-bottom: 2rem;">
               <!-- Theme editor will be rendered here -->
            </div>

            <hr style="margin: 1rem 0; border: 0; border-top: 1px solid #ddd;">
            <h4>Data Migration</h4>
            <p style="margin-bottom: 1rem; color: #555;">Seed the initial website data from data.json into the Cloudflare KV store. This will overwrite existing content for matched keys, but will preserve user credentials.</p>
            <button id="migrate-btn" class="btn btn-primary">Migrate / Seed Initial Data</button>
        </div>
    `;

    if (currentData) {
        const themeWrapper = document.getElementById('theme-editor-wrapper');

        const themeForm = buildFormEditor(currentData, []);

        themeForm.classList.add('theme-settings-grid');

        themeWrapper.appendChild(themeForm);

        const saveBtn = document.createElement('button');
        saveBtn.className = 'btn btn-primary';
        saveBtn.textContent = 'Save Theme Settings';
        saveBtn.style.marginTop = '1rem';
        saveBtn.onclick = () => saveContent('settings', currentData, 'publish');
        themeWrapper.appendChild(saveBtn);
    }

    document.getElementById('migrate-btn').addEventListener('click', async (e) => {
        e.target.disabled = true;
        e.target.textContent = 'Migrating...';
        await runMigration();
        e.target.disabled = false;
        e.target.textContent = 'Migrate / Seed Initial Data';
    });
}
