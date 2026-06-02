/* ══════════════════════════════════════════
   PETCEV · Clínica Veterinaria
   main.js  —  v2 (Auth + Roles + Citas)
   ══════════════════════════════════════════

   STORAGE SCHEME (educativo — NO usar en producción):
   • localStorage  → usuarios registrados (persisten entre sesiones)
   • sessionStorage → sesión activa (se borra al cerrar la pestaña)
   ══════════════════════════════════════════ */

// ╔══════════════════════════════════════════╗
// ║  1. CONSTANTES Y USUARIO ADMIN INICIAL   ║
// ╚══════════════════════════════════════════╝

const ADMIN_USER = {
  name:     'Administrador',
  email:    'admin',          // login con "admin" como email
  password: 'admin2026$',
  role:     'admin',
  createdAt: new Date().toISOString(),
};

// Clave donde guardamos el array de usuarios en localStorage
const LS_USERS_KEY = 'petcev_users';
const LS_CITAS_KEY = 'petcev_citas';
const SS_SESSION_KEY = 'petcev_session';

// ╔══════════════════════════════════════════╗
// ║  2. HELPERS DE STORAGE                   ║
// ╚══════════════════════════════════════════╝

function getUsers() {
  try { return JSON.parse(localStorage.getItem(LS_USERS_KEY)) || []; }
  catch { return []; }
}

function saveUsers(users) {
  localStorage.setItem(LS_USERS_KEY, JSON.stringify(users));
}

function getCitas() {
  try { return JSON.parse(localStorage.getItem(LS_CITAS_KEY)) || []; }
  catch { return []; }
}

function saveCitas(citas) {
  localStorage.setItem(LS_CITAS_KEY, JSON.stringify(citas));
}

function getSession() {
  try { return JSON.parse(sessionStorage.getItem(SS_SESSION_KEY)); }
  catch { return null; }
}

function saveSession(user) {
  // Nunca guardamos la contraseña en la sesión
  const { password, ...safe } = user;
  sessionStorage.setItem(SS_SESSION_KEY, JSON.stringify(safe));
}

function clearSession() {
  sessionStorage.removeItem(SS_SESSION_KEY);
}

// ╔══════════════════════════════════════════╗
// ║  3. TOAST                                ║
// ╚══════════════════════════════════════════╝

const toastEl = document.getElementById('toast');
let toastTimer;

function showToast(msg, type = 'success') {
  clearTimeout(toastTimer);
  toastEl.textContent = msg;
  toastEl.className = `toast toast--${type} show`;
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('show');
  }, 3000);
}

// ╔══════════════════════════════════════════╗
// ║  4. MODAL AUTH                           ║
// ╚══════════════════════════════════════════╝

const overlay   = document.getElementById('modalOverlay');
const modalClose = document.getElementById('modalClose');
const tabLogin   = document.getElementById('tabLogin');
const tabRegister = document.getElementById('tabRegister');
const modalBody  = document.getElementById('modalBody');

// ── Templates ──────────────────────────────

const loginForm = () => `
  <label for="email-login">Correo / usuario</label>
  <input type="text" id="email-login" placeholder="tu@correo.com o admin" autocomplete="username" />

  <label for="password-login">Contraseña</label>
  <input type="password" id="password-login" placeholder="••••••••" autocomplete="current-password" />

  <span class="form-error hidden" id="loginError"></span>
  <button class="btn btn--primary" id="submitLogin">Iniciar sesión</button>
  <p class="modal__divider">¿No tienes cuenta? <a href="#" id="switchToRegister">Regístrate gratis</a></p>
`;

const registerForm = () => `
  <label for="name-register">Nombre completo</label>
  <input type="text" id="name-register" placeholder="Tu nombre" autocomplete="name" />

  <label for="email-register">Correo electrónico</label>
  <input type="email" id="email-register" placeholder="tu@correo.com" autocomplete="email" />

  <label for="password-register">Contraseña</label>
  <input type="password" id="password-register" placeholder="Mínimo 8 caracteres" autocomplete="new-password" />

  <span class="form-error hidden" id="registerError"></span>
  <button class="btn btn--primary" id="submitRegister">Crear cuenta gratis</button>
  <p class="modal__divider">¿Ya tienes cuenta? <a href="#" id="switchToLogin">Inicia sesión</a></p>
`;

// ── Tab control ──────────────────────────────

