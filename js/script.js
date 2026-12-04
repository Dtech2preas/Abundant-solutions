document.addEventListener('DOMContentLoaded', () => {
    const mobileNavToggle = document.querySelector('.mobile-nav-toggle');
    const navMenu = document.querySelector('nav ul');

    if (mobileNavToggle && navMenu) {
        navMenu.id = 'primary-menu';
        mobileNavToggle.setAttribute('aria-controls', navMenu.id);
        const setMenu = isOpen => {
            navMenu.classList.toggle('show', isOpen);
            mobileNavToggle.setAttribute('aria-expanded', isOpen);
            mobileNavToggle.textContent = isOpen ? '✕' : '☰';
        };

        mobileNavToggle.addEventListener('click', () => setMenu(!navMenu.classList.contains('show')));
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape' && navMenu.classList.contains('show') && mobileNavToggle.offsetWidth) {
                setMenu(false);
                mobileNavToggle.focus();
            }
        });
    }

    // Highlight active link based on current URL
    const currentPage = window.location.pathname.split('/').pop() || 'index.html';
    const navLinks = document.querySelectorAll('nav ul li a');

    navLinks.forEach(link => {
        const linkPage = link.getAttribute('href');
        if (linkPage === currentPage) {
            link.classList.add('active');
            link.setAttribute('aria-current', 'page');
        }
    });
});

// Dynamic Content Fetching
const WORKER_URL = "https://sweet-cloud-2579.yolomthi.workers.dev";

async function fetchContent(pageName, renderCallback, fallbackData = null) {
    const cacheKey = `site:${pageName}`;
    const cachedData = localStorage.getItem(cacheKey);
    let cachedContent;

    // 1. Immediately render cached data if available
    if (cachedData && renderCallback) {
        try {
            const parsed = JSON.parse(cachedData);
            renderCallback(parsed);
            cachedContent = parsed;
        } catch (e) {
            console.error("Failed to parse cached data", e);
        }
    }

    let freshData = null;

    // 2. Fetch fresh data from network
    try {
        const response = await fetch(`${WORKER_URL}/api/${pageName}`);
        if (response.ok) {
            const result = await response.json();
            if (result.success) {
                freshData = result.data;
            }
        }
    } catch (e) {
        console.log("Failed to fetch from worker, falling back to local JSON data", e);
    }

    if (!freshData && fallbackData) {
        // A temporary outage should not replace previously published prices with seed data.
        if (cachedContent) return cachedContent;
        renderCallback?.(fallbackData);
        return fallbackData;
    }

    if (!freshData) {
        try {
            const fallbackResponse = await fetch('data.json');
            if (fallbackResponse.ok) {
                const data = await fallbackResponse.json();
                freshData = data[cacheKey];
            }
        } catch (e) {
            console.error("Failed to load fallback data", e);
        }
    }

    // 3. Update cache and re-render if data is different
    if (freshData) {
        const freshDataStr = JSON.stringify(freshData);
        if (freshDataStr !== cachedData) {
            localStorage.setItem(cacheKey, freshDataStr);
            if (renderCallback) {
                renderCallback(freshData);
            }
        }
        return freshData;
    }

    // Fallback if no fresh data and no cached data
    if (!cachedData) {
       return null;
    }

    return cachedData ? JSON.parse(cachedData) : null;
}

function renderPageHeading(id, data) {
    const section = document.getElementById(id);
    const title = section?.querySelector('h1');
    const lead = section?.querySelector('.lead');
    if (title && data.title) title.textContent = data.title;
    if (lead && data.subtitle) lead.textContent = data.subtitle;
}

function updateImage(img, source, alt) {
    if (!img || !source) return;
    const fallback = img.dataset.fallbackSrc || img.getAttribute('src');
    if (fallback) img.dataset.fallbackSrc = fallback;
    img.alt = alt || img.alt;
    img.onerror = () => {
        img.onerror = null;
        if (fallback && img.getAttribute('src') !== fallback) img.src = fallback;
    };
    img.src = source;
}

