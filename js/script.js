document.addEventListener('DOMContentLoaded', () => {
    const mobileNavToggle = document.querySelector('.mobile-nav-toggle');
    const navMenu = document.querySelector('nav ul');

    if (mobileNavToggle && navMenu) {
        mobileNavToggle.addEventListener('click', () => {
            navMenu.classList.toggle('show');
            const isExpanded = navMenu.classList.contains('show');
            mobileNavToggle.setAttribute('aria-expanded', isExpanded);

            // Simple icon toggle (hamburger to close)
            if (isExpanded) {
                mobileNavToggle.innerHTML = '&#10005;'; // X mark
            } else {
                mobileNavToggle.innerHTML = '&#9776;'; // Hamburger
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
        }
    });
});

// Dynamic Content Fetching
const WORKER_URL = "https://winter-cloud-04a2.dtech2services.workers.dev";

async function fetchContent(pageName, renderCallback) {
    const cacheKey = `site:${pageName}`;
    const cachedData = localStorage.getItem(cacheKey);

    // 1. Immediately render cached data if available
    if (cachedData && renderCallback) {
        try {
            renderCallback(JSON.parse(cachedData));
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

function renderHomeContent(data) {
    const hero = document.getElementById('home-hero');
    if (hero) {
        hero.innerHTML = `
            <h1>${data.hero.title}</h1>
            <p>${data.hero.subtitle}</p>
            <a href="${data.hero.buttonLink}" class="btn">${data.hero.buttonText}</a>
        `;
    }

    data.sections.forEach(sectionData => {
        const section = document.getElementById(`home-${sectionData.id}`);
        if (section) {
            const textContent = section.querySelector('.text-content');
            const imageContainer = section.querySelector('.image-container');

            if (textContent) {
                let html = `<h2>${sectionData.title}</h2>`;
                sectionData.paragraphs.forEach(p => { html += `<p>${p}</p>`; });
                if (sectionData.buttonText) {
                     html += `<a href="${sectionData.buttonLink}" class="btn" style="margin-top: 1rem;">${sectionData.buttonText}</a>`;
                }
                textContent.innerHTML = html;
            }

            if (imageContainer) {
                imageContainer.innerHTML = `<img src="${sectionData.image}" alt="${sectionData.imageAlt}">`;
            }
        }
    });
}

function renderAboutContent(data) {
    const header = document.getElementById('about-header');
    if (header) header.innerHTML = `<h2>${data.header.title}</h2>`;

    const story = document.getElementById('about-story');
    if (story) story.innerHTML = `<h2>${data.story.title}</h2><p>${data.story.content}</p>`;

    const founder = document.getElementById('about-founder');
    if (founder) {
        founder.innerHTML = `
            <div class="founder-image">
                <img src="${data.founder.image}" alt="${data.founder.imageAlt}">
            </div>
            <div class="founder-text flow-content">
                <h2>${data.founder.title}</h2>
                ${data.founder.paragraphs.map(p => `<p>${p}</p>`).join('')}
            </div>
        `;
    }

    const mta = document.getElementById('about-more-than-agency');
    if (mta) {
        mta.innerHTML = `<h2>${data.moreThanAgency.title}</h2>${data.moreThanAgency.paragraphs.map(p => `<p>${p}</p>`).join('')}`;
    }

    const mv = document.getElementById('about-mission-vision');
    if (mv) {
        mv.innerHTML = `
            <div class="flow-content">
                <h2>${data.standFor.mission.title}</h2>
                <ul>${data.standFor.mission.items.map(i => `<li style="margin-bottom: 10px; color: var(--text-light);">${i}</li>`).join('')}</ul>
            </div>
            <div class="flow-content">
                <h2>${data.standFor.vision.title}</h2>
                <p>${data.standFor.vision.content}</p>
            </div>
        `;
    }

    const cv = document.getElementById('about-core-values');
    if (cv) cv.innerHTML = `<h2>${data.coreValues.title}</h2><ul>${data.coreValues.items.map(i => `<li style="margin-bottom: 10px; color: var(--text-light);">${i}</li>`).join('')}</ul>`;

    const wu = document.getElementById('about-why-us');
    if (wu) wu.innerHTML = `<h2>${data.whyUs.title}</h2><ul>${data.whyUs.items.map(i => `<li style="margin-bottom: 10px; color: var(--text-light);">${i}</li>`).join('')}</ul>`;

    const p = document.getElementById('about-partnerships');
    if (p) p.innerHTML = `<h2>${data.partnerships.title}</h2><p>${data.partnerships.content}</p><p><a href="impact.html">Learn more about our Impact and Partnerships</a>.</p>`;

    const cta = document.getElementById('about-cta');
    if (cta) cta.innerHTML = `<h2>${data.cta.title}</h2><p>${data.cta.subtitle}</p><a href="${data.cta.buttonLink}" class="btn" style="margin-top: 1rem;">${data.cta.buttonText}</a>`;
}

function renderSolutionsContent(data) {
    const header = document.getElementById('solutions-header');
    if (header) header.innerHTML = `<h2>${data.header.title}</h2><p style="margin: 0 auto;">${data.header.subtitle}</p>`;

    const services = document.getElementById('solutions-services');
    if (services) {
        services.innerHTML = data.services.map(s => `
            <div class="solution-item flow-content">
                <h3>${s.title}</h3>
                <p>${s.description}</p>
                <ul class="solution-list">
                    ${s.items.map(i => `<li>${i}</li>`).join('')}
                </ul>
            </div>
        `).join('');
    }

    const process = document.getElementById('solutions-process');
    if (process) {
        let phtml = `<h2 style="text-align: center;">${data.process.title}</h2><div class="solutions-grid" style="margin-top: 3rem; gap: 2rem;">`;
        data.process.steps.forEach((s, idx) => {
            const isLast = idx === data.process.steps.length - 1;
            const style = isLast ? ' grid-column: 1 / -1; text-align: center;' : '';
            phtml += `
                <div class="solution-item flow-content" style="margin-bottom: 0;${style}">
                    <h3 style="font-size: 1.5rem; margin-bottom: 0.5rem;">${s.number} — ${s.title}</h3>
                    <p style="margin-bottom: 0;">${s.description}</p>
                </div>
            `;
        });
        phtml += `</div>`;
        process.innerHTML = phtml;
    }
}

function renderImpactContent(data) {
    const header = document.getElementById('impact-header');
    if (header) header.innerHTML = `<h2>${data.header.title}</h2><p style="margin: 0 auto; max-width: 800px;">${data.header.subtitle}</p>`;

    const foundation = document.getElementById('impact-foundation');
    if (foundation) {
        foundation.innerHTML = `
            <div class="image-container"><img src="${data.foundation.image}" alt="${data.foundation.imageAlt}"></div>
            <div class="text-content flow-content">
                <h2>${data.foundation.title}</h2>
                ${data.foundation.paragraphs.map(p => `<p>${p}</p>`).join('')}
                <a href="${data.foundation.buttonLink}" class="btn" style="margin-top: 1rem;">${data.foundation.buttonText}</a>
            </div>
        `;
    }

    data.stories.forEach(story => {
        const section = document.getElementById(`impact-story-${story.id}`);
        if (!section) return;

        if (story.type === 'flow') {
            let html = `<h2>${story.title}</h2><div style="margin-bottom: 2rem;">`;
            if (story.subtitle) html += `<h3 style="margin-bottom: 0.2rem; color: var(--text-color); font-weight: bold;">${story.subtitle}</h3>`;
            if (story.date) html += `<p style="font-weight: bold; margin-bottom: 1rem;">${story.date}</p>`;
            story.content.forEach(p => { html += `<p>${p}</p>`; });
            if (story.quote) {
                html += `<blockquote style="font-style: italic; border-left: 4px solid var(--primary-color); padding-left: 1rem; margin-bottom: 2rem; color: var(--text-light);">${story.quote}</blockquote>`;
            }
            html += `</div>`;

            if (story.images && story.images.length > 0) {
                 html += `<div class="carousel-gallery">`;
                 story.images.forEach((img, i) => { html += `<img src="${img}" alt="${story.subtitle || story.title} ${i + 1}">`; });
                 html += `</div>`;
            }
            section.innerHTML = html;
        } else if (story.type === 'unboxed') {
            section.innerHTML = `
                <div class="image-container"><img src="${story.image}" alt="${story.imageAlt}"></div>
                <div class="text-content flow-content">
                    <h2>${story.title}</h2>
                    <h3 style="color: var(--text-color); font-weight: bold;">${story.subtitle}</h3>
                    ${story.content.map(p => `<p>${p}</p>`).join('')}
                </div>
            `;
        }
    });

    const commitment = document.getElementById('impact-commitment');
    if (commitment) {
        commitment.innerHTML = `
            <h2>${data.commitment.title}</h2>
            <p style="margin: 0 auto; max-width: 800px;">${data.commitment.content}</p>
            <p style="font-weight: bold; margin-top: 2rem; color: var(--primary-color);">${data.commitment.tagline}</p>
            <a href="${data.commitment.buttonLink}" class="btn" style="margin-top: 1rem;">${data.commitment.buttonText}</a>
        `;
    }
}

function renderPortfolioContent(data) {
    const header = document.getElementById('portfolio-header');
    if (header) header.innerHTML = `<h2>${data.header.title}</h2><p style="margin: 0 auto;">${data.header.subtitle}</p>`;

    const list = document.getElementById('portfolio-list');
    if (list) {
        if (data.items && data.items.length > 0) {
            list.innerHTML = '';
            data.items.forEach(item => {
                const div = document.createElement('div');
                div.className = 'card fade-in';

                let galleryHTML = '';
                if (item.gallery && item.gallery.length > 0) {
                    galleryHTML = '<div class="gallery-slider" style="display: flex; overflow-x: auto; gap: 0.5rem; margin-top: 1rem; padding-bottom: 0.5rem;">';
                    item.gallery.forEach(g => {
                        if (g.image) {
                            galleryHTML += `<img src="${g.image}" alt="Gallery image" style="height: 100px; width: auto; border-radius: 4px; flex-shrink: 0;">`;
                        }
                    });
                    galleryHTML += '</div>';
                }

                div.innerHTML = `
                    <img src="${item.image}" alt="${item.title}" style="width:100%; height:auto; border-radius:8px; margin-bottom:1rem;">
                    <h3>${item.title}</h3>
                    <p><strong>Client:</strong> ${item.client}</p>
                    <p>${item.description}</p>
                    ${galleryHTML}
                `;
                list.appendChild(div);
            });
        } else {
            list.innerHTML = '<p>No portfolio items available at the moment.</p>';
        }
    }
}

function renderContactContent(data) {
    const header = document.getElementById('contact-header');
    if (header) header.innerHTML = `<h2>${data.header.title}</h2><p style="margin: 0 auto;">${data.header.subtitle}</p>`;

    const info = document.getElementById('contact-info');
    if (info) {
        // Keep social links intact
        const socialLinks = info.querySelector('.social-links');
        const socialHtml = socialLinks ? socialLinks.outerHTML : '';

        info.innerHTML = `
            <h3>Contact Information</h3>
            <p><strong>Email:</strong> ${data.info.email}</p>
            <p><strong>Phone:</strong> ${data.info.phone}</p>
            <h3>Office Hours</h3>
            <p>${data.info.officeHours}</p>
            <h3>Follow Our Journey</h3>
            <p>Connect with us on social media to see our latest projects and foundation updates.</p>
            ${socialHtml}
        `;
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
    } else if (currentPage === 'solutions.html') {
        fetchContent('solutions', renderSolutionsContent);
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
