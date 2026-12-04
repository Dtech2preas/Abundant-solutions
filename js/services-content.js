// The published record may predate the catalogue. Add missing fields without
// replacing saved content (including intentionally empty lists and text).
const serviceGroups = {
    websites: 'websites',
    businessTools: 'business-tools',
    nonprofits: 'nonprofits'
};

function newService() {
    return { title: '', price: '', priceNote: '', priceLink: '', turnaround: '', hosting: '', description: '', items: [] };
}

async function loadServicesDefaults() {
    try {
        const response = await fetch('data.json');
        return response.ok ? (await response.json())['site:solutions'] : null;
    } catch (error) {
        console.error('Failed to load services defaults', error);
        return null;
    }
}

function mergeServicesContent(saved, defaults) {
    const content = { ...defaults, ...saved };
    if (defaults?.header || saved?.header) content.header = { ...defaults?.header, ...saved?.header };
    if (defaults?.process || saved?.process) content.process = { ...defaults?.process, ...saved?.process };
    const catalogue = {};

    for (const key of ['hero', ...Object.keys(serviceGroups), 'businessServices', 'callToAction']) {
        const initial = defaults?.catalogue?.[key];
        const published = saved?.catalogue?.[key];
        if (!initial && !published) continue;
        const section = { ...initial, ...published };
        if (Array.isArray(section.services)) {
            section.services = section.services.map(service => ({ ...newService(), ...service }));
        }
        catalogue[key] = section;
    }

    content.catalogue = catalogue;
    if (Array.isArray(content.services)) {
        content.services = content.services.map(service => ({ ...newService(), ...service }));
    }
    return content;
}
