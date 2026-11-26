document.addEventListener('DOMContentLoaded', function () {
    const progress = document.getElementById('scrollProgress');
    if (progress) {
        window.addEventListener('scroll', () => {
            const h = document.documentElement;
            const scrolled = (h.scrollTop / (h.scrollHeight - h.clientHeight)) * 100;
            progress.style.width = scrolled + '%';
        }, { passive: true });
    }

    const header = document.querySelector('.main-header');
    if (header) {
        window.addEventListener('scroll', () => {
            header.classList.toggle('scrolled', window.scrollY > 30);
        }, { passive: true });
    }

    const mobileBtn = document.querySelector('.mobile-menu-btn');
    const navMenu = document.querySelector('.nav-menu');
    if (mobileBtn && navMenu) {
        mobileBtn.addEventListener('click', () => {
            navMenu.classList.toggle('active');
            mobileBtn.textContent = navMenu.classList.contains('active') ? '✕' : '☰';
        });
        navMenu.querySelectorAll('a').forEach(a => {
            a.addEventListener('click', () => {
                navMenu.classList.remove('active');
                mobileBtn.textContent = '☰';
            });
        });
    }

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('visible');
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.12, rootMargin: '0px 0px -60px 0px' });

    const animatedSelectors = [
        '.stat-card', '.solution-card', '.member-card',
        '.volunteer-card', '.branch-card', '.location-marker',
        '.references-list li', '.survey-question', '.plan-card', '.item-card'
    ];
    document.querySelectorAll(animatedSelectors.join(',')).forEach((el, i) => {
        el.classList.add('fade-up', `delay-${(i % 4) + 1}`);
        observer.observe(el);
    });

    const animateCounter = (el, target) => {
        const duration = 1800;
        const start = performance.now();
        const fmt = (n) => Math.floor(n).toLocaleString('es-MX');
        const step = (now) => {
            const p = Math.min((now - start) / duration, 1);
            const eased = 1 - Math.pow(1 - p, 3);
            el.textContent = fmt(target * eased);
            if (p < 1) requestAnimationFrame(step);
            else el.textContent = fmt(target);
        };
        requestAnimationFrame(step);
    };

    const statNumbers = document.querySelectorAll('.stat-number[data-target]');
    if (statNumbers.length) {
        const statsObs = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    animateCounter(entry.target, parseInt(entry.target.dataset.target));
                    statsObs.unobserve(entry.target);
                }
            });
        }, { threshold: 0.4 });
        statNumbers.forEach(el => statsObs.observe(el));
    }

    const chartCanvas = document.getElementById('residuosChart');
    if (chartCanvas && typeof Chart !== 'undefined') {
        new Chart(chartCanvas, {
            type: 'bar',
            data: {
                labels: ['Recolección mensual (t)', 'Recuperación estimada (t)', 'Mueble Viejo jun 2026 (t)'],
                datasets: [{
                    label: 'Toneladas',
                    data: [23000, 920, 9898],
                    backgroundColor: ['#0d9488', '#14b8a6', '#f43f5e'],
                    borderRadius: 10,
                    maxBarThickness: 64
                }]
            },
            options: {
                responsive: true,
                plugins: {
                    legend: { display: false },
                    title: { display: true, text: 'Magnitudes de referencia (toneladas)', font: { family: 'Outfit', size: 14 } }
                },
                scales: {
                    y: { beginAtZero: true, ticks: { callback: v => v.toLocaleString('es-MX') } }
                }
            }
        });
    }

    // Simple form validation
    document.querySelectorAll('form[data-validate]').forEach(form => {
        form.addEventListener('submit', e => {
            e.preventDefault();
            let ok = true;
            form.querySelectorAll('[required]').forEach(field => {
                if (!field.value.trim()) {
                    field.style.borderColor = '#f43f5e';
                    ok = false;
                } else {
                    field.style.borderColor = '';
                }
            });
            if (ok) {
                alert('¡Gracias! Tu envío se registró de forma demostrativa (localStorage). En producción se enviaría al servidor.');
                form.reset();
            }
        });
    });
});