function setActiveTab(tab) {
  if (tab === 'login') {
    tabLogin.classList.add('modal__tab--active');
    tabRegister.classList.remove('modal__tab--active');
    modalBody.innerHTML = loginForm();
  } else {
    tabRegister.classList.add('modal__tab--active');
    tabLogin.classList.remove('modal__tab--active');
    modalBody.innerHTML = registerForm();
  }
  bindModalActions();
}

// ── Bind form buttons after inject ──────────

function bindModalActions() {
  // Switch links
  const sw1 = document.getElementById('switchToRegister');
  const sw2 = document.getElementById('switchToLogin');
  if (sw1) sw1.addEventListener('click', (e) => { e.preventDefault(); setActiveTab('register'); });
  if (sw2) sw2.addEventListener('click', (e) => { e.preventDefault(); setActiveTab('login'); });

  // Submit login
  const submitLogin = document.getElementById('submitLogin');
  if (submitLogin) submitLogin.addEventListener('click', handleLogin);

  // Submit register
  const submitRegister = document.getElementById('submitRegister');
  if (submitRegister) submitRegister.addEventListener('click', handleRegister);

  // Enter key
  modalBody.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      submitLogin && submitLogin.click();
      submitRegister && submitRegister.click();
    }
  });
}

// ── Open / close ──────────────────────────────

function openModal(tab = 'login') {
  setActiveTab(tab);
  overlay.classList.add('is-open');
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  overlay.classList.remove('is-open');
  document.body.style.overflow = '';
}

overlay.addEventListener('click', (e) => { if (e.target === overlay) closeModal(); });
modalClose.addEventListener('click', closeModal);
tabLogin.addEventListener('click', () => setActiveTab('login'));
tabRegister.addEventListener('click', () => setActiveTab('register'));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

// ╔══════════════════════════════════════════╗
// ║  5. AUTH HANDLERS                        ║
// ╚══════════════════════════════════════════╝

function handleLogin() {
  const emailVal = document.getElementById('email-login').value.trim();
  const passVal  = document.getElementById('password-login').value;
  const errorEl  = document.getElementById('loginError');

  errorEl.classList.add('hidden');
  errorEl.textContent = '';

  if (!emailVal || !passVal) {
    showError(errorEl, 'Completa todos los campos.');
    return;
  }

  // ¿Es admin?
  if (emailVal === ADMIN_USER.email && passVal === ADMIN_USER.password) {
    saveSession(ADMIN_USER);
    closeModal();
    onLogin(ADMIN_USER);
    return;
  }

  // Buscar en usuarios registrados (por email)
  const users = getUsers();
  const found = users.find(u => u.email === emailVal && u.password === passVal);

  if (!found) {
    showError(errorEl, 'Correo o contraseña incorrectos.');
    return;
  }

  saveSession(found);
  closeModal();
  onLogin(found);
}

function handleRegister() {
  const nameVal  = document.getElementById('name-register').value.trim();
  const emailVal = document.getElementById('email-register').value.trim();
  const passVal  = document.getElementById('password-register').value;
  const errorEl  = document.getElementById('registerError');

  errorEl.classList.add('hidden');

  if (!nameVal || !emailVal || !passVal) {
    showError(errorEl, 'Completa todos los campos.'); return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
    showError(errorEl, 'Ingresa un correo válido.'); return;
  }
  if (passVal.length < 8) {
    showError(errorEl, 'La contraseña debe tener al menos 8 caracteres.'); return;
  }

  const users = getUsers();
  if (users.find(u => u.email === emailVal)) {
    showError(errorEl, 'Este correo ya está registrado.'); return;
  }
  // No permitir registrarse con el email de admin
  if (emailVal === ADMIN_USER.email) {
    showError(errorEl, 'Este usuario está reservado.'); return;
  }

  const newUser = {
    name:      nameVal,
    email:     emailVal,
    password:  passVal,           // ⚠️ Solo para fines educativos
    role:      'client',
    createdAt: new Date().toISOString(),
  };

  users.push(newUser);
  saveUsers(users);
  saveSession(newUser);
  closeModal();
  onLogin(newUser);
  showToast(`¡Bienvenido/a, ${nameVal}! Cuenta creada. 🐾`);
}

function showError(el, msg) {
  el.textContent = msg;
  el.classList.remove('hidden');
}

