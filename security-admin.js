(() => {
  'use strict';

  const core = window.TimelessCore;
  if (!core) {
    console.error('TimelessCore no está cargado antes de security-admin.js.');
    return;
  }

  const IDLE_MS = 30 * 60 * 1000;
  const ACTIVITY_KEY = 'timeless_admin_last_activity';

  const db = core.getSupabaseClient({ auth: { persistSession: true } });
  const $ = (id) => document.getElementById(id);

  const authLocks = core.createLockManager();
  let factorId = null;
  let idleTimer = null;
  let loggingOut = false;

  function ensureStyles() {
    if ($('security-gate-styles')) return;
    const style = document.createElement('style');
    style.id = 'security-gate-styles';
    style.textContent = `
      #security-gate {
        position: fixed;
        inset: 0;
        z-index: 9999;
        background: #fffaf4;
        display: grid;
        place-items: center;
        padding: 20px;
      }
      #security-gate.hidden {
        display: none !important;
      }
      .security-card {
        width: min(470px, 100%);
        background: #fff;
        border-radius: 22px;
        padding: 24px;
        box-shadow: 0 24px 80px rgba(0, 0, 0, 0.28);
      }
      .security-card h2 {
        margin: 0 0 8px;
      }
      .security-card p {
        color: #666;
        line-height: 1.55;
      }
      .security-card img {
        display: block;
        max-width: 220px;
        width: 100%;
        margin: 16px auto;
        border: 1px solid #e6e0da;
        border-radius: 14px;
        padding: 10px;
        background: #fff;
      }
      .security-secret {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        word-break: break-all;
        background: #f6f3ef;
        border-radius: 10px;
        padding: 10px;
        margin: 10px 0;
        font-size: 12px;
        user-select: all;
      }
      .security-actions {
        display: flex;
        gap: 10px;
        margin-top: 14px;
      }
      .security-actions button {
        flex: 1;
      }
      .security-code {
        width: 100%;
        font-size: 24px;
        letter-spacing: 0.25em;
        text-align: center;
        border: 1px solid #ddd;
        border-radius: 12px;
        padding: 12px;
      }
      .security-error {
        margin-top: 10px;
        padding: 10px 12px;
        border-radius: 10px;
        background: #fff1f1;
        color: #8f1e1e;
        font-size: 13px;
      }
      .security-note {
        font-size: 12px;
        color: #777;
      }
    `;
    document.head.appendChild(style);
  }

  function ensureGate() {
    let el = $('security-gate');
    if (el) return el;

    el = document.createElement('div');
    el.id = 'security-gate';
    el.className = 'hidden';
    el.innerHTML = `
      <div class="security-card" role="dialog" aria-modal="true" aria-labelledby="security-title">
        <h2 id="security-title">Verificación de seguridad</h2>
        <p id="security-copy">Preparando autenticación de dos factores...</p>
        <div id="security-qr"></div>
        <div id="security-secret-wrap" class="hidden">
          <div class="security-note">Si no puedes escanear el QR, ingresa esta clave manualmente en tu app autenticadora:</div>
          <div id="security-secret" class="security-secret"></div>
        </div>
        <div id="security-factor-wrap" class="field hidden"><label for="security-factor">Autenticador registrado</label><select id="security-factor"></select></div>
        <input id="security-code" class="security-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000">
        <div id="security-error" class="security-error hidden" role="alert"></div>
        <div class="security-actions">
          <button id="security-verify" type="button" class="btn primary">Verificar</button>
          <button id="security-logout" type="button" class="btn secondary">Cerrar sesión</button>
        </div>
        <p class="security-note">Puedes usar Google Authenticator, Microsoft Authenticator, 1Password u otra app TOTP compatible.</p>
      </div>
    `;

    document.body.appendChild(el);
    $('security-factor').addEventListener('change',()=>{
      if(authLocks.isBusy())return;
      factorId=$('security-factor').value;
      $('security-code').value='';
      showError();
    });
    $('security-verify').addEventListener('click', () => void verify());
    $('security-logout').addEventListener('click', () => void logout());
    $('security-code').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        void verify();
      }
    });
    return el;
  }

  function showError(msg = '') {
    const el = $('security-error');
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle('hidden', !msg);
  }

  function renderEnrollmentMaterial(factorData) {
    const qrCode = factorData?.totp?.qr_code || '';
    const secret = factorData?.totp?.secret || '';
    const qrBox = $('security-qr');
    const secretWrap = $('security-secret-wrap');
    const secretBox = $('security-secret');

    if (qrBox) {
      qrBox.innerHTML = '';
      if (qrCode) {
        const img = document.createElement('img');
        img.src = qrCode;
        img.alt = 'Código QR para activar MFA';
        qrBox.appendChild(img);
      }
    }

    if (secretBox && secretWrap) {
      secretBox.textContent = secret;
      secretWrap.classList.toggle('hidden', !secret);
    }
  }

  async function logout() {
    if (loggingOut) return;
    loggingOut = true;
    clearTimeout(idleTimer);
    window.TIMELESS_MFA_READY = false;
    try {
      localStorage.removeItem(ACTIVITY_KEY);
    } catch {}
    try {
      const {error}=await db.auth.signOut({scope:'local'});
      if(error)throw error;
      location.reload();
    } catch (err) {
      console.warn('Error al cerrar sesión', err);
      ensureStyles();const overlay=ensureGate();
      overlay.classList.remove('hidden');
      $('security-copy').textContent='No se pudo cerrar la sesión. Reintenta antes de continuar.';
      $('security-qr').replaceChildren();
      $('security-secret-wrap').classList.add('hidden');
      $('security-code').classList.add('hidden');
      $('security-verify').classList.add('hidden');
      showError('Cierre de sesión no confirmado.');
      loggingOut=false;
    }
  }

  function getLastActivity() {
    try {
      const raw = Number(localStorage.getItem(ACTIVITY_KEY) || 0);
      return Number.isFinite(raw) && raw > 0 ? raw : 0;
    } catch {
      return 0;
    }
  }

  function scheduleIdle() {
    clearTimeout(idleTimer);
    if (!window.TIMELESS_MFA_READY || loggingOut) return;
    const last = getLastActivity() || Date.now();
    const elapsed = Date.now() - last;

    if (elapsed >= IDLE_MS) {
      void logout();
      return;
    }

    const remaining = Math.max(0, IDLE_MS - elapsed);
    idleTimer = setTimeout(async () => {
      try {
        const { data: { session } } = await db.auth.getSession();
        if (session && getLastActivity() && (Date.now() - getLastActivity() >= IDLE_MS)) {
          await logout();
        } else if (session) {
          scheduleIdle();
        }
      } catch {
        await logout();
      }
    }, remaining);
  }

  function markActivity() {
    if (loggingOut || !window.TIMELESS_MFA_READY) return;
    const last = getLastActivity();
    if (last && (Date.now() - last >= IDLE_MS)) {
      void logout();
      return;
    }
    try {
      localStorage.setItem(ACTIVITY_KEY, String(Date.now()));
    } catch {}
    scheduleIdle();
  }

  function handleStorageSync(event) {
    if (loggingOut) return;
    if (event.key === ACTIVITY_KEY) {
      if (!event.newValue) {
        void logout();
        return;
      }
      const ts = Number(event.newValue);
      if (Number.isFinite(ts) && ts > 0) {
        if (Date.now() - ts >= IDLE_MS) {
          void logout();
        } else {
          scheduleIdle();
        }
      }
    }
  }

  function initIdleProtection() {
    ['pointerdown', 'keydown', 'touchstart'].forEach((ev) => {
      window.addEventListener(ev, markActivity, { passive: true });
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) scheduleIdle();
    });
    window.addEventListener('focus', scheduleIdle);
    window.addEventListener('pageshow', scheduleIdle);
    window.addEventListener('storage', handleStorageSync);
    markActivity();
  }

  async function setupEnrollment() {
    $('security-factor-wrap').classList.add('hidden');
    const { data: list, error: listErr } = await db.auth.mfa.listFactors();
    if (listErr) throw listErr;

    const existing = (list?.all || list?.totp || []).filter(f => f.factor_type === 'totp');
    const verified = existing.find((f) => f.status === 'verified');
    if (verified) {
      factorId = verified.id;
      return setupChallenge();
    }

    const unverified = existing.find(f => f.status === 'unverified');
    if (unverified) {
      // Si un factor previo no verificado ya no expone material TOTP, se re-inscribe limpiamente
      if (!unverified?.totp?.qr_code && !unverified?.totp?.secret && core.isValidUuid(unverified.id)) {
        throw new Error('Inscripción MFA incompleta. Usa el autenticador ya configurado o solicita recuperación segura del factor.');
      } else {
        factorId = unverified.id;
        $('security-copy').textContent = 'Completa la configuración del segundo factor. Escanea el código QR o usa la clave secreta y escribe el código de 6 dígitos.';
        renderEnrollmentMaterial(unverified);
        return;
      }
    }

    const { data, error } = await db.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'TIMELESS Admin'
    });
    if (error) throw error;

    factorId = data.id;
    $('security-copy').textContent = 'Configura el segundo factor. Escanea el código QR con tu aplicación autenticadora y luego escribe el código de 6 dígitos.';
    renderEnrollmentMaterial(data);
  }

  async function setupChallenge() {
    const { data: list, error: listErr } = await db.auth.mfa.listFactors();
    if (listErr) throw listErr;

    const factors = [...(list?.totp || [])].filter(f=>f.status==='verified');
    if (factors.length) {
      const select=$('security-factor');
      factorId=factors.some(f=>f.id===factorId)?factorId:factors[0].id;
      select.replaceChildren(...factors.map((f,i)=>{
        const option=document.createElement('option');
        option.value=f.id;
        option.textContent=(i+1)+'. '+(f.friendly_name||'Autenticador');
        return option;
      }));
      select.value=factorId;
      $('security-factor-wrap').classList.toggle('hidden',factors.length<2);
      $('security-copy').textContent = 'Tu cuenta está protegida con MFA. Escribe el código de 6 dígitos de tu aplicación autenticadora para continuar.';
      $('security-qr').innerHTML = '';
      $('security-secret-wrap').classList.add('hidden');
      return;
    }

    return setupEnrollment();
  }

  async function verify() {
    if (authLocks.owner() === 'mfa-verify') return;
    showError();

    const code = String($('security-code')?.value || '').replace(/\D/g, '');
    if (code.length !== 6) {
      return showError('Ingresa el código de 6 dígitos.');
    }
    if (!factorId) {
      return showError('No se encontró el factor de seguridad.');
    }

    const verifyBtn = $('security-verify');
    const selectedFactor=factorId;
    if (verifyBtn) verifyBtn.disabled = true;
    $('security-factor').disabled=true;

    try {
      await authLocks.run('mfa-verify', async () => {
        const { error } = await db.auth.mfa.challengeAndVerify({ factorId: selectedFactor, code });
        if (error) throw error;

        const { error: refreshError } = await db.auth.refreshSession();
        if (refreshError) throw refreshError;
        window.TIMELESS_MFA_READY = true;
        markActivity();
        location.reload();
      });
    } catch (err) {
      console.error(err);
      showError('Código inválido o vencido. Inténtalo nuevamente.');
    } finally {
      if ($('security-verify')) $('security-verify').disabled = false;
      $('security-factor').disabled=false;
    }
  }

  async function check() {
    if (authLocks.isBusy() || loggingOut) return;

    await authLocks.run('mfa-check', async () => {
      ensureStyles();
      const overlay = ensureGate();

      const { data: { session }, error: sessionError } = await db.auth.getSession();
      if (sessionError) throw sessionError;
      if (!session) {
        window.TIMELESS_MFA_READY = false;
        overlay.classList.add('hidden');
        return;
      }

      const { data: { user }, error: userError } = await db.auth.getUser();
      if (userError) throw userError;
      if (user?.app_metadata?.role !== 'admin') {
        window.TIMELESS_MFA_READY = false;
        overlay.classList.add('hidden');
        return;
      }

      const { data, error } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
      if (error) throw error;

      if (data?.currentLevel === 'aal2') {
        window.TIMELESS_MFA_READY = true;
        overlay.classList.add('hidden');
        if (!getLastActivity()) markActivity();
        else scheduleIdle();
        return;
      }

      window.TIMELESS_MFA_READY = false;
      overlay.classList.remove('hidden');

      if (data?.nextLevel === 'aal2') {
        await setupChallenge();
      } else {
        await setupEnrollment();
      }

      setTimeout(() => $('security-code')?.focus(), 50);
    });
  }

  async function safeCheck() {
    try {
      await check();
    } catch (err) {
      console.error(err);
      ensureStyles();
      const overlay = ensureGate();
      overlay.classList.remove('hidden');
      $('security-copy').textContent = 'No se pudo iniciar la verificación de dos factores.';
      showError(err?.message || 'Error de autenticación.');
    }
  }

  async function getAssuranceState() {
    const { data: { session }, error: sErr } = await db.auth.getSession();
    if (sErr) throw sErr;
    if (!session) {
      return { authenticated: false, isAdmin: false, currentLevel: null, user: null };
    }
    const { data: { user }, error: uErr } = await db.auth.getUser();
    if (uErr) throw uErr;
    const isAdmin = user?.app_metadata?.role === 'admin';
    const { data: aal, error: aErr } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aErr) throw aErr;
    return {
      authenticated: true,
      isAdmin,
      currentLevel: aal?.currentLevel || null,
      user
    };
  }

  async function requireAal2(message = 'Confirma el segundo factor de seguridad antes de continuar.') {
    const state = await getAssuranceState();
    if (!state.authenticated || !state.isAdmin) {
      throw new Error('Acceso no autorizado.');
    }
    if (state.currentLevel !== 'aal2') {
      throw new Error(message);
    }
    return state;
  }

  window.TimelessSecurity = Object.freeze({
    db,
    getAssuranceState,
    requireAal2,
    logout,
    refreshCheck: safeCheck
  });

  async function closeOtherSessions(){
    const button=$('security-close-others'),status=$('security-session-status');
    if(authLocks.isBusy()||loggingOut)return;
    if(!confirm('¿Cerrar las demás sesiones de esta cuenta? Esta sesión se mantendrá abierta.'))return;
    button.disabled=true;
    try{
      await authLocks.run('close-others',async()=>{
        await requireAal2();
        const {error}=await db.auth.signOut({scope:'others'});
        if(error)throw error;
        status.textContent='Se revocó la renovación de las otras sesiones. Sus accesos existentes caducarán al vencer sus tokens.';
      });
    }catch(error){
      console.error('Revocación de otras sesiones',error);
      status.textContent='No se pudo confirmar el cierre de otras sesiones. Intenta nuevamente.';
    }finally{button.disabled=false;}
  }
  function init() {
    $('security-close-others')?.addEventListener('click',()=>void closeOtherSessions());
    initIdleProtection();
    void safeCheck();

    db.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        setTimeout(() => void safeCheck(), 0);
      }
      if (event === 'SIGNED_OUT') {
        window.TIMELESS_MFA_READY = false;
        $('security-gate')?.classList.add('hidden');
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