function renderHomeContent(data) {
    renderPageHeading('home-hero', data.hero);
    const primaryAction = document.getElementById('home-primary-action');
    if (primaryAction && data.hero.buttonText && data.hero.buttonLink) {
        primaryAction.textContent = data.hero.buttonText;
        primaryAction.href = data.hero.buttonLink;
    }

    data.sections.forEach(sectionData => {
        const section = document.getElementById(`home-${sectionData.id}`);
        if (section) {
            const textContent = section.querySelector('.text-content');
            const image = section.querySelector('.image-container img');

            if (textContent) {
                let html = `<h2>${sectionData.title}</h2>`;
                sectionData.paragraphs.forEach(p => { html += `<p>${p}</p>`; });
                if (sectionData.buttonText) {
                    html += `<a href="${sectionData.buttonLink}" class="btn btn-secondary">${sectionData.buttonText}</a>`;
                }
                textContent.innerHTML = html;
            }

            updateImage(image, sectionData.image, sectionData.imageAlt);
        }
    });
}

function renderAboutContent(data) {
    renderPageHeading('about-header', data.header);

    const story = document.getElementById('about-story');
    if (story) story.innerHTML = `<h2>${data.story.title}</h2><p>${data.story.content}</p>`;

    const founder = document.getElementById('about-founder');
    if (founder) {
        founder.querySelector('.founder-text').innerHTML = `<h2>${data.founder.title}</h2>
            ${data.founder.paragraphs.map(p => `<p>${p}</p>`).join('')}`;
        updateImage(founder.querySelector('img'), data.founder.image, data.founder.imageAlt);
    }

    const mta = document.getElementById('about-more-than-agency');
    if (mta) {
        mta.innerHTML = `<h2>${data.moreThanAgency.title}</h2>${data.moreThanAgency.paragraphs.map(p => `<p>${p}</p>`).join('')}`;
    }

    const mv = document.getElementById('about-mission-vision');
    if (mv) {
        mv.innerHTML = `
            <div class="panel flow-content">
                <h3>${data.standFor.mission.title}</h3>
                <ul>${data.standFor.mission.items.map(i => `<li>${i}</li>`).join('')}</ul>
            </div>
            <div class="panel flow-content">
                <h3>${data.standFor.vision.title}</h3>
                <p>${data.standFor.vision.content}</p>
            </div>
        `;
    }

    const cv = document.getElementById('about-core-values');
    if (cv) cv.innerHTML = `<h2>${data.coreValues.title}</h2><ul>${data.coreValues.items.map(i => `<li>${i}</li>`).join('')}</ul>`;

    const wu = document.getElementById('about-why-us');
    if (wu) wu.innerHTML = `<h2>${data.whyUs.title}</h2><ul>${data.whyUs.items.map(i => `<li>${i}</li>`).join('')}</ul>`;

    const p = document.getElementById('about-partnerships');
    if (p) p.innerHTML = `<h2>${data.partnerships.title}</h2><p>${data.partnerships.content}</p><p><a href="impact.html">Learn more about our Impact and Partnerships</a>.</p>`;

    const cta = document.getElementById('about-cta');
    if (cta) cta.innerHTML = `<h2>${data.cta.title}</h2><p>${data.cta.subtitle}</p><a href="${data.cta.buttonLink}" class="btn">${data.cta.buttonText}</a>`;
}

function serviceElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
}