// ╔══════════════════════════════════════════╗
// ║  6. ON LOGIN / LOGOUT                    ║
// ╚══════════════════════════════════════════╝

function onLogin(user) {
  // Navbar
  document.getElementById('navAuthButtons').classList.add('hidden');
  const pill = document.getElementById('navUserPill');
  pill.classList.remove('hidden');
  document.getElementById('navUserName').textContent = user.name;
  document.getElementById('navUserRole').textContent = user.role === 'admin' ? '🛡 Admin' : '👤 Cliente';

  if (user.role === 'admin') {
    document.getElementById('navIALink').classList.remove('hidden');
    showAdminDashboard();
  } else {
    document.getElementById('navIALink').classList.add('hidden');
    showClientDashboard(user);
  }
  showToast(`¡Hola, ${user.name}! Sesión iniciada.`);
}

function onLogout() {
  clearSession();
  // Restore UI
  document.getElementById('navAuthButtons').classList.remove('hidden');
  document.getElementById('navUserPill').classList.add('hidden');
  document.getElementById('navIALink').classList.add('hidden');
  document.getElementById('dashAdmin').classList.add('hidden');
  document.getElementById('dashClient').classList.add('hidden');
  document.getElementById('landingContent').classList.remove('hidden');
  showToast('Sesión cerrada. ¡Hasta pronto! 👋');
}

document.getElementById('btnLogout').addEventListener('click', onLogout);

// ╔══════════════════════════════════════════╗
// ║  7. DASHBOARDS                           ║
// ╚══════════════════════════════════════════╝

// ── Admin ────────────────────────────────────

function showAdminDashboard() {
  document.getElementById('landingContent').classList.add('hidden');
  document.getElementById('dashClient').classList.add('hidden');
  const dash = document.getElementById('dashAdmin');
  dash.classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });

  renderAdminKPIs();
  renderUsersTable();
  renderAdminCitasTable();
  bindIAConsole();
}

function renderAdminKPIs() {
  const users = getUsers();
  const citas = getCitas();
  document.getElementById('kpiUsers').textContent = users.length;
  document.getElementById('kpiCitas').textContent = citas.length;
}

function renderUsersTable() {
  const users = getUsers();
  const container = document.getElementById('usersTable');
  if (!users.length) {
    container.innerHTML = '<p class="users-table__empty">No hay usuarios registrados aún.</p>';
    return;
  }
  container.innerHTML = users.map(u => `
    <div class="users-table__row">
      <span>${u.name}</span>
      <span>${u.email}</span>
      <span class="badge badge--blue">${u.role}</span>
      <span style="color:var(--text-3);font-size:0.75rem;">${new Date(u.createdAt).toLocaleDateString('es-CO')}</span>
    </div>
  `).join('');
}

function renderAdminCitasTable() {
  const citas = getCitas();
  const container = document.getElementById('adminCitasTable');
  if (!citas.length) {
    container.innerHTML = '<p class="citas-table__empty">No hay citas registradas.</p>';
    return;
  }
  container.innerHTML = citas.map(c => `
    <div class="citas-table__row">
      <span>${c.mascota} (${c.especie})</span>
      <span>${c.doctor}</span>
      <span>${c.fecha} · ${c.hora}</span>
      <span style="color:var(--text-3)">${c.motivo}</span>
      <span style="color:var(--text-3);font-size:0.75rem;">👤 ${c.userName}</span>
    </div>
  `).join('');
}

// ── Configuración del backend IA ─────────────
// Cambia este token si lo modificaste en app.py (variable PETCEV_ADMIN_TOKEN)
const IA_BACKEND_URL = 'http://localhost:8000';
const IA_ADMIN_TOKEN = 'petcev-admin-token-2026';

// ── IA Console (admin only) ──────────────────

// Respuestas locales para consultas que no necesitan el modelo
const iaLocalResponses = {
  cita:      '🗓 [Agente de Citas] Slots disponibles: Lunes 9am, Martes 2pm, Jueves 10am. ¿Para cuál especialista?',
  parvovirus:'⚠️ [RAG Clínico] Parvovirus canino: virus altamente contagioso. Síntomas: vómito severo, diarrea hemorrágica, letargo. Prevención: vacunación DAP.',
  whatsapp:  '📱 [WhatsApp Cloud API] Canal en modo Sandbox. Plantillas aprobadas: 3. Mensajes enviados este mes: 142.',
};

