const API_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:8787/api'
    : 'https://sweet-cloud-2579.yolomthi.workers.dev/api';

let session = null;
let currentSection = null;
let currentData = null;
let sectionRequest = 0;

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

const NAV_GROUPS = [
    { label: 'Pages & services', ids: ['home', 'about', 'solutions', 'impact', 'portfolio', 'products', 'contact'] },
    { label: 'People & updates', ids: ['news', 'team', 'clients', 'gallery', 'testimonials'] },
    { label: 'Administration', ids: ['drafts', 'trash', 'users', 'settings'] }
];

const SECTION_DESCRIPTIONS = {
    home: 'Edit the homepage introduction and featured sections.',
    solutions: 'Update catalogue categories, service cards, pricing and process steps.',
    drafts: 'Review submitted changes before they go live.',
    trash: 'Restore removed items or permanently delete them.',
    users: 'Manage accounts and decide who can view, edit or publish content.',
    settings: 'Manage the site theme and import initial website data.'
};

document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('login-form').addEventListener('submit', handleLogin);
    document.getElementById('logout-btn').addEventListener('click', handleLogout);

    const menuToggle = document.querySelector('.mobile-sidebar-toggle');
    menuToggle.addEventListener('click', () => setSidebarOpen(menuToggle.getAttribute('aria-expanded') === 'false'));
    document.getElementById('admin-sidebar').addEventListener('keydown', event => {
        if (event.key === 'Escape' && menuToggle.offsetWidth && menuToggle.getAttribute('aria-expanded') === 'true') {
            setSidebarOpen(false);
            menuToggle.focus();
        }
    });
    checkSession();
});

function setSidebarOpen(open) {
    document.getElementById('admin-sidebar').classList.toggle('open', open);
    document.querySelector('.mobile-sidebar-toggle').setAttribute('aria-expanded', String(open));
}

function showToast(msg, type='success') {
    const area = document.getElementById('notification-area');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = msg;
    area.appendChild(toast);
    setTimeout(() => toast.remove(), 4000);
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
    sectionRequest++;
    currentSection = null;
    currentData = null;
    setSidebarOpen(false);
    document.getElementById('dashboard-screen').classList.add('hidden');
    document.getElementById('login-screen').classList.remove('hidden');
}