function serviceLink(label, href, className) {
    if (!label || !href?.trim()) return null;
    try {
        const url = new URL(href, document.baseURI);
        if (!['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol)) return null;
        const link = serviceElement('a', className, label);
        link.href = url.href;
        return link;
    } catch {
        return null;
    }
}

function renderServiceCard(service, className, featured = false) {
    const card = serviceElement('article', className);
    const info = featured ? serviceElement('div', 'flow-content') : card;
    if (featured) card.append(info);
    info.append(serviceElement('h3', '', service.title));

    if (service.price) {
        const price = serviceElement('p', 'catalogue-price');
        const amount = serviceElement('strong');
        amount.append(serviceLink(service.price, service.priceLink) || service.price);
        price.append(amount);
        if (service.priceNote) price.append(` ${service.priceNote}`);
        info.append(price);
    }
    const timing = [service.turnaround, service.hosting].filter(Boolean).join(' · ');
    if (timing) info.append(serviceElement('p', 'catalogue-timing', timing));
    if (service.description) info.append(serviceElement('p', '', service.description));

    const items = service.items?.filter(item => item?.trim()) || [];
    if (items.length) {
        const list = serviceElement('ul', 'solution-list');
        list.setAttribute('role', 'list');
        list.append(...items.map(item => serviceElement('li', '', item)));
        card.append(list);
    }
    return card;
}

function renderSolutionsContent(data) {
    const container = document.getElementById('services-catalogue');
    if (!container) return;
    const { hero, businessServices, callToAction } = data.catalogue;
    const banner = serviceElement('section', 'hero');
    if (hero?.eyebrow) banner.append(serviceElement('p', 'eyebrow', hero.eyebrow));
    banner.append(serviceElement('h1', '', hero?.title || 'Services Catalogue'));
    if (hero?.subtitle) banner.append(serviceElement('p', 'lead', hero.subtitle));
    const actions = serviceElement('div', 'actions');
    const sections = [banner];

    function renderGroup(id, group, gridClass, cardClass, featured = false) {
        const services = group?.services?.filter(service => service.title?.trim());
        if (!services?.length) return;
        const section = serviceElement('section', 'section-stack catalogue-section');
        section.id = id;
        const heading = serviceElement('h2', '', group.title || group.menuLabel);
        heading.id = `${id}-heading`;
        section.setAttribute('aria-labelledby', heading.id);
        section.append(heading);
        if (group.description) section.append(serviceElement('p', 'prose', group.description));
        const pricingLink = serviceLink(group.pricingLinkText, group.pricingLink);
        if (pricingLink || group.pricingNote) {
            const note = serviceElement('p');
            if (pricingLink) note.append(pricingLink);
            if (group.pricingNote) note.append(`${pricingLink ? ' ' : ''}${group.pricingNote}`);
            section.append(note);
        }
        const grid = featured ? section : serviceElement('div', gridClass);
        grid.append(...services.map(service => renderServiceCard(service, cardClass, featured)));
        if (!featured) section.append(grid);
        const jump = serviceLink(group.menuLabel || group.title, `#${id}`, 'btn btn-secondary');
        if (jump) actions.append(jump);
        sections.push(section);
    }

    for (const [key, id] of Object.entries(serviceGroups)) {
        const featured = key === 'nonprofits';
        renderGroup(id, data.catalogue[key], 'catalogue-grid', featured ? 'card catalogue-card catalogue-feature' : 'card catalogue-card', featured);
    }
    renderGroup('business-services', {
        ...businessServices,
        title: data.header?.title,
        description: data.header?.subtitle,
        services: data.services
    }, 'solutions-grid', 'card');
    if (actions.childElementCount) banner.append(actions);

    if (data.process?.steps?.length) {
        const process = serviceElement('section', 'section-stack');
        const steps = serviceElement('ol', 'card-grid process-grid');
        steps.setAttribute('role', 'list');
        for (const step of data.process.steps) {
            const item = serviceElement('li', 'panel flow-content');
            const number = serviceElement('p', 'meta', step.number);
            number.setAttribute('aria-hidden', 'true');
            item.append(number, serviceElement('h3', '', step.title), serviceElement('p', '', step.description));
            steps.append(item);
        }
        process.append(serviceElement('h2', '', data.process.title), steps);
        sections.push(process);
    }

    if (callToAction) {
        const callout = serviceElement('section', 'callout');
        if (callToAction.title) callout.append(serviceElement('h2', '', callToAction.title));
        if (callToAction.description) callout.append(serviceElement('p', '', callToAction.description));
        const link = serviceLink(callToAction.buttonText, callToAction.buttonLink, 'btn');
        if (link) callout.append(link);
        if (callout.childElementCount) sections.push(callout);
    }
    container.replaceChildren(...sections);
    if (!container.dataset.rendered) {
        document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
        container.dataset.rendered = 'true';
    }
}

function renderImpactContent(data) {
    renderPageHeading('impact-header', data.header);

    const foundation = document.getElementById('impact-foundation');
    if (foundation) {
        foundation.querySelector('.text-content').innerHTML = `
            <h2>${data.foundation.title}</h2>
            ${data.foundation.paragraphs.map(p => `<p>${p}</p>`).join('')}
            <a href="${data.foundation.buttonLink}" class="btn">${data.foundation.buttonText}</a>`;
        updateImage(foundation.querySelector('img'), data.foundation.image, data.foundation.imageAlt);
    }

    data.stories.forEach(story => {
        const section = document.getElementById(`impact-story-${story.id}`);
        if (!section) return;

        if (story.type === 'flow') {
            const localPhotos = Array.from(section.querySelectorAll('.carousel-gallery img'), img => img.dataset.fallbackSrc || img.getAttribute('src'));
            section.className = 'impact-story section-stack';
            let html = `<h2>${story.title}</h2><div class="flow-content prose">`;
            if (story.subtitle) html += `<h3>${story.subtitle}</h3>`;
            if (story.date) html += `<p class="meta">${story.date}</p>`;
            story.content.forEach(p => { html += `<p>${p}</p>`; });
            if (story.quote) {
                html += `<blockquote>${story.quote}</blockquote>`;
            }
            html += `</div>`;

            section.innerHTML = html;
            appendGallery(section, story.images, 'carousel-gallery', story.subtitle || story.title, localPhotos);
        } else if (story.type === 'unboxed') {
            section.className = 'unboxed-grid alt impact-story';
            if (!section.querySelector('.text-content')) {
                section.innerHTML = '<div class="text-content flow-content"></div><div class="image-container"><img loading="lazy" alt=""></div>';
            }
            section.querySelector('.text-content').innerHTML = `
                <h2>${story.title}</h2>
                <h3>${story.subtitle}</h3>
                ${story.content.map(p => `<p>${p}</p>`).join('')}`;
            updateImage(section.querySelector('img'), story.image, story.imageAlt);
        }
    });

    const commitment = document.getElementById('impact-commitment');
    if (commitment) {
        commitment.innerHTML = `
            <h2>${data.commitment.title}</h2>
            <p>${data.commitment.content}</p>
            <p class="meta">${data.commitment.tagline}</p>
            <a href="${data.commitment.buttonLink}" class="btn">${data.commitment.buttonText}</a>
        `;
    }
}

function appendGallery(parent, sources, className, title, fallbacks = []) {
    if (!sources?.some(Boolean)) return;
    const gallery = document.createElement('div');
    gallery.className = className;
    gallery.tabIndex = 0;
    gallery.setAttribute('role', 'group');
    gallery.setAttribute('aria-label', `${title} photos`);
    sources.forEach((source, index) => {
        if (!source) return;
        const image = document.createElement('img');
        image.loading = 'lazy';
        image.alt = `${title} — photo ${index + 1}`;
        if (fallbacks[index]) {
            image.dataset.fallbackSrc = fallbacks[index];
            updateImage(image, source);
        } else {
            image.onerror = () => {
                image.remove();
                if (!gallery.childElementCount) gallery.remove();
            };
            image.src = source;
        }
        gallery.appendChild(image);
    });
    parent.appendChild(gallery);
}

function renderPortfolioContent(data) {
    renderPageHeading('portfolio-header', data.header);

    const list = document.getElementById('portfolio-list');
    if (list) {
        if (data.items && data.items.length > 0) {
            list.innerHTML = '';
            data.items.forEach(item => {
                const div = document.createElement('article');
                div.className = 'card';

                div.innerHTML = `
                    <h2>${item.title}</h2>
                    <p class="meta">${item.client}</p>
                    <p>${item.description}</p>
                `;
                addCardImage(div, item.image);
                appendGallery(div, item.gallery?.map(g => g.image), 'gallery-slider', item.title);
                list.appendChild(div);
            });
        } else {
            list.innerHTML = '<p class="panel empty-state">No portfolio items available at the moment.</p>';
        }
    }
}

function addCardImage(card, source) {
    if (!source) return;
    const image = document.createElement('img');
    image.className = 'card-media';
    image.alt = '';
    image.loading = 'lazy';
    image.onerror = () => image.remove();
    image.src = source;
    card.prepend(image);
}

function renderContactContent(data) {
    renderPageHeading('contact-header', data.header);

    const info = document.getElementById('contact-info');
    if (info) {
        const email = info.querySelector('a[href^="mailto:"]');
        const phone = info.querySelector('a[href^="tel:"]');
        if (data.info.email) {
            email.textContent = data.info.email;
            email.href = `mailto:${data.info.email}`;
        }
        if (data.info.phone) {
            phone.textContent = data.info.phone;
            phone.href = `tel:${data.info.phone.replace(/[^+\d]/g, '')}`;
        }
        if (data.info.officeHours) info.querySelector('#office-hours').textContent = data.info.officeHours;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    // Load theme before rendering page specific content
    loadThemeSettings();

    const currentPage = window.location.pathname.split('/').pop() || 'index.html';

    if (currentPage === 'index.html' || currentPage === '') {
        fetchContent('home', renderHomeContent);
    } else if (currentPage === 'about.html') {
        fetchContent('about', renderAboutContent);
    } else if (document.getElementById('services-catalogue')) {
        loadServicesDefaults().then(defaults => fetchContent('solutions', data => {
            renderSolutionsContent(mergeServicesContent(data, defaults));
        }, defaults));
    } else if (currentPage === 'impact.html') {
        fetchContent('impact', renderImpactContent);
    } else if (currentPage === 'portfolio.html') {
        fetchContent('portfolio', renderPortfolioContent);
    } else if (currentPage === 'contact.html') {
        fetchContent('contact', renderContactContent);
    }
});

// Load and Apply Theme Settings
function loadThemeSettings() {
    fetchContent('settings', applyTheme);
}

function applyTheme(settings) {
    if (settings && settings.theme) {
        const root = document.documentElement;
        const theme = settings.theme;

        // Apply Colors
        if (theme.primaryColor) root.style.setProperty('--primary-color', theme.primaryColor);
        if (theme.secondaryColor) root.style.setProperty('--secondary-color', theme.secondaryColor);
        if (theme.accentColor) root.style.setProperty('--accent-color', theme.accentColor);
        if (theme.textColor) root.style.setProperty('--text-color', theme.textColor);
        if (theme.textLightColor) root.style.setProperty('--text-light', theme.textLightColor);
        if (theme.bgColor) root.style.setProperty('--bg-color', theme.bgColor);

        // Apply Fonts
        const applyFont = (fontValue, variableName) => {
            if (fontValue) {
                root.style.setProperty(variableName, fontValue);
                // Try to load from Google Fonts if it's a specific font name without commas
                if (!fontValue.includes(',') && fontValue.trim() !== '') {
                    const fontName = fontValue.replace(/'/g, '').trim();
                    const linkId = `google-font-${fontName.replace(/\s+/g, '-')}`;
                    if (!document.getElementById(linkId)) {
                        const link = document.createElement('link');
                        link.id = linkId;
                        link.rel = 'stylesheet';
                        link.href = `https://fonts.googleapis.com/css2?family=${fontName.replace(/\s+/g, '+')}:wght@300;400;600;700&display=swap`;
                        document.head.appendChild(link);
                    }
                }
            }
        };

        applyFont(theme.fontMain, '--font-main');
        applyFont(theme.fontHeading, '--font-heading');

        // Apply Font Sizes
        if (theme.fontSizeParagraph) {
            root.style.setProperty('--font-size-base', `${theme.fontSizeParagraph}px`);
        }
        if (theme.fontSizeHeading) {
            root.style.setProperty('--font-size-heading', `${theme.fontSizeHeading}px`);
        }
        if (theme.fontSizeButton) {
            root.style.setProperty('--font-size-button', `${theme.fontSizeButton}px`);
        }
    }
}
