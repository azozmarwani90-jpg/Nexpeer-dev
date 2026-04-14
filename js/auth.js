/* ============================================================
   NEXPEER — Auth System (Supabase ESM)
   ============================================================ */
import { supabase, rootPath, showToast, escapeHtml } from './supabase.js';

export const Auth = {
  _user: null,      // Supabase auth user object
  _profile: null,   // users table profile row

  /* ── Initialize: restore session + subscribe to changes ── */
  async init() {
    // Inject modal immediately so it is ready before any auth check runs.
    this._injectModal();

    // Wire navbar immediately (while _user/_profile are still null = guest state)
    // so the login button is clickable the instant the page loads, before any
    // async getSession() / _fetchProfile() calls complete.
    this._updateNavbar();

    // Step 1: Load the existing session synchronously via getSession().
    // This always resolves and never hangs — safe as the primary init path.
    try {
      const { data: { session } } = await supabase.auth.getSession();
      console.log('Auth.init: getSession resolved, user =', session?.user?.email ?? 'none');
      if (session?.user) {
        this._user    = session.user;
        this._profile = await this._fetchProfile(session.user.id);
      }
    } catch (err) {
      console.error('Auth.init: getSession failed:', err);
    }

    // Step 2: Attach onAuthStateChange as a non-blocking reactive listener.
    // It is NOT awaited — it never blocks init() or any downstream code.
    supabase.auth.onAuthStateChange(async (event, session) => {
      console.log('Auth: onAuthStateChange →', event, session?.user?.email ?? 'signed out');
      console.log('Session:', session);
      if (session?.user) {
        this._user    = session.user;
        this._profile = await this._fetchProfile(session.user.id);
        // Close the modal whenever a valid session is confirmed (e.g. after
        // signInWithPassword fires SIGNED_IN) without needing a page reload.
        if (event === 'SIGNED_IN') AuthModal.close();
      } else {
        this._user    = null;
        this._profile = null;
      }
      this._updateNavbar();
    });

    // Step 3: Sync navbar with whatever session state was restored above.
    this._updateNavbar();

    return this._profile;
  },

  async _fetchProfile(uid) {
    try {
      const BASE = 'https://mvxaocebjvrlszcevqir.supabase.co';
      const ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im12eGFvY2VianZybHN6Y2V2cWlyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU4MTYxNDksImV4cCI6MjA5MTM5MjE0OX0.XnI_C6CqYms2kbxo-63qLAyWutwf97wCgaxEQnvwiS4';
      const tokenKey = Object.keys(localStorage).find(k => k.includes('auth-token'));
      const tokenRaw = tokenKey ? localStorage.getItem(tokenKey) : null;
      const accessToken = tokenRaw ? JSON.parse(tokenRaw)?.access_token : null;
      if (!accessToken) { console.error('_fetchProfile: no access token'); return null; }

      const res = await fetch(
        `${BASE}/rest/v1/users?id=eq.${encodeURIComponent(uid)}&select=id,role,name,email,avatar_url,about,rating,sales_count,created_at&limit=1`,
        { headers: { 'apikey': ANON, 'Authorization': `Bearer ${accessToken}` } }
      );
      if (!res.ok) { console.error('_fetchProfile failed:', res.status, await res.text()); return null; }
      const rows = await res.json();
      console.log('_fetchProfile result:', rows?.[0]);
      return rows?.[0] || null;
    } catch (err) {
      console.error('_fetchProfile exception:', err);
      return null;
    }
  },

  getProfile()  { return this._profile; },
  getUser()     { return this._user; },
  isLoggedIn()  { return !!this._user; },
  isAdmin()     {
    // Primary: DB profile row. Fallback: JWT user_metadata (works even if public.users row is missing).
    return this._profile?.role === 'admin' || this._user?.user_metadata?.role === 'admin';
  },

  /* ── Sign Up ──────────────────────────────────────────── */
  async signup(email, password, name, location) {
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: { data: { name: name.trim(), location: location || '' } }
      });
      if (error) return { success: false, error: error.message };
      // Save profile row in a separate try/catch so a RLS or network failure
      // here never marks a successfully created auth account as failed.
      if (data.user) {
        try {
          await supabase.from('users').upsert({
            id:         data.user.id,
            email:      email.trim().toLowerCase(),
            name:       name.trim(),
            location:   location || '',
            role:       'user',
            avatar_url: ''
          }, { onConflict: 'id' });
        } catch (upsertErr) {
          console.error('Profile upsert failed (auth account was still created):', upsertErr);
        }
      }
      return { success: true, needsConfirmation: !data.session };
    } catch (err) {
      console.error('REAL ERROR [Auth.signup]:', err);
      return { success: false, error: err.message || 'Signup failed. Please try again.' };
    }
  },

  /* ── Login ────────────────────────────────────────────── */
  async login(email, password) {
    console.log('Login: calling signInWithPassword for', email);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password
      });
      if (error) {
        console.error('Login error:', error.message);
        return { success: false, error: error.message };
      }
      console.log('Login: signInWithPassword OK — fetching profile');
      this._user = data.user;
      // .catch() here ensures a slow or failing DB read never blocks the login
      // success return. onAuthStateChange will also populate _profile reactively.
      this._profile = await this._fetchProfile(data.user.id).catch(err => {
        console.error('Profile fetch failed after login (non-fatal):', err);
        return null;
      });
      this._updateNavbar();
      console.log('Login complete:', data.user.email);
      return { success: true, profile: this._profile };
    } catch (err) {
      console.error('Login network error:', err);
      return { success: false, error: err.message || 'Login failed. Please try again.' };
    }
  },

  /* ── Logout ───────────────────────────────────────────── */
  async logout() {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.error('REAL ERROR [Auth.logout]:', err);
    }
    this._user    = null;
    this._profile = null;
    window.location.href = rootPath('index.html');
  },

  /* ── Route Guards ─────────────────────────────────────── */
  requireAuth(redirectBack = false) {
    if (!this.isLoggedIn()) {
      AuthModal.open('login');
      return false;
    }
    return true;
  },

  requireAdmin() {
    if (!this.isLoggedIn()) {
      // Not logged in at all — go to homepage
      window.location.href = rootPath('index.html');
      return false;
    }
    if (!this.isAdmin()) {
      // Logged in but not admin — show message and go home
      showToast('Admin access required.', 'error');
      window.location.href = rootPath('index.html');
      return false;
    }
    return true;
  },

  /* ── Navbar ───────────────────────────────────────────── */
  _updateNavbar() {
    // One-time injection: add a "Sign out" button to every desktop navbar-actions
    // so logged-in users always have a visible logout option without editing HTML.
    document.querySelectorAll('.navbar-actions').forEach(actions => {
      if (actions.querySelector('[data-injected-logout]')) return;
      const btn = document.createElement('a');
      btn.href = '#';
      btn.className = 'btn btn-ghost btn-sm';
      btn.setAttribute('data-logout', '');
      btn.setAttribute('data-login-only', '');
      btn.setAttribute('data-injected-logout', '');
      btn.style.display = 'none';
      btn.textContent = 'Sign out';
      const mobileBtn = actions.querySelector('.mobile-menu-btn');
      if (mobileBtn) actions.insertBefore(btn, mobileBtn);
      else actions.appendChild(btn);
    });

    const p        = this._profile;
    const loggedIn = this.isLoggedIn();  // !!this._user
    // Use profile data when available; fall back to auth user_metadata (set
    // at signup) so the navbar shows the real name even if the DB row is
    // unavailable (e.g. RLS policy not yet configured).
    const meta     = this._user?.user_metadata;
    const dispName = p?.name || meta?.name || this._user?.email || 'Guest';
    const dispAvatar = p?.avatar_url || '';

    document.querySelectorAll('[data-auth-avatar]').forEach(el => {
      el.src = dispAvatar || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(dispName)}`;
      el.alt = dispName;
    });
    document.querySelectorAll('[data-auth-name]').forEach(el => {
      el.textContent = loggedIn ? dispName.split(' ')[0] : 'Login';
    });
    document.querySelectorAll('[data-logout]').forEach(btn => {
      btn.style.display = loggedIn ? '' : 'none';
      btn.onclick = e => { e.preventDefault(); Auth.logout(); };
    });
    document.querySelectorAll('[data-login-only]').forEach(el => {
      el.style.display = loggedIn ? '' : 'none';
    });
    document.querySelectorAll('[data-guest-only]').forEach(el => {
      el.style.display = loggedIn ? 'none' : '';
    });
    document.querySelectorAll('[data-admin-only]').forEach(el => {
      el.style.display = this.isAdmin() ? '' : 'none';
    });

    // Route to profile when logged in, open login modal when not.
    document.querySelectorAll('.user-avatar-btn').forEach(btn => {
      if (loggedIn) {
        btn.href = rootPath('user/index.html');
        btn.onclick = null;
      } else {
        btn.href = '#';
        btn.onclick = e => { e.preventDefault(); AuthModal.open('login'); };
      }
    });
  },

  /* ── Inject Auth Modal into DOM ───────────────────────── */
  _injectModal() {
    if (document.getElementById('auth-modal')) return;
    const cities = ['Riyadh','Jeddah','Makkah','Madinah','Dammam','Khobar','Tabuk','Abha','Yanbu','Taif'];
    const modal = document.createElement('div');
    modal.id = 'auth-modal';
    modal.className = 'auth-modal-overlay';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Authentication');
    modal.innerHTML = `
      <div class="auth-modal-card" id="auth-modal-card">
        <button class="auth-modal-close" id="auth-modal-close" aria-label="Close">
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>

        <!-- LOGIN PANEL -->
        <div id="auth-panel-login">
          <div class="auth-modal-logo">
            <div class="navbar-logo-icon" style="width:40px;height:40px;font-size:18px">N</div>
          </div>
          <h2 class="auth-modal-title">Welcome back</h2>
          <p class="auth-modal-sub">Sign in to your Nexpeer account</p>
          <div id="login-error" class="auth-error" style="display:none"></div>
          <form id="login-form" novalidate>
            <div class="form-group">
              <label class="form-label" for="login-email">Email address</label>
              <input class="form-input" type="email" id="login-email" placeholder="you@example.com" required autocomplete="email">
            </div>
            <div class="form-group">
              <label class="form-label" for="login-password">Password</label>
              <input class="form-input" type="password" id="login-password" placeholder="Your password" required autocomplete="current-password">
            </div>
            <button class="btn btn-primary w-full mt-4" type="submit" id="login-btn">Sign In</button>
          </form>
          <p class="auth-modal-switch">
            Don't have an account?
            <button class="auth-switch-btn" id="go-signup">Create one</button>
          </p>
        </div>

        <!-- SIGNUP PANEL -->
        <div id="auth-panel-signup" style="display:none">
          <div class="auth-modal-logo">
            <div class="navbar-logo-icon" style="width:40px;height:40px;font-size:18px">N</div>
          </div>
          <h2 class="auth-modal-title">Create account</h2>
          <p class="auth-modal-sub">Join thousands of buyers and sellers</p>
          <div id="signup-error" class="auth-error" style="display:none"></div>
          <div id="signup-success" class="auth-success" style="display:none"></div>
          <form id="signup-form" novalidate>
            <div class="form-group">
              <label class="form-label" for="signup-name">Full Name</label>
              <input class="form-input" type="text" id="signup-name" placeholder="Khalid Al-Rashidi" required autocomplete="name">
            </div>
            <div class="form-group">
              <label class="form-label" for="signup-email">Email address</label>
              <input class="form-input" type="email" id="signup-email" placeholder="you@example.com" required autocomplete="email">
            </div>
            <div class="form-group">
              <label class="form-label" for="signup-password">Password</label>
              <input class="form-input" type="password" id="signup-password" placeholder="At least 6 characters" required autocomplete="new-password" minlength="6">
            </div>
            <div class="form-group">
              <label class="form-label" for="signup-location">City</label>
              <select class="form-input" id="signup-location">
                <option value="">Select your city</option>
                ${cities.map(c => `<option value="${c}">${c}</option>`).join('')}
              </select>
            </div>
            <button class="btn btn-primary w-full mt-4" type="submit" id="signup-btn">Create Account</button>
          </form>
          <p class="auth-modal-switch">
            Already have an account?
            <button class="auth-switch-btn" id="go-login">Sign In</button>
          </p>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    // Close handlers
    document.getElementById('auth-modal-close').onclick = () => AuthModal.close();
    modal.addEventListener('click', e => { if (e.target === modal) AuthModal.close(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') AuthModal.close(); });

    // Switch between panels
    document.getElementById('go-signup').onclick = () => AuthModal.open('signup');
    document.getElementById('go-login').onclick  = () => AuthModal.open('login');

    // Login form
    let _loginInFlight = false;  // duplicate-submission guard
    document.getElementById('login-form').addEventListener('submit', async e => {
      e.preventDefault();
      if (_loginInFlight) return;  // ignore double-click / double-submit
      _loginInFlight = true;

      const btn   = document.getElementById('login-btn');
      const email = document.getElementById('login-email').value.trim();
      const pass  = document.getElementById('login-password').value;
      const errEl = document.getElementById('login-error');

      btn.disabled = true;
      btn.textContent = 'Signing in…';
      errEl.style.display = 'none';

      try {
        console.log('Login started');
        console.log('Email:', email);

        const timeout = new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Request timed out. Check your connection and try again.')), 10000)
        );
        const res = await Promise.race([Auth.login(email, pass), timeout]);

        if (res.success) {
          console.log('Login successful — closing modal');
          AuthModal.close();
          showToast('Welcome back, ' + (res.profile?.name?.split(' ')[0] || 'there') + '!', 'success');
          // onAuthStateChange (SIGNED_IN) has already updated _user, _profile, and navbar.
        } else {
          console.error('Login failed:', res.error);
          errEl.textContent = res.error || 'Login failed. Please try again.';
          errEl.style.display = 'block';
        }
      } catch (err) {
        console.error('Login error:', err);
        errEl.textContent = err.message || 'An unexpected error occurred. Please try again.';
        errEl.style.display = 'block';
      } finally {
        // Always reset — no page reload means the button must always be re-enabled.
        _loginInFlight = false;
        btn.disabled = false;
        btn.textContent = 'Sign In';
      }
    });

    // Signup form
    let _signupInFlight = false;  // duplicate-submission guard
    document.getElementById('signup-form').addEventListener('submit', async e => {
      e.preventDefault();
      if (_signupInFlight) return;
      _signupInFlight = true;

      const btn      = document.getElementById('signup-btn');
      const name     = document.getElementById('signup-name').value.trim();
      const email    = document.getElementById('signup-email').value.trim();
      const pass     = document.getElementById('signup-password').value;
      const location = document.getElementById('signup-location').value;
      const errEl    = document.getElementById('signup-error');
      const sucEl    = document.getElementById('signup-success');

      btn.disabled = true;
      btn.textContent = 'Creating account…';
      errEl.style.display = 'none';
      sucEl.style.display = 'none';

      try {
        const timeout = new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Request timed out. Check your connection and try again.')), 10000)
        );
        const res = await Promise.race([Auth.signup(email, pass, name, location), timeout]);

        if (res.success) {
          if (res.needsConfirmation) {
            sucEl.textContent = '✓ Account created! Check your email to confirm then sign in.';
            sucEl.style.display = 'block';
          } else {
            AuthModal.close();
            showToast('Account created! Welcome, ' + name.split(' ')[0] + '!', 'success');
            // onAuthStateChange will fire SIGNED_IN and update the navbar.
          }
        } else {
          errEl.textContent = res.error || 'Signup failed. Please try again.';
          errEl.style.display = 'block';
        }
      } catch (err) {
        console.error('Signup error:', err);
        errEl.textContent = err.message || 'An unexpected error occurred. Please try again.';
        errEl.style.display = 'block';
      } finally {
        // Always reset — no page reload means the button must always be re-enabled.
        _signupInFlight = false;
        btn.disabled = false;
        btn.textContent = 'Create Account';
      }
    });
  }
};

/* ── Auth Modal Controller ────────────────────────────────── */
export const AuthModal = {
  open(panel = 'login') {
    // Never open the modal when a valid session exists.
    if (Auth.isLoggedIn()) return;
    const m = document.getElementById('auth-modal');
    if (!m) return;
    document.getElementById('auth-panel-login').style.display  = panel === 'login'  ? '' : 'none';
    document.getElementById('auth-panel-signup').style.display = panel === 'signup' ? '' : 'none';
    document.getElementById('login-error').style.display   = 'none';
    document.getElementById('signup-error').style.display  = 'none';
    document.getElementById('signup-success').style.display = 'none';
    m.classList.add('open');
    const first = m.querySelector('input');
    if (first) setTimeout(() => first.focus(), 100);
  },
  close() {
    const m = document.getElementById('auth-modal');
    if (m) m.classList.remove('open');
  }
};