function showDashboard() {
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('dashboard-screen').classList.remove('hidden');

    document.getElementById('user-info').textContent = `${session.username} · ${session.role}`;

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

    NAV_GROUPS.forEach(({ label, ids }) => {
        const sections = ids.map(id => SECTIONS.find(section => section.id === id))
            .filter(section => !section.adminOnly || session.permissions?.fullAccess);
        if (!sections.length) return;

        const group = document.createElement('div');
        group.className = 'nav-group';
        const heading = document.createElement('h2');
        heading.textContent = label;
        const list = document.createElement('ul');
        sections.forEach(sec => {
            const item = document.createElement('li');
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'nav-item';
            button.textContent = sec.label;
            button.dataset.id = sec.id;
            button.onclick = () => {
                setSidebarOpen(false);
                if (currentSection !== sec.id || document.querySelector('#admin-content-area .state-panel.error-message')) {
                    loadSection(sec.id, sec.label);
                }
                document.getElementById('content-title').focus();
            };
            item.appendChild(button);
            list.appendChild(item);
        });
        group.append(heading, list);
        nav.appendChild(group);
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
    const request = ++sectionRequest;
    const isCurrent = () => sectionRequest === request;
    currentSection = id;
    currentData = null;
    document.getElementById('content-title').textContent = label;
    document.getElementById('content-category').textContent = NAV_GROUPS.find(group => group.ids.includes(id)).label;
    document.getElementById('content-description').textContent = SECTION_DESCRIPTIONS[id] || `Edit the content shown in ${label}.`;
    document.querySelectorAll('.nav-item').forEach(item => {
        if (item.dataset.id === id) item.setAttribute('aria-current', 'page');
        else item.removeAttribute('aria-current');
    });
    const container = document.getElementById('admin-content-area');
    const view = document.createElement('div');
    view.className = 'content-area';
    showState(view, `Loading ${label.toLowerCase()}…`);
    container.replaceChildren(view);

    try {
        if (id === 'users') {
            await renderUserManager(view);
        } else if (id === 'drafts') {
            await renderDraftsManager(view);
        } else if (id === 'trash') {
            await renderTrashManager(view);
        } else {
            const [res, servicesDefaults] = await Promise.all([
                fetchWithAuth(`${API_URL}/admin/content?section=${id}`),
                id === 'solutions' ? loadServicesDefaults() : null
            ]);
            const data = await res.json();
            if (!isCurrent()) return;
            if (!data.success) {
                showState(view, data.error || 'Could not load this section.', 'error');
                return;
            }

            let sectionData = data.data;
            if (id === 'solutions') {
                if (!servicesDefaults?.catalogue && !sectionData?.catalogue) {
                    showState(view, 'Could not load the services catalogue. Reload the page and try again.', 'error');
                    return;
                }
                sectionData = mergeServicesContent(sectionData, servicesDefaults);
            } else if (!sectionData || typeof sectionData !== 'object' || !Object.keys(sectionData).length) {
                try {
                    const fallbackRes = await fetch('data.json');
                    if (fallbackRes.ok) {
                        const fallbackData = await fallbackRes.json();
                        sectionData = fallbackData[`site:${id}`] ?? sectionData;
                    }
                } catch (error) {
                    console.error('Could not load fallback data', error);
                }
            }
            if (!isCurrent()) return;
            currentData = sectionData;
            if (id === 'settings') renderSettingsManager(view);
            else renderContentEditor(id, view);
        }
    } catch (e) {
        if (isCurrent()) showState(view, 'Failed to load this section. Try opening it again.', 'error');
        console.error(e);
    }
}

function showState(container, message, type) {
    const state = document.createElement('p');
    state.className = `state-panel${type === 'error' ? ' error-message' : ''}`;
    state.setAttribute('role', type === 'error' ? 'alert' : 'status');
    state.textContent = message;
    container.replaceChildren(state);
}

const friendlyLabels = {
    "title": "Title / Heading",
    "hero": "Page introduction",
    "header": "Page heading",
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
    if (typeof key !== 'string') return 'Value';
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

function editorLabel(key) {
    return (currentSection === 'solutions' && servicesLabels[key]) || getFriendlyLabel(key);
}

function itemTitle(item, index) {
    return [item.title, item.name, item.heading, item.author, item.label].find(value => typeof value === 'string' && value.trim()) || `Item ${index + 1}`;
}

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
            : typeof keyAtPath === 'number' ? `Item ${keyAtPath + 1}` : editorLabel(pathKey);

        if (isImage) {
            group.classList.add('form-wide');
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
                    const request = sectionRequest;
                    const url = await uploadImage(e.target.files[0]);
                    if (url && request === sectionRequest && group.isConnected) {
                        imgPreview.src = url;
                        updateDataByPath(path, url);
                        showToast('Image uploaded');
                    }
                }
            };
            group.appendChild(fileInput);
        } else if (data.length > 100 || (typeof data === 'string' && /^(description|content|paragraph|text)$/i.test(pathKey))) {
            group.classList.add('form-wide');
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
        const label = group.querySelector('label');
        const field = group.querySelector('input:not([type="color"]), textarea, select');
        field.id = `editor-field-${encodeURIComponent(JSON.stringify(path))}`;
        label.htmlFor = field.id;
        if (field.matches('input[type="text"], textarea')) field.oninput = field.onchange;
        return group;

    } else if (Array.isArray(data)) {
        const isServiceList = editingServices && keyAtPath === 'services';
        const isFeatureList = editingServices && keyAtPath === 'items';
        const isProcessList = editingServices && keyAtPath === 'steps';
        wrapper.className = 'repeatable-list';
        if (path.length > 1) {
            const heading = document.createElement('h4');
            heading.textContent = isFeatureList ? 'Included features' : isProcessList ? 'Process steps' : isServiceList ? 'Service cards' : editorLabel(keyAtPath);
            wrapper.appendChild(heading);
        }
        const refreshEditor = () => {
            const view = document.getElementById('admin-content-area').firstElementChild;
            if (currentSection === 'settings') renderSettingsManager(view);
            else renderContentEditor(currentSection, view);
        };
        // Repeatable List
        data.forEach((item, index) => {
            const itemPath = [...path, index];
            const expandable = item !== null && typeof item === 'object';
            const itemBox = document.createElement(expandable ? 'details' : 'div');
            itemBox.className = 'repeatable-item';
            itemBox.id = `editor-item-${encodeURIComponent(JSON.stringify(itemPath))}`;

            const removeBtn = document.createElement('button');
            removeBtn.className = 'remove-item-btn';
            removeBtn.textContent = isServiceList ? 'Remove service' : 'Remove';
            removeBtn.onclick = async () => {
                const deletedItem = data[index];
                const request = sectionRequest;
                removeBtn.disabled = true;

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

                if (request !== sectionRequest || !itemBox.isConnected) return;
                data.splice(index, 1);
                itemBox.remove();
                refreshEditor();
                const nextField = document.getElementById(itemBox.id)?.querySelector('summary, input, textarea');
                (nextField || document.getElementById(addBtn.id))?.focus();
            };
            const fields = buildFormEditor(item, itemPath);
            if (expandable) {
                const summary = document.createElement('summary');
                const updateSummary = () => {
                    summary.textContent = isServiceList ? item.title || 'Untitled service' : itemTitle(item, index);
                };
                updateSummary();
                for (const key of ['title', 'name', 'heading', 'author', 'label']) {
                    const fieldId = `editor-field-${encodeURIComponent(JSON.stringify([...itemPath, key]))}`;
                    fields.querySelector(`[id="${fieldId}"]`)?.addEventListener('input', updateSummary);
                }
                const body = document.createElement('div');
                body.className = 'item-body';
                body.append(fields, removeBtn);
                itemBox.append(summary, body);
            } else {
                itemBox.append(fields, removeBtn);
            }
            wrapper.appendChild(itemBox);
        });

        const addBtn = document.createElement('button');
        addBtn.className = 'btn btn-secondary';
        addBtn.textContent = isServiceList ? '+ Add service' : isFeatureList ? '+ Add feature' : isProcessList ? '+ Add step' : '+ Add item';
        addBtn.id = `editor-add-${encodeURIComponent(JSON.stringify(path))}`;
        addBtn.onclick = () => {
            let newItem = {};
            if (isServiceList) {
                newItem = newService();
            } else if (isFeatureList) {
                newItem = '';
            } else if (isProcessList) {
                newItem = { number: '', title: '', description: '' };
            } else if (data[0] && typeof data[0] === 'object') {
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
            refreshEditor();
            const card = document.getElementById(`editor-item-${encodeURIComponent(JSON.stringify([...path, data.length - 1]))}`);
            if (card?.matches('details')) card.open = true;
            (card?.querySelector('input, textarea, select') || document.getElementById(addBtn.id))?.focus();
        };
        wrapper.appendChild(addBtn);

    } else if (typeof data === 'object' && data !== null) {
        wrapper.className = 'editor-fields';
        for (const [key, value] of Object.entries(data)) {
            if (key === 'id') continue;
            const subEditor = buildFormEditor(value, [...path, key]);
            if (value && typeof value === 'object' && !Array.isArray(value)) {
                const catalogueCategory = editingServices && path.length === 1 && path[0] === 'catalogue';
                const section = document.createElement(catalogueCategory ? 'details' : 'section');
                section.className = catalogueCategory ? 'repeatable-item form-wide' : 'nested-editor';
                if (catalogueCategory) {
                    section.id = `editor-category-${key}`;
                    subEditor.classList.add('category-body');
                }
                const heading = document.createElement(catalogueCategory ? 'summary' : 'h4');
                heading.textContent = editorLabel(key);
                section.append(heading, subEditor);
                wrapper.appendChild(section);
            } else {
                wrapper.appendChild(subEditor);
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
    const editor = buildEditorPanels(currentData, container);
    if (!editor.childElementCount) {
        showState(container, 'There’s no content to edit in this section yet.');
        return;
    }

    const actionBar = document.createElement('div');
    actionBar.className = 'action-bar editor-actions';
    const buttons = document.createElement('div');
    buttons.className = 'button-group';
    const canPublish = session.permissions?.fullAccess || session.permissions?.[id]?.publish;
    const note = document.createElement('p');
    note.className = 'action-note';
    note.textContent = canPublish ? 'Publishing updates the live site.' : 'Save a draft for an administrator to review.';

    const saveBtn = document.createElement('button');
    saveBtn.className = 'btn btn-primary';
    saveBtn.textContent = 'Publish changes';
    saveBtn.onclick = () => saveContent(id, currentData, 'publish');

    const draftBtn = document.createElement('button');
    draftBtn.className = `btn ${canPublish ? 'btn-secondary' : 'btn-primary'}`;
    draftBtn.textContent = 'Save as draft';
    draftBtn.onclick = () => saveContent(id, currentData, 'draft');

    buttons.appendChild(draftBtn);
    if (canPublish) buttons.appendChild(saveBtn);
    actionBar.append(note, buttons);
    container.replaceChildren(editor, actionBar);
}

function buildEditorPanels(data, container) {
    const previousPanels = [...container.querySelectorAll('details[id]')];
    const openPanels = new Set(previousPanels.filter(panel => panel.open).map(panel => panel.id));
    const editor = document.createElement('div');
    editor.className = 'editor-stack';
    const basic = document.createElement('div');
    basic.className = 'admin-section-form editor-fields';
    for (const [key, value] of Object.entries(data || {})) {
        if (key === 'id' || value == null) continue;
        const fields = buildFormEditor(value, [key]);
        if (typeof value !== 'object') {
            basic.appendChild(fields);
            continue;
        }
        const panel = document.createElement('details');
        panel.id = `editor-panel-${key}`;
        panel.className = 'editor-panel';
        panel.open = openPanels.has(panel.id) || (!previousPanels.length && (currentSection === 'settings' ? key === 'theme' : !editor.childElementCount));
        const summary = document.createElement('summary');
        summary.textContent = `${editorLabel(key)}${Array.isArray(value) ? ` · ${value.length}` : ''}`;
        panel.append(summary, fields);
        editor.appendChild(panel);
    }
    if (basic.childElementCount) editor.prepend(basic);
    editor.querySelectorAll('details[id]').forEach(panel => {
        if (openPanels.has(panel.id)) panel.open = true;
    });
    return editor;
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
    const res = await fetchWithAuth(`${API_URL}/admin/trash`);
    const result = await res.json();
    if (!result.success) throw new Error(result.error);
    if (!result.data?.items?.length) {
        showState(container, 'Trash is empty. Removed items will appear here.');
        return;
    }
    const list = document.createElement('div');
    list.className = 'manager-list';
    for (const item of result.data.items) {
        const title = item.itemData?.title || item.itemData?.name || 'Unnamed item';
        const section = SECTIONS.find(s => s.id === item.section)?.label || item.section;
        const update = async action => {
            if (action === 'delete' && !confirm('Permanently delete this item? This cannot be undone.')) return;
            try {
                const res = await fetchWithAuth(`${API_URL}/admin/trash/${action}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ trashId: item.id })
                });
                const out = await res.json();
                if (!out.success) throw new Error(out.error);
                showToast(action === 'restore' ? 'Item restored' : 'Item deleted');
                if (container.isConnected) loadSection('trash', 'Trash / Restore');
            } catch (error) {
                showToast(`Could not ${action} item: ${error.message}`, 'error');
            }
        };
        list.appendChild(managerRow(title, `${section} · Removed by ${item.deletedBy} on ${new Date(item.timestamp).toLocaleString()}`, [
            makeButton('Restore', 'secondary', () => update('restore')),
            makeButton('Delete permanently', 'danger', () => update('delete'))
        ]));
    }
    container.replaceChildren(list);
}

function makeButton(label, style, action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `btn btn-${style}`;
    button.textContent = label;
    button.addEventListener('click', action);
    return button;
}

function managerRow(title, detail, controls) {
    const row = document.createElement('article');
    row.className = 'admin-section-form manager-row';
    const text = document.createElement('div');
    const heading = document.createElement('h3');
    heading.textContent = title;
    const meta = document.createElement('p');
    meta.className = 'manager-meta';
    meta.textContent = detail;
    text.append(heading, meta);
    const buttons = document.createElement('div');
    buttons.className = 'button-group';
    buttons.append(...controls);
    row.append(text, buttons);
    return row;
}

// --- Users Manager ---
async function renderUserManager(container) {
    const res = await fetchWithAuth(`${API_URL}/admin/users`);
    const result = await res.json();
    if (!result.success) throw new Error(result.error);
    const users = result.data?.users ?? [];
    const toolbar = document.createElement('div');
    toolbar.className = 'manager-toolbar';
    const heading = document.createElement('h2');
    heading.textContent = `Accounts (${users.length})`;
    toolbar.append(heading, makeButton('+ Add user', 'primary', () => showUserForm(container)));
    const list = document.createElement('div');
    list.className = 'manager-list';
    if (!users.length) showState(list, 'No user accounts found.');
    users.forEach(user => {
        list.appendChild(managerRow(user.username, `${user.role || 'No role'}${user.permissions?.fullAccess ? ' · Administrator' : ''}`, [
            makeButton('Edit', 'secondary', () => showUserForm(container, user))
        ]));
    });
    container.replaceChildren(toolbar, list);
}

function showUserForm(container, user = null) {
    container.innerHTML = `
        <form class="admin-section-form">
            <h2>${user ? 'Edit account' : 'Create account'}</h2>
            <div class="account-fields">
                <div class="form-group">
                    <label for="nu-username">Username</label>
                    <input type="text" id="nu-username" required>
                </div>
                <div class="form-group">
                    <label for="nu-role">Role / title</label>
                    <input type="text" id="nu-role">
                </div>
                <div class="form-group form-wide">
                    <label for="nu-password">Password</label>
                    <input type="password" id="nu-password" autocomplete="new-password" ${user ? 'aria-describedby="password-hint"' : 'required'}>
                    ${user ? '<p id="password-hint" class="manager-meta">Leave blank to keep the current password.</p>' : ''}
                </div>
                <label class="form-wide">
                    <input type="checkbox" id="nu-full-access" ${user?.permissions?.fullAccess ? 'checked' : ''}> Give this account full administrator access
                </label>
            </div>

            <fieldset id="granular-perms" class="permissions-grid">
                <legend>Section permissions</legend>
                ${SECTIONS.filter(s => !s.adminOnly).map(s => `
                    <div class="perm-box" role="group" aria-labelledby="perm-${s.id}">
                        <strong id="perm-${s.id}">${s.label}</strong>
                        <div class="permission-options">
                            ${['view', 'edit', 'publish'].map(action => `
                                <label><input type="checkbox" class="perm-cb" data-section="${s.id}" data-action="${action}" ${user?.permissions?.[s.id]?.[action] ? 'checked' : ''}> ${getFriendlyLabel(action)}</label>
                            `).join('')}
                        </div>
                    </div>
                `).join('')}
            </fieldset>

            <div class="action-bar">
                <div class="button-group">
                    <button class="btn btn-primary" type="submit">Save user</button>
                    <button class="btn btn-secondary" type="button" id="cancel-user">Cancel</button>
                </div>
            </div>
        </form>
    `;
    const username = container.querySelector('#nu-username');
    username.value = user?.username ?? '';
    container.querySelector('#nu-role').value = user?.role ?? '';
    const fullAccess = container.querySelector('#nu-full-access');
    const permissions = container.querySelector('#granular-perms');
    const togglePermissions = () => { permissions.hidden = fullAccess.checked; };
    fullAccess.addEventListener('change', togglePermissions);
    togglePermissions();
    container.querySelector('form').addEventListener('submit', event => {
        event.preventDefault();
        saveUser(user?.id);
    });
    container.querySelector('#cancel-user').addEventListener('click', () => loadSection('users', 'Manage Users'));
    username.focus();
}

async function saveUser(id) {
    const request = sectionRequest;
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
            if (request === sectionRequest) loadSection('users', 'Manage Users');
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
    const { success, data, error } = await res.json();
    if (!success) throw new Error(error);
    if (!data?.items?.length) {
        showState(container, 'No pending drafts. Changes submitted for review will appear here.');
        return;
    }
    const list = document.createElement('div');
    list.className = 'manager-list';
    data.items.forEach(d => {
        const section = SECTIONS.find(s => s.id === d.section)?.label || d.section;
        list.appendChild(managerRow(section, `Submitted by ${d.author} on ${new Date(d.timestamp).toLocaleString()}`, [
            makeButton('Approve & publish', 'primary', () => actionDraft(d.id, 'approve')),
            makeButton('Reject', 'danger', () => actionDraft(d.id, 'reject'))
        ]));
    });
    container.replaceChildren(list);
}

async function actionDraft(id, action) {
    const request = sectionRequest;
    try {
        const res = await fetchWithAuth(`${API_URL}/admin/drafts/action`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ draftId: id, action })
        });
        const out = await res.json();
        if (out.success) {
            showToast(out.message);
            if (request === sectionRequest) loadSection('drafts', 'Review Drafts');
        } else {
            showToast(out.error || 'Could not update the draft', 'error');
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
        const dataRes = await fetch('data.json');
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
    const editor = buildEditorPanels(currentData, container);
    const heading = document.createElement('h2');
    heading.textContent = 'Appearance';
    const appearance = document.createElement('section');
    appearance.className = 'settings-panel';
    appearance.appendChild(heading);
    if (editor.childElementCount) {
        appearance.append(editor, makeButton('Save theme settings', 'primary', () => saveContent('settings', currentData, 'publish')));
    } else {
        showState(editor, 'No appearance settings found.');
        appearance.appendChild(editor);
    }
    const migration = document.createElement('section');
    migration.className = 'admin-section-form settings-panel';
    migration.innerHTML = '<h2>Data migration</h2><p class="section-description">Import the initial website data. This overwrites existing content for matching keys but keeps user credentials.</p>';
    migration.appendChild(makeButton('Import initial website data', 'danger', async event => {
        if (!confirm('Import initial data? Existing content for matching keys will be overwritten.')) return;
        const button = event.currentTarget;
        button.disabled = true;
        button.textContent = 'Importing…';
        await runMigration();
        button.disabled = false;
        button.textContent = 'Import initial website data';
    }));
    container.replaceChildren(appearance, migration);
}
