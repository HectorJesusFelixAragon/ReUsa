/**
 * ReUsa Auth + perfiles + planes (localStorage / demo escolar).
 * Producción recomendada: Supabase Auth + tabla profiles + Stripe/Mercado Pago.
 */
(function (global) {
    const USERS_KEY = 'reusa_users_v1';
    const SESSION_KEY = 'reusa_session_v1';

    const PLANS = {
        free: { id: 'free', name: 'Gratis', price: 0, maxListings: 4, label: 'Hasta 4 anuncios activos' },
        plus: { id: 'plus', name: 'Plus', price: 49, maxListings: 8, label: 'Hasta 8 anuncios activos · $49 MXN/mes' },
        pro: { id: 'pro', name: 'Pro', price: 99, maxListings: 999, label: 'Anuncios ilimitados · $99 MXN/mes' }
    };

    function loadUsers() {
        try { return JSON.parse(localStorage.getItem(USERS_KEY) || '[]'); }
        catch (e) { return []; }
    }
    function saveUsers(users) {
        localStorage.setItem(USERS_KEY, JSON.stringify(users));
    }

    async function hashPass(pass, salt) {
        const data = new TextEncoder().encode(salt + '::' + pass);
        // crypto.subtle solo en contexto seguro (https/localhost); si falla, usamos fallback
        try {
            if (window.crypto && crypto.subtle) {
                const buf = await crypto.subtle.digest('SHA-256', data);
                return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
            }
        } catch (e) { /* file:// u otros contextos inseguros */ }
        let h = 2166136261;
        const s = String(salt) + '::' + String(pass);
        for (let i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return 'x' + (h >>> 0).toString(16);
    }

    function publicUser(u) {
        if (!u) return null;
        return {
            id: u.id,
            name: u.name,
            email: u.email,
            avatar: u.avatar || null,
            bio: u.bio || '',
            zone: u.zone || '',
            plan: u.plan || 'free',
            planUntil: u.planUntil || null,
            ratingSum: u.ratingSum || 0,
            ratingCount: u.ratingCount || 0,
            created: u.created
        };
    }

    function getSession() {
        try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); }
        catch (e) { return null; }
    }

    function setSessionFromUser(user) {
        if (!user) {
            localStorage.removeItem(SESSION_KEY);
            return;
        }
        localStorage.setItem(SESSION_KEY, JSON.stringify(publicUser(user)));
    }

    function findUserById(id) {
        return loadUsers().find(u => u.id === id) || null;
    }

    function findUserByEmail(email) {
        email = (email || '').trim().toLowerCase();
        return loadUsers().find(u => u.email === email) || null;
    }

    function refreshSession() {
        const s = getSession();
        if (!s) return null;
        const full = findUserById(s.id);
        if (!full) {
            localStorage.removeItem(SESSION_KEY);
            return null;
        }
        // caducar plan
        if (full.plan !== 'free' && full.planUntil && Date.now() > full.planUntil) {
            full.plan = 'free';
            full.planUntil = null;
            const users = loadUsers();
            const i = users.findIndex(u => u.id === full.id);
            if (i >= 0) { users[i] = full; saveUsers(users); }
        }
        setSessionFromUser(full);
        return publicUser(full);
    }

    async function register({ name, email, password }) {
        name = (name || '').trim();
        email = (email || '').trim().toLowerCase();
        if (name.length < 2) throw new Error('Escribe tu nombre.');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Correo no válido.');
        if ((password || '').length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres.');
        const users = loadUsers();
        if (users.some(u => u.email === email)) throw new Error('Ya existe una cuenta con ese correo.');
        const salt = Math.random().toString(36).slice(2) + Date.now();
        const passHash = await hashPass(password, salt);
        const user = {
            id: 'u-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
            name, email, salt, passHash,
            avatar: null, bio: '', zone: '',
            plan: 'free', planUntil: null,
            ratingSum: 0, ratingCount: 0,
            created: Date.now()
        };
        users.push(user);
        saveUsers(users);
        setSessionFromUser(user);
        return publicUser(user);
    }

    async function login(email, password) {
        const user = findUserByEmail(email);
        if (!user) throw new Error('Correo o contraseña incorrectos.');
        const passHash = await hashPass(password, user.salt);
        if (passHash !== user.passHash) throw new Error('Correo o contraseña incorrectos.');
        setSessionFromUser(user);
        return refreshSession();
    }

    function logout() { setSessionFromUser(null); }

    function currentUser() { return refreshSession(); }

    function updateProfile(patch) {
        const s = getSession();
        if (!s) throw new Error('Inicia sesión.');
        const users = loadUsers();
        const i = users.findIndex(u => u.id === s.id);
        if (i < 0) throw new Error('Usuario no encontrado.');
        const allowed = ['name', 'bio', 'zone', 'avatar'];
        allowed.forEach(k => {
            if (patch[k] !== undefined) users[i][k] = patch[k];
        });
        saveUsers(users);
        setSessionFromUser(users[i]);
        return publicUser(users[i]);
    }

    function getPlanInfo(planId) {
        return PLANS[planId] || PLANS.free;
    }

    function activePlan(user) {
        if (!user) return PLANS.free;
        if (user.plan !== 'free' && user.planUntil && Date.now() > user.planUntil) return PLANS.free;
        return getPlanInfo(user.plan || 'free');
    }

    /** Simulación de pago (demo). En producción: Mercado Pago Preference + webhook. */
    function activatePlan(planId) {
        const s = getSession();
        if (!s) throw new Error('Inicia sesión.');
        if (!PLANS[planId] || planId === 'free') throw new Error('Plan no válido.');
        const users = loadUsers();
        const i = users.findIndex(u => u.id === s.id);
        if (i < 0) throw new Error('Usuario no encontrado.');
        users[i].plan = planId;
        users[i].planUntil = Date.now() + 30 * 86400000; // 30 días demo
        saveUsers(users);
        setSessionFromUser(users[i]);
        return publicUser(users[i]);
    }

    function addRatingToUser(userId, stars) {
        const users = loadUsers();
        const i = users.findIndex(u => u.id === userId);
        if (i < 0) return null;
        users[i].ratingSum = (users[i].ratingSum || 0) + stars;
        users[i].ratingCount = (users[i].ratingCount || 0) + 1;
        saveUsers(users);
        const s = getSession();
        if (s && s.id === userId) setSessionFromUser(users[i]);
        return publicUser(users[i]);
    }

    function avgRating(user) {
        if (!user || !user.ratingCount) return null;
        return user.ratingSum / user.ratingCount;
    }

    global.ReusaAuth = {
        PLANS,
        register,
        login,
        logout,
        currentUser,
        updateProfile,
        getPlanInfo,
        activePlan,
        activatePlan,
        findUserById,
        publicUser,
        addRatingToUser,
        avgRating
    };
})(window);