/**
 * Llama al endpoint /predict del backend FastAPI.
 * Extrae parámetros clave del texto libre usando heurísticas simples.
 */
async function callPredict(text) {
  const razaMap = {
    labrador:'LABRADOR', poodle:'POODLE', pitbull:'PITBULL',
    chihuahua:'CHIHUAHUA', beagle:'BEAGLE', husky:'HUSKY',
    schnauzer:'SCHNAUZER', bulldog:'BULLDOG FRANCES', pug:'PUG',
    mestizo:'MESTIZO', siames:'SIAMES', persa:'PERSA',
    caniche:'CANICHE', doberman:'DOBERMAN', yorkshire:'YORKSHIRE',
  };
  const lower = text.toLowerCase();
  let raza = null;
  for (const [kw, val] of Object.entries(razaMap)) {
    if (lower.includes(kw)) { raza = val; break; }
  }
  const sexo   = lower.includes('macho') ? 'MACHO' : 'INDETERMINADO';
  const motivo = lower.includes('urgencia') ? 'URGENCIA'
               : lower.includes('control')  ? 'CONTROL'
               : 'CONSULTA EXTERNA';

  const res = await fetch(`${IA_BACKEND_URL}/predict`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Admin-Token': IA_ADMIN_TOKEN,
    },
    body: JSON.stringify({ sexo, raza, motivo, peligroso: false }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Error ${res.status}`);
  }
  return res.json();
}

/**
 * Verifica que el backend esté disponible al abrir la consola.
 */
async function checkBackendHealth() {
  try {
    const res  = await fetch(`${IA_BACKEND_URL}/health`, { signal: AbortSignal.timeout(3000) });
    const data = await res.json();
    const modo = data.modelo_cargado ? '✅ Modelo activo' : '⚠️ Modo demo (sin estimador)';
    appendIAMsg('bot', 'Sistema', `Backend IA conectado. Features: ${data.n_features}. ${modo}.`);
  } catch {
    appendIAMsg('bot', 'Sistema',
      '⚠️ Backend IA no disponible. Para activarlo ejecuta en tu terminal:\n' +
      'cd petcev_backend && uvicorn app:app --reload --port 8000');
  }
}

function bindIAConsole() {
  const sendBtn = document.getElementById('iaSendBtn');
  const input   = document.getElementById('iaInput');
  if (!sendBtn) return;

  checkBackendHealth();

  const send = async () => {
    const text = input.value.trim();
    if (!text) return;
    appendIAMsg('user', 'Admin', text);
    input.value = '';
    sendBtn.disabled = true;

    const lower = text.toLowerCase();

    try {
      if (lower.includes('cita') || lower.includes('agenda')) {
        setTimeout(() => appendIAMsg('bot', 'PETCEV-Core', iaLocalResponses.cita), 400);

      } else if (lower.includes('parvovirus')) {
        setTimeout(() => appendIAMsg('bot', 'PETCEV-Core', iaLocalResponses.parvovirus), 400);

      } else if (lower.includes('whatsapp')) {
        setTimeout(() => appendIAMsg('bot', 'PETCEV-Core', iaLocalResponses.whatsapp), 400);

      } else if (lower.includes('kpi') || lower.includes('analytic')) {
        const kpiMsg = `📊 [Analytics] KPIs actuales:\n• No-show promedio: 14.2% (↓ 2.4%)\n• Docs RAG: 1,248\n• Usuarios: ${getUsers().length}\n• Citas activas: ${getCitas().length}`;
        setTimeout(() => appendIAMsg('bot', 'PETCEV-Core', kpiMsg), 400);

      // Predicción con el modelo
      } else if (
        lower.includes('predicci') || lower.includes('no-show') || lower.includes('noshow') ||
        lower.includes('riesgo')   || lower.includes('probabilidad') ||
        lower.includes('labrador') || lower.includes('poodle')  || lower.includes('pitbull') ||
        lower.includes('chihuahua')|| lower.includes('beagle')  || lower.includes('husky')   ||
        lower.includes('schnauzer')|| lower.includes('bulldog') || lower.includes('pug')     ||
        lower.includes('mestizo')  || lower.includes('macho')   || lower.includes('urgencia')
      ) {
        appendIAMsg('bot', 'PETCEV-Core', '🔄 Consultando modelo de predicción…');
        const result = await callPredict(text);
        const pct    = (result.no_show_prob * 100).toFixed(1);
        const resp   = `🤖 [Modelo IA] Probabilidad de no-show: ${pct}%\n` +
                       `• Riesgo: ${result.riesgo}\n• ${result.mensaje}\n` +
                       `• Features activas: ${result.features_activas}`;
        appendIAMsg('bot', 'PETCEV-Core (Modelo)', resp);

      } else {
        const generic = '🤖 Puedo ayudarte con: predicción de no-show (escribe "riesgo labrador macho"), KPIs, citas o estado de WhatsApp.';
        setTimeout(() => appendIAMsg('bot', 'PETCEV-Core', generic), 400);
      }

    } catch (err) {
      appendIAMsg('bot', 'Sistema', `❌ Error al contactar el backend: ${err.message}`);
    } finally {
      sendBtn.disabled = false;
      input.focus();
    }
  };

  sendBtn.addEventListener('click', send);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
}

function appendIAMsg(type, who, text) {
  const body = document.getElementById('iaConsoleBody');
  if (!body) return;
  const div = document.createElement('div');
  div.className = `ia-msg ia-msg--${type}`;
  div.innerHTML = `<span class="ia-msg__who">${who}</span><p>${text.replace(/\n/g,'<br>')}</p>`;
  body.appendChild(div);
  body.scrollTop = body.scrollHeight;
}

// ── Client ────────────────────────────────────

function showClientDashboard(user) {
  document.getElementById('landingContent').classList.add('hidden');
  document.getElementById('dashAdmin').classList.add('hidden');
  const dash = document.getElementById('dashClient');
  dash.classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });

  document.getElementById('clientWelcomeName').textContent = user.name.split(' ')[0];
  renderClientCitas(user);
  bindCitaForm(user);

  // Set min date for date input to today
  const today = new Date().toISOString().split('T')[0];
  document.getElementById('citaFecha').min = today;
}

function renderClientCitas(user) {
  const citas = getCitas().filter(c => c.userEmail === user.email);
  const container = document.getElementById('clientCitasTable');
  if (!citas.length) {
    container.innerHTML = '<p class="citas-table__empty">Aún no tienes citas agendadas. ¡Agenda tu primera cita! 🐾</p>';
    return;
  }
  container.innerHTML = citas.map(c => `
    <div class="citas-table__row">
      <span>${c.mascota} ${c.especie}</span>
      <span style="color:var(--purple-soft);font-size:0.78rem;">${c.doctor.split('—')[0].trim()}</span>
      <span>${c.fecha} · ${c.hora}</span>
      <span style="color:var(--text-3)">${c.motivo}</span>
    </div>
  `).join('');
}

function bindCitaForm(user) {
  document.getElementById('btnAgendarCita').addEventListener('click', () => {
    const mascota = document.getElementById('citaMascota').value.trim();
    const especie = document.getElementById('citaEspecie').value;
    const doctor  = document.getElementById('citaDoctor').value;
    const fecha   = document.getElementById('citaFecha').value;
    const hora    = document.getElementById('citaHora').value;
    const motivo  = document.getElementById('citaMotivo').value.trim();
    const msgEl   = document.getElementById('citaMsg');

    msgEl.className = 'cita-msg';

    if (!mascota || !especie || !doctor || !fecha || !hora || !motivo) {
      msgEl.textContent = '⚠️ Por favor completa todos los campos.';
      msgEl.classList.add('cita-msg--err');
      msgEl.classList.remove('hidden');
      return;
    }

    const citas = getCitas();
    const nueva = {
      id:        Date.now(),
      mascota, especie, doctor, fecha, hora, motivo,
      userName:  user.name,
      userEmail: user.email,
      creadaEn:  new Date().toISOString(),
    };
    citas.push(nueva);
    saveCitas(citas);

    msgEl.textContent = `✅ ¡Cita confirmada para ${mascota} el ${fecha} a las ${hora}!`;
    msgEl.classList.add('cita-msg--ok');
    msgEl.classList.remove('hidden');

    // Reset form
    ['citaMascota','citaMotivo'].forEach(id => document.getElementById(id).value = '');
    ['citaEspecie','citaDoctor','citaFecha','citaHora'].forEach(id => document.getElementById(id).value = '');

    renderClientCitas(user);
    showToast(`Cita de ${mascota} agendada con éxito 🐾`);
  });
}

// ╔══════════════════════════════════════════╗
// ║  8. BOTONES LANDING                      ║
// ╚══════════════════════════════════════════╝

function requireAuth(tab = 'login') {
  const session = getSession();
  if (session) {
    showToast('Ya tienes sesión activa. 👋');
  } else {
    openModal(tab);
  }
}

document.getElementById('btnLogin').addEventListener('click', () => openModal('login'));
document.getElementById('btnRegister').addEventListener('click', () => openModal('register'));
document.getElementById('heroAgendarBtn').addEventListener('click', () => requireAuth('register'));
document.getElementById('heroIABtn').addEventListener('click', () => requireAuth('login'));
document.getElementById('ctaRegisterBtn').addEventListener('click', () => openModal('register'));
document.getElementById('ctaLoginBtn').addEventListener('click', () => openModal('login'));
document.querySelectorAll('.doctor-agendar').forEach(btn => {
  btn.addEventListener('click', () => requireAuth('register'));
});

// ╔══════════════════════════════════════════╗
// ║  9. HAMBURGER MENU                       ║
// ╚══════════════════════════════════════════╝

const hamburger = document.getElementById('hamburger');

hamburger.addEventListener('click', () => {
  const isOpen = hamburger.classList.toggle('is-open');
  let mobileMenu = document.getElementById('mobileMenu');

  if (isOpen) {
    if (!mobileMenu) {
      mobileMenu = document.createElement('div');
      mobileMenu.id = 'mobileMenu';
      mobileMenu.innerHTML = `
        <a href="#servicios" onclick="closeMobileMenu()">Servicios</a>
        <a href="#doctores" onclick="closeMobileMenu()">Equipo</a>
        <a href="#ia" onclick="closeMobileMenu()">IA Copiloto</a>
        <a href="#contacto" onclick="closeMobileMenu()">Contacto</a>
        <div style="display:flex;gap:0.6rem;margin-top:0.5rem;">
          <button class="btn btn--ghost" onclick="openModal('login');closeMobileMenu()">Iniciar sesión</button>
          <button class="btn btn--primary" onclick="openModal('register');closeMobileMenu()">Registrarse</button>
        </div>
      `;
      Object.assign(mobileMenu.style, {
        position:'fixed', top:'64px', left:'0', right:'0',
        background:'rgba(13,13,20,0.97)', backdropFilter:'blur(16px)',
        borderBottom:'1px solid rgba(255,255,255,0.07)',
        padding:'1.2rem 1.5rem 1.8rem',
        display:'flex', flexDirection:'column', gap:'0.75rem', zIndex:'99',
      });
      mobileMenu.querySelectorAll('a').forEach(a => {
        a.style.cssText = 'color:#a09ec0;font-size:1rem;font-weight:500;padding:0.4rem 0;';
      });
      document.body.appendChild(mobileMenu);
    } else {
      mobileMenu.style.display = 'flex';
    }
  } else {
    closeMobileMenu();
  }
});

function closeMobileMenu() {
  const m = document.getElementById('mobileMenu');
  if (m) m.style.display = 'none';
  hamburger.classList.remove('is-open');
}

// ╔══════════════════════════════════════════╗
// ║  10. NAVBAR SCROLL SHADOW                ║
// ╚══════════════════════════════════════════╝

const navbar = document.querySelector('.navbar');
window.addEventListener('scroll', () => {
  navbar.style.boxShadow = window.scrollY > 10 ? '0 4px 30px rgba(0,0,0,0.5)' : 'none';
});

// ╔══════════════════════════════════════════╗
// ║  11. RESTAURAR SESIÓN AL CARGAR          ║
// ╚══════════════════════════════════════════╝

(function restoreSession() {
  const session = getSession();
  if (!session) return;

  // Restore navbar pill
  document.getElementById('navAuthButtons').classList.add('hidden');
  const pill = document.getElementById('navUserPill');
  pill.classList.remove('hidden');
  document.getElementById('navUserName').textContent = session.name;
  document.getElementById('navUserRole').textContent = session.role === 'admin' ? '🛡 Admin' : '👤 Cliente';

  if (session.role === 'admin') {
    document.getElementById('navIALink').classList.remove('hidden');
    showAdminDashboard();
  } else {
    showClientDashboard(session);
  }
})();

// Make globals for inline onclick
window.openModal = openModal;
window.closeMobileMenu = closeMobileMenu;
