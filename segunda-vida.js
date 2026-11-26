(function () {
    const STORAGE_KEY = 'reusa_donaciones_v2';
    const REVIEWS_KEY = 'reusa_reviews_v1';
    const EXPIRE_DAYS = 30;

    const DEMO = [
        { id: 'demo-1', title: 'Sofá de 2 plazas gris', category: 'sala', condition: 'bueno', zone: 'Centro Histórico', name: 'María L.', contact: '686-123-4567', desc: 'Tela resistente, sin manchas graves.', image: null, emoji: '🛋️', status: 'disponible', userId: null, created: Date.now() - 86400000 * 2 },
        { id: 'demo-2', title: '4 sillas de madera', category: 'comedor', condition: 'regular', zone: 'Jardines del Valle', name: 'Carlos R.', contact: 'carlos.ejemplo@correo.com', desc: 'Necesitan lijado y barniz.', image: null, emoji: '🪑', status: 'disponible', userId: null, created: Date.now() - 86400000 * 5 },
        { id: 'demo-3', title: 'Escritorio con cajones', category: 'oficina', condition: 'bueno', zone: 'Los Álamos', name: 'Ana P.', contact: '686-987-6543', desc: 'Melamina blanca, 120 cm.', image: null, emoji: '🗄️', status: 'disponible', userId: null, created: Date.now() - 86400000 * 1 },
        { id: 'demo-4', title: 'Base de cama individual', category: 'dormitorio', condition: 'bueno', zone: 'Zona Industrial Sur', name: 'Luis M.', contact: '686-555-0199', desc: 'Estructura metálica. Solo base.', image: null, emoji: '🛏️', status: 'disponible', userId: null, created: Date.now() - 86400000 * 3 }
    ];

    const catLabel = { sala: 'Sala', comedor: 'Comedor', dormitorio: 'Dormitorio', oficina: 'Oficina', electrodomestico: 'Electrodoméstico', jardin: 'Jardín', otro: 'Otros' };
    const condLabel = { bueno: 'Buen estado', regular: 'Regular', reparar: 'Para reparar' };

    function loadItems() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed) && parsed.length) return purgeExpired(parsed);
            }
        } catch (e) {}
        const seeded = purgeExpired(DEMO.slice());
        localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
        return seeded;
    }
    function purgeExpired(list) {
        const limit = EXPIRE_DAYS * 86400000;
        const now = Date.now();
        const kept = list.filter(it => it.status !== 'eliminado' && !(it.created && now - it.created > limit));
        if (kept.length !== list.length) localStorage.setItem(STORAGE_KEY, JSON.stringify(kept));
        return kept;
    }
    function saveItems(list) { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); }

    function loadReviews() {
        try { return JSON.parse(localStorage.getItem(REVIEWS_KEY) || '[]'); } catch (e) { return []; }
    }
    function saveReviews(r) { localStorage.setItem(REVIEWS_KEY, JSON.stringify(r)); }

    let items = loadItems();
    let filterMine = false;

    const grid = document.getElementById('donationGrid');
    const emptyEl = document.getElementById('svEmpty');
    const countEl = document.getElementById('svCount');
    const searchEl = document.getElementById('svSearch');
    const filterCond = document.getElementById('svFilterCondition');
    const filterCat = document.getElementById('svFilterCategory');
    const filterStatus = document.getElementById('svFilterStatus');
    const publishModal = document.getElementById('publishModal');
    const detailModal = document.getElementById('detailModal');
    const loginModal = document.getElementById('loginModal');
    const registerModal = document.getElementById('registerModal');
    const plansModal = document.getElementById('plansModal');
    const profileModal = document.getElementById('profileModal');
    const publishForm = document.getElementById('publishForm');
    const photoInput = document.getElementById('itemPhoto');
    const photoPreview = document.getElementById('photoPreview');
    const photoPreviewWrap = document.getElementById('photoPreviewWrap');

    function user() { return ReusaAuth.currentUser(); }

    function activeCount(userId) {
        return items.filter(it => it.userId === userId && it.status === 'disponible').length;
    }

    function canPublish(u) {
        if (!u) return false;
        const plan = ReusaAuth.activePlan(u);
        return activeCount(u.id) < plan.maxListings;
    }

    function starsHtml(avg, count) {
        if (avg == null || !count) return '<span class="sv-hint">Sin calificaciones aún</span>';
        const full = Math.round(avg);
        let s = '';
        for (let i = 1; i <= 5; i++) s += i <= full ? '★' : '☆';
        return `<span class="sv-stars" title="${avg.toFixed(1)} de 5">${s}</span> <span class="sv-hint">(${count})</span>`;
    }

    function updateAuthUI() {
        const u = user();
        const status = document.getElementById('svAuthStatus');
        const show = (id, on) => { const el = document.getElementById(id); if (el) el.style.display = on ? '' : 'none'; };
        if (u) {
            const plan = ReusaAuth.activePlan(u);
            const used = activeCount(u.id);
            const lim = plan.maxListings >= 999 ? '∞' : plan.maxListings;
            status.innerHTML = `Hola, <strong>${escapeHtml(u.name)}</strong> · Plan <strong>${plan.name}</strong> (${used}/${lim} anuncios)`;
            show('btnShowLogin', false); show('btnShowRegister', false);
            show('btnLogout', true); show('btnMyPosts', true); show('btnMyProfile', true); show('btnPlans', true);
        } else {
            status.textContent = 'Invitado — crea una cuenta gratis para publicar (hasta 4 anuncios)';
            show('btnShowLogin', true); show('btnShowRegister', true);
            show('btnLogout', false); show('btnMyPosts', false); show('btnMyProfile', false); show('btnPlans', false);
            filterMine = false;
        }
    }

    function anyModalOpen() {
        return !!document.querySelector('.sv-modal.is-open');
    }
    function openModal(m) {
        if (!m) return;
        m.classList.add('is-open');
        m.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
    }
    function closeModal(m) {
        if (!m) return;
        m.classList.remove('is-open');
        m.setAttribute('aria-hidden', 'true');
        if (!anyModalOpen()) {
            document.body.style.overflow = '';
            document.documentElement.style.overflow = '';
        }
    }

    function requireLogin(fn) {
        if (user()) { fn(); return; }
        alert('Necesitas una cuenta gratis para continuar.');
        openModal(registerModal);
    }

    function filtered() {
        const q = (searchEl.value || '').toLowerCase().trim();
        const c = filterCond ? filterCond.value : '';
        const cat = filterCat ? filterCat.value : '';
        const st = filterStatus ? filterStatus.value : '';
        const u = user();
        return items.filter(it => {
            if (it.status === 'eliminado') return false;
            if (filterMine) {
                if (!u || it.userId !== u.id) return false;
            } else {
                if (!st && it.status !== 'disponible') return false;
                if (st === 'disponible' && it.status !== 'disponible') return false;
                if (st === 'entregado' && it.status !== 'entregado') return false;
            }
            if (c && it.condition !== c) return false;
            if (cat && it.category !== cat) return false;
            if (q) {
                const hay = (it.title + ' ' + it.zone + ' ' + (it.desc || '')).toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        }).sort((a, b) => (b.created || 0) - (a.created || 0));
    }

    function daysLeft(it) {
        if (!it.created) return EXPIRE_DAYS;
        return Math.max(0, EXPIRE_DAYS - Math.floor((Date.now() - it.created) / 86400000));
    }

    function escapeHtml(s) {
        return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function cardHTML(it) {
        const media = it.image
            ? `<div class="sv-card-img"><img src="${it.image}" alt="${escapeHtml(it.title)}"></div>`
            : `<div class="sv-card-img sv-card-emoji">${it.emoji || '📦'}</div>`;
        const badge = it.status === 'entregado'
            ? `<span class="donation-tag sv-tag-sold">Entregado</span>`
            : `<span class="donation-tag">${it.categoryCustom || catLabel[it.category] || 'Objeto'}</span>`;
        return `
            <article class="donation-card sv-card${it.status === 'entregado' ? ' sv-card-sold' : ''}" data-id="${it.id}" role="button" tabindex="0">
                ${media}
                <div class="sv-card-body">
                    <h4>${escapeHtml(it.title)}</h4>
                    <p class="donation-meta">${condLabel[it.condition] || it.condition} · ${escapeHtml(it.zone)}</p>
                    <p class="donation-desc">${escapeHtml((it.desc || '').slice(0, 90))}${(it.desc || '').length > 90 ? '…' : ''}</p>
                    ${badge}
                </div>
            </article>`;
    }

    function render() {
        const list = filtered();
        grid.innerHTML = list.map(cardHTML).join('');
        emptyEl.style.display = list.length ? 'none' : 'block';
        emptyEl.textContent = filterMine ? 'No tienes publicaciones aún.' : 'No hay publicaciones con esos filtros.';
        countEl.textContent = (filterMine ? 'Mis anuncios: ' : '') + (list.length === 1 ? '1 publicación' : list.length + ' publicaciones');
        grid.querySelectorAll('.sv-card').forEach(el => {
            el.addEventListener('click', () => openDetail(el.dataset.id));
            el.addEventListener('keydown', e => { if (e.key === 'Enter') openDetail(el.dataset.id); });
        });
        updateAuthUI();
    }

    function openDetail(id) {
        const it = items.find(x => x.id === id);
        if (!it || it.status === 'eliminado') return;
        const u = user();
        const isOwner = u && it.userId && it.userId === u.id;
        const owner = it.userId ? ReusaAuth.findUserById(it.userId) : null;
        const ownerPub = owner ? ReusaAuth.publicUser(owner) : null;
        const media = it.image
            ? `<img class="sv-detail-img" src="${it.image}" alt="${escapeHtml(it.title)}">`
            : `<div class="sv-detail-emoji">${it.emoji || '📦'}</div>`;

        const reviews = loadReviews().filter(r => r.itemId === it.id);
        const myReview = u ? reviews.find(r => r.fromUserId === u.id) : null;

        let ratingBlock = '';
        if (u && !isOwner && it.userId) {
            ratingBlock = `
                <div class="sv-owner-box">
                    <strong>Calificar esta experiencia / donante</strong>
                    <p class="sv-hint">Tu calificación afecta el perfil del donante.</p>
                    <div class="sv-owner-row">
                        <select id="rateStars" class="sv-select">
                            <option value="5">5 ★ Excelente</option>
                            <option value="4">4 ★ Bueno</option>
                            <option value="3">3 ★ Regular</option>
                            <option value="2">2 ★ Malo</option>
                            <option value="1">1 ★ Muy malo</option>
                        </select>
                        <button type="button" class="btn-primary sv-btn-sm" id="btnRate">${myReview ? 'Actualizar' : 'Enviar'} calificación</button>
                    </div>
                    <input type="text" id="rateComment" class="sv-search" style="margin-top:0.5rem;" placeholder="Comentario opcional" value="${myReview ? escapeHtml(myReview.comment || '') : ''}">
                    <p id="rateMsg" class="sv-owner-msg"></p>
                </div>`;
        }

        let ownerPanel = '';
        if (isOwner) {
            ownerPanel = `
                <div class="sv-owner-box">
                    <strong>Gestionar tu publicación</strong>
                    <div class="sv-owner-row" style="margin-top:0.75rem;">
                        ${it.status === 'disponible' ? '<button type="button" class="btn-primary sv-btn-sm" id="btnMarkSold">Marcar entregado</button>' : ''}
                        <button type="button" class="btn-secondary sv-btn-sm sv-btn-danger" id="btnDeletePost">Eliminar</button>
                    </div>
                </div>`;
        }

        const avatar = ownerPub && ownerPub.avatar
            ? `<img class="sv-avatar" src="${ownerPub.avatar}" alt="">`
            : `<div class="sv-avatar sv-avatar-ph">${(it.name || '?').charAt(0)}</div>`;

        document.getElementById('detailContent').innerHTML = `
            <div class="sv-detail-top">
                ${media}
                <div class="sv-detail-info">
                    <span class="donation-tag">${it.status === 'entregado' ? 'Entregado' : 'Disponible'}</span>
                    <span class="donation-tag" style="margin-left:0.35rem;">${it.categoryCustom || catLabel[it.category] || 'Objeto'}</span>
                    <h2>${escapeHtml(it.title)}</h2>
                    <p class="donation-meta">${condLabel[it.condition] || it.condition} · ${escapeHtml(it.zone)}</p>
                    <p class="sv-detail-desc">${escapeHtml(it.desc || 'Sin descripción.')}</p>
                    <p class="sv-hint">Caduca en ~${daysLeft(it)} día(s).</p>
                    ${it.status === 'disponible' ? `
                    <div class="sv-contact-box">
                        <strong>Contacto</strong>
                        <p>${escapeHtml(it.name)}</p>
                        <p class="sv-contact-line">${escapeHtml(it.contact)}</p>
                    </div>` : '<div class="sv-contact-box"><strong>Ya no disponible</strong></div>'}
                    ${ownerPub ? `
                    <button type="button" class="sv-profile-chip" id="btnViewOwner">
                        ${avatar}
                        <span>
                            <strong>${escapeHtml(ownerPub.name)}</strong><br>
                            ${starsHtml(ReusaAuth.avgRating(ownerPub), ownerPub.ratingCount)}
                        </span>
                    </button>` : ''}
                    ${ownerPanel}
                    ${ratingBlock}
                    ${reviews.length ? `<div class="sv-reviews"><strong>Calificaciones de este anuncio</strong>${reviews.map(r =>
                        `<div class="sv-review-item"><span class="sv-stars">${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)}</span> ${escapeHtml(r.comment || '')}</div>`
                    ).join('')}</div>` : ''}
                </div>
            </div>`;

        const related = items.filter(x => x.id !== id && x.status === 'disponible' && (x.category === it.category || x.zone === it.zone)).slice(0, 3);
        const relGrid = document.getElementById('relatedGrid');
        relGrid.innerHTML = related.length ? related.map(cardHTML).join('') : '<p class="sv-hint">No hay relacionadas.</p>';
        relGrid.querySelectorAll('.sv-card').forEach(el => el.addEventListener('click', () => openDetail(el.dataset.id)));

        const btnOwner = document.getElementById('btnViewOwner');
        if (btnOwner && ownerPub) btnOwner.addEventListener('click', () => openProfile(ownerPub.id));

        if (isOwner) {
            const btnSold = document.getElementById('btnMarkSold');
            if (btnSold) btnSold.addEventListener('click', () => {
                it.status = 'entregado';
                saveItems(items);
                render();
                openDetail(it.id);
            });
            document.getElementById('btnDeletePost').addEventListener('click', () => {
                if (!confirm('¿Eliminar publicación?')) return;
                items = items.filter(x => x.id !== it.id);
                saveItems(items);
                closeModal(detailModal);
                render();
            });
        }

        const btnRate = document.getElementById('btnRate');
        if (btnRate) {
            btnRate.addEventListener('click', () => {
                const stars = parseInt(document.getElementById('rateStars').value, 10);
                const comment = (document.getElementById('rateComment').value || '').trim();
                const msg = document.getElementById('rateMsg');
                let reviews = loadReviews();
                const prev = reviews.find(r => r.itemId === it.id && r.fromUserId === u.id);
                if (prev) {
                    // ajustar rating del perfil: restar anterior sumar nuevo
                    const full = ReusaAuth.findUserById(it.userId);
                    if (full) {
                        full.ratingSum = (full.ratingSum || 0) - prev.stars + stars;
                        const users = JSON.parse(localStorage.getItem('reusa_users_v1') || '[]');
                        const ix = users.findIndex(x => x.id === full.id);
                        if (ix >= 0) {
                            users[ix].ratingSum = full.ratingSum;
                            localStorage.setItem('reusa_users_v1', JSON.stringify(users));
                        }
                    }
                    prev.stars = stars;
                    prev.comment = comment;
                } else {
                    reviews.push({
                        id: 'rv-' + Date.now(),
                        itemId: it.id,
                        toUserId: it.userId,
                        fromUserId: u.id,
                        stars,
                        comment,
                        created: Date.now()
                    });
                    ReusaAuth.addRatingToUser(it.userId, stars);
                }
                saveReviews(reviews);
                msg.textContent = 'Calificación guardada. Gracias.';
                msg.className = 'sv-owner-msg sv-msg-ok';
                setTimeout(() => openDetail(it.id), 500);
            });
        }

        openModal(detailModal);
    }

    function openProfile(userId) {
        const full = ReusaAuth.findUserById(userId);
        if (!full) return;
        const pub = ReusaAuth.publicUser(full);
        const plan = ReusaAuth.activePlan(pub);
        const isMe = user() && user().id === userId;
        const avatar = pub.avatar
            ? `<img class="sv-avatar-lg" src="${pub.avatar}" alt="">`
            : `<div class="sv-avatar-lg sv-avatar-ph">${pub.name.charAt(0)}</div>`;

        let editForm = '';
        if (isMe) {
            editForm = `
                <hr style="margin:1.25rem 0;border:none;border-top:1px solid #e2e8f0;">
                <h3 style="font-size:1.05rem;margin-bottom:0.75rem;">Editar perfil</h3>
                <div class="form-group"><label>Nombre</label><input type="text" id="profName" value="${escapeHtml(pub.name)}"></div>
                <div class="form-group"><label>Zona / colonia</label><input type="text" id="profZone" value="${escapeHtml(pub.zone || '')}" placeholder="Ej. Centro"></div>
                <div class="form-group"><label>Bio</label><textarea id="profBio" rows="2">${escapeHtml(pub.bio || '')}</textarea></div>
                <div class="form-group"><label>Foto de perfil</label><input type="file" id="profAvatar" accept="image/*">
                <div id="profAvPrev" style="margin-top:0.5rem;"></div></div>
                <button type="button" class="btn-submit" id="btnSaveProf">Guardar perfil</button>
                <p id="profMsg" class="sv-owner-msg"></p>`;
        }

        document.getElementById('profileContent').innerHTML = `
            <div class="sv-profile-head">
                ${avatar}
                <div>
                    <h2 style="margin:0 0 0.25rem;">${escapeHtml(pub.name)}</h2>
                    <div>${starsHtml(ReusaAuth.avgRating(pub), pub.ratingCount)}</div>
                    <p class="sv-hint">${escapeHtml(pub.zone || 'Mexicali')} · Plan ${plan.name}</p>
                </div>
            </div>
            <p style="color:var(--ink-500);margin:1rem 0;">${escapeHtml(pub.bio || 'Sin biografía.')}</p>
            <p class="sv-hint">Anuncios activos: ${activeCount(userId)} / ${plan.maxListings >= 999 ? '∞' : plan.maxListings}</p>
            ${editForm}`;

        if (isMe) {
            let avatarData = pub.avatar;
            const avIn = document.getElementById('profAvatar');
            avIn.addEventListener('change', () => {
                const f = avIn.files && avIn.files[0];
                if (!f) return;
                if (f.size > 2 * 1024 * 1024) { alert('Máx 2 MB'); return; }
                const r = new FileReader();
                r.onload = () => {
                    avatarData = r.result;
                    document.getElementById('profAvPrev').innerHTML = `<img src="${avatarData}" alt="" style="width:72px;height:72px;border-radius:50%;object-fit:cover;">`;
                };
                r.readAsDataURL(f);
            });
            document.getElementById('btnSaveProf').addEventListener('click', () => {
                try {
                    ReusaAuth.updateProfile({
                        name: document.getElementById('profName').value.trim(),
                        zone: document.getElementById('profZone').value.trim(),
                        bio: document.getElementById('profBio').value.trim(),
                        avatar: avatarData
                    });
                    document.getElementById('profMsg').textContent = 'Perfil actualizado.';
                    document.getElementById('profMsg').className = 'sv-owner-msg sv-msg-ok';
                    updateAuthUI();
                    setTimeout(() => openProfile(userId), 400);
                } catch (e) {
                    document.getElementById('profMsg').textContent = e.message;
                    document.getElementById('profMsg').className = 'sv-owner-msg sv-msg-err';
                }
            });
        }
        openModal(profileModal);
    }

    function openPlans() {
        requireLogin(() => {
            const u = user();
            const grid = document.getElementById('plansGrid');
            const plans = ['free', 'plus', 'pro'];
            grid.innerHTML = plans.map(pid => {
                const p = ReusaAuth.PLANS[pid];
                const current = ReusaAuth.activePlan(u).id === pid;
                return `
                    <div class="sv-plan-card${current ? ' is-current' : ''}">
                        <h3>${p.name}</h3>
                        <p class="sv-plan-price">${p.price === 0 ? 'Gratis' : '$' + p.price + ' <small>MXN/mes</small>'}</p>
                        <p class="sv-hint">${p.label}</p>
                        ${current ? '<span class="donation-tag">Plan actual</span>' :
                            (pid === 'free' ? '' : `<button type="button" class="btn-primary sv-btn-sm btn-activate-plan" data-plan="${pid}">Activar (demo)</button>`)}
                    </div>`;
            }).join('');
            grid.querySelectorAll('.btn-activate-plan').forEach(btn => {
                btn.addEventListener('click', () => {
                    const plan = btn.dataset.plan;
                    const price = ReusaAuth.PLANS[plan].price;
                    if (!confirm('Simular pago de $' + price + ' MXN y activar plan ' + plan + ' por 30 días?\n\n(En producción aquí iría Mercado Pago.)')) return;
                    ReusaAuth.activatePlan(plan);
                    alert('Plan ' + ReusaAuth.PLANS[plan].name + ' activado (simulación).');
                    closeModal(plansModal);
                    updateAuthUI();
                });
            });
            openModal(plansModal);
        });
    }

    function openPublish() {
        requireLogin(() => {
            const u = user();
            if (!canPublish(u)) {
                alert('Llegaste al límite de anuncios de tu plan (' + ReusaAuth.activePlan(u).maxListings + '). Mejora tu plan o marca alguno como entregado/elimínalo.');
                openPlans();
                return;
            }
            const nameEl = document.getElementById('itemName');
            if (nameEl && u && !nameEl.value) nameEl.value = u.name;
            openModal(publishModal);
        });
    }

    ['btnOpenPublish', 'btnOpenPublish2'].forEach(id => {
        const b = document.getElementById(id);
        if (b) b.addEventListener('click', openPublish);
    });

    publishModal.querySelectorAll('[data-close]').forEach(el => el.addEventListener('click', () => closeModal(publishModal)));
    detailModal.querySelectorAll('[data-close-detail]').forEach(el => el.addEventListener('click', () => closeModal(detailModal)));
    if (plansModal) plansModal.querySelectorAll('[data-close-plans]').forEach(el => el.addEventListener('click', () => closeModal(plansModal)));
    if (profileModal) profileModal.querySelectorAll('[data-close-profile]').forEach(el => el.addEventListener('click', () => closeModal(profileModal)));

    document.getElementById('btnShowLogin').addEventListener('click', () => openModal(loginModal));
    document.getElementById('btnShowRegister').addEventListener('click', () => openModal(registerModal));
    document.getElementById('btnLogout').addEventListener('click', () => { ReusaAuth.logout(); filterMine = false; updateAuthUI(); render(); });
    document.getElementById('btnMyPosts').addEventListener('click', () => {
        filterMine = !filterMine;
        document.getElementById('btnMyPosts').textContent = filterMine ? 'Ver catálogo' : 'Mis publicaciones';
        render();
    });
    document.getElementById('btnMyProfile').addEventListener('click', () => { if (user()) openProfile(user().id); });
    document.getElementById('btnPlans').addEventListener('click', openPlans);

    loginModal.querySelectorAll('[data-close-login]').forEach(el => el.addEventListener('click', () => closeModal(loginModal)));
    registerModal.querySelectorAll('[data-close-register]').forEach(el => el.addEventListener('click', () => closeModal(registerModal)));
    document.getElementById('switchToRegister').addEventListener('click', () => { closeModal(loginModal); openModal(registerModal); });
    document.getElementById('switchToLogin').addEventListener('click', () => { closeModal(registerModal); openModal(loginModal); });

    document.getElementById('loginForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const err = document.getElementById('loginErr');
        err.textContent = '';
        try {
            await ReusaAuth.login(document.getElementById('loginEmail').value, document.getElementById('loginPass').value);
            closeModal(loginModal); updateAuthUI(); render();
        } catch (ex) { err.textContent = ex.message; }
    });
    document.getElementById('registerForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const err = document.getElementById('regErr');
        err.textContent = '';
        try {
            await ReusaAuth.register({
                name: document.getElementById('regName').value,
                email: document.getElementById('regEmail').value,
                password: document.getElementById('regPass').value
            });
            closeModal(registerModal); updateAuthUI(); render();
            alert('Cuenta creada. Plan Gratis: hasta 4 anuncios activos.');
        } catch (ex) { err.textContent = ex.message; }
    });

    photoInput.addEventListener('change', () => {
        const file = photoInput.files && photoInput.files[0];
        if (!file) { photoPreviewWrap.style.display = 'none'; return; }
        if (!file.type.startsWith('image/') || file.size > 4 * 1024 * 1024) {
            alert('Imagen válida, máx 4 MB'); photoInput.value = ''; return;
        }
        const reader = new FileReader();
        reader.onload = () => { photoPreview.src = reader.result; photoPreviewWrap.style.display = 'block'; };
        reader.readAsDataURL(file);
    });

    
    const catSel = document.getElementById('itemCategory');
    const catOther = document.getElementById('itemCategoryOther');
    if (catSel && catOther) {
        catSel.addEventListener('change', () => {
            const show = catSel.value === 'otro';
            catOther.style.display = show ? 'block' : 'none';
            catOther.required = show;
            if (!show) catOther.value = '';
        });
    }

    publishForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const u = user();
        if (!u) { openModal(loginModal); return; }
        if (!canPublish(u)) { openPlans(); return; }
        const title = document.getElementById('itemTitle').value.trim();
        let category = document.getElementById('itemCategory').value;
        const catOtherVal = (document.getElementById('itemCategoryOther') || {}).value || '';
        if (category === 'otro' && !catOtherVal.trim()) { alert('Especifica la categoría en Otros.'); return; }
        const categoryCustom = category === 'otro' ? catOtherVal.trim() : '';
        const condition = document.getElementById('itemCondition').value;
        const zone = document.getElementById('itemZone').value.trim();
        const name = document.getElementById('itemName').value.trim() || u.name;
        const contact = document.getElementById('itemContact').value.trim();
        const desc = document.getElementById('itemDesc').value.trim();
        const file = photoInput.files && photoInput.files[0];
        if (!title || !zone || !contact || !file) { alert('Completa los campos y la foto.'); return; }
        const reader = new FileReader();
        reader.onload = () => {
            const emojiMap = { sala: '🛋️', comedor: '🪑', dormitorio: '🛏️', oficina: '🗄️', electrodomestico: '📺', jardin: '🌳', otro: '📦' };
            items.unshift({
                id: 'user-' + Date.now(), title, category, categoryCustom, condition, zone, name, contact, desc,
                image: reader.result, emoji: emojiMap[category] || '📦',
                status: 'disponible', userId: u.id, created: Date.now()
            });
            saveItems(items);
            publishForm.reset();
            photoPreviewWrap.style.display = 'none';
            closeModal(publishModal);
            render();
            openDetail(items[0].id);
        };
        reader.readAsDataURL(file);
    });

    searchEl.addEventListener('input', render);
    if (filterCond) filterCond.addEventListener('change', render);
    if (filterCat) filterCat.addEventListener('change', render);
    if (filterStatus) filterStatus.addEventListener('change', render);

    // Cerrar modales con Escape
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        document.querySelectorAll('.sv-modal.is-open').forEach(m => closeModal(m));
    });

    updateAuthUI();
    render();
})();
