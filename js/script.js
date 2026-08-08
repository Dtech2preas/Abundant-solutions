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
