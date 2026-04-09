/**
 * DEEP-FOCUS — app.js
 * Lógica principal: Cronómetro Pomodoro + Modo Enfoque + Gestión de Metas
 */

'use strict';

/* ============================================================
   1. Estado de la Aplicación
   ============================================================ */
const state = {
  // Timer
  totalSeconds:     25 * 60,
  remainingSeconds: 25 * 60,
  isRunning:        false,
  timerInterval:    null,
  sessionType:      'focus', // 'focus' | 'short' | 'long'

  // Focus Mode
  isFocusMode: false,

  // Tasks
  tasks:   [],
  nextId:  1,
};

/* ============================================================
   2. Referencias al DOM
   ============================================================ */
const $ = (id) => document.getElementById(id);

const dom = {
  body:          document.body,

  // Header / toggle
  focusToggle:   $('focusToggle'),
  toggleLabel:   $('toggleLabel'),
  toggleHint:    $('toggleHint'),

  // Timer
  timerRingWrap: $('timerRingWrap'),
  ringProgress:  $('ringProgress'),
  ringGlow:      document.querySelector('.ring-glow'),
  timerDisplay:  $('timerDisplay'),
  timerStatus:   $('timerStatus'),
  sessionBadge:  $('sessionBadge'),
  startBtn:      $('startBtn'),
  startIcon:     $('startIcon'),
  resetBtn:      $('resetBtn'),
  skipBtn:       $('skipBtn'),

  // Tasks
  taskInput:     $('taskInput'),
  addTaskBtn:    $('addTaskBtn'),
  taskList:      $('taskList'),
  tasksCount:    $('tasksCount'),
  emptyState:    $('emptyState'),

  // Overlay
  sessionOverlay:$('sessionOverlay'),
  overlayDismiss:$('overlayDismiss'),

  // Tabs
  tabs:          document.querySelectorAll('.tab'),
};

/* ============================================================
   3. Configuración del SVG Ring
   ============================================================ */
const RING_RADIUS      = 126;
const CIRCUMFERENCE    = 2 * Math.PI * RING_RADIUS; // ≈ 791.7

// Inicializar SVG
dom.ringProgress.style.strokeDasharray  = CIRCUMFERENCE;
dom.ringProgress.style.strokeDashoffset = 0;
dom.ringGlow.style.strokeDasharray      = CIRCUMFERENCE;
dom.ringGlow.style.strokeDashoffset     = 0;

/**
 * Actualiza el offset del ring según el progreso actual.
 */
function updateRing(remaining, total) {
  const progress = total > 0 ? remaining / total : 0;
  const offset   = CIRCUMFERENCE * (1 - progress);

  dom.ringProgress.style.strokeDashoffset = offset;
  dom.ringGlow.style.strokeDashoffset     = offset;
}

/* ============================================================
   4. Utilidades de formato
   ============================================================ */
function formatTime(totalSecs) {
  const m = Math.floor(totalSecs / 60).toString().padStart(2, '0');
  const s = (totalSecs % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

function escapeHtml(text) {
  const el = document.createElement('div');
  el.appendChild(document.createTextNode(text));
  return el.innerHTML;
}

/* ============================================================
   5. Cronómetro
   ============================================================ */

/** Inicia o reanuda el cronómetro. */
function startTimer() {
  if (state.remainingSeconds <= 0) return;

  state.isRunning = true;
  dom.startIcon.className = 'fa-solid fa-pause';
  dom.timerStatus.textContent = 'enfocado';
  dom.startBtn.setAttribute('aria-label', 'Pausar cronómetro');
  dom.timerRingWrap.classList.add('is-running');

  state.timerInterval = setInterval(() => {
    state.remainingSeconds--;

    dom.timerDisplay.textContent = formatTime(state.remainingSeconds);
    dom.timerDisplay.setAttribute('datetime', `PT${Math.floor(state.remainingSeconds / 60)}M${state.remainingSeconds % 60}S`);
    updateRing(state.remainingSeconds, state.totalSeconds);

    if (state.remainingSeconds <= 0) {
      clearInterval(state.timerInterval);
      onTimerComplete();
    }
  }, 1000);
}

/** Pausa el cronómetro. */
function pauseTimer() {
  state.isRunning = false;
  clearInterval(state.timerInterval);

  dom.startIcon.className = 'fa-solid fa-play';
  dom.timerStatus.textContent = 'pausado';
  dom.startBtn.setAttribute('aria-label', 'Iniciar cronómetro');
  dom.timerRingWrap.classList.remove('is-running');
}

/** Reinicia el cronómetro al tiempo total. */
function resetTimer() {
  pauseTimer();
  state.remainingSeconds = state.totalSeconds;

  dom.timerDisplay.textContent = formatTime(state.totalSeconds);
  dom.timerStatus.textContent  = 'listo';
  updateRing(state.totalSeconds, state.totalSeconds);
}

/** Callback cuando el cronómetro llega a cero. */
function onTimerComplete() {
  state.isRunning = false;
  dom.timerRingWrap.classList.remove('is-running');
  dom.startIcon.className = 'fa-solid fa-play';
  dom.timerStatus.textContent = 'completado';

  // Intentar reproducir un tono suave
  playCompletionSound();

  // Mostrar overlay después de 400ms
  setTimeout(showSessionOverlay, 400);
}

/** Genera y reproduce un breve tono de notificación. */
function playCompletionSound() {
  try {
    const ctx   = new (window.AudioContext || window.webkitAudioContext)();
    const notes = [523.25, 659.25, 783.99]; // Do, Mi, Sol (acorde mayor)

    notes.forEach((freq, i) => {
      const osc  = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.type        = 'sine';
      osc.frequency.value = freq;

      const t0 = ctx.currentTime + i * 0.18;
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(0.18, t0 + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.8);

      osc.start(t0);
      osc.stop(t0 + 0.8);
    });
  } catch (e) {
    // Sin soporte o sin permisos: fallo silencioso
  }
}

/* ── Eventos del cronómetro ── */
dom.startBtn.addEventListener('click', () => {
  if (state.isRunning) pauseTimer();
  else                 startTimer();
});

dom.resetBtn.addEventListener('click', resetTimer);

dom.skipBtn.addEventListener('click', () => {
  resetTimer();
  // Cambiar a la siguiente sesión automáticamente
  const order  = ['focus', 'short', 'long'];
  const idx    = order.indexOf(state.sessionType);
  const nextId = order[(idx + 1) % order.length];
  const nextTab = document.querySelector(`[data-minutes]`);
  const targetTab = [...dom.tabs].find(t =>
    t.id === { focus: 'tab-focus', short: 'tab-short', long: 'tab-long' }[nextId]
  );
  if (targetTab) targetTab.click();
});

/* ── Session Tabs ── */
const SESSION_LABELS = {
  25: { badge: '◎  ENFOQUE',        type: 'focus' },
  5:  { badge: '◌  DESCANSO CORTO', type: 'short' },
  15: { badge: '◌  DESCANSO LARGO', type: 'long'  },
};

dom.tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    if (tab.classList.contains('tab--active')) return;

    // Actualizar tabs
    dom.tabs.forEach(t => {
      t.classList.remove('tab--active');
      t.setAttribute('aria-selected', 'false');
    });
    tab.classList.add('tab--active');
    tab.setAttribute('aria-selected', 'true');

    // Actualizar estado
    const minutes        = parseInt(tab.dataset.minutes, 10);
    state.totalSeconds   = minutes * 60;
    state.sessionType    = SESSION_LABELS[minutes]?.type ?? 'focus';

    // Actualizar badge
    dom.sessionBadge.textContent = SESSION_LABELS[minutes]?.badge ?? '◎  SESIÓN';

    resetTimer();
  });
});

/* ============================================================
   6. Modo Enfoque
   ============================================================ */
dom.focusToggle.addEventListener('click', () => {
  state.isFocusMode = !state.isFocusMode;

  // Toggle body class con transición suave
  dom.body.classList.toggle('focus-mode', state.isFocusMode);

  // Actualizar atributo ARIA
  dom.focusToggle.setAttribute('aria-pressed', state.isFocusMode.toString());

  if (state.isFocusMode) {
    dom.toggleLabel.textContent   = 'Desactivar Modo Enfoque';
    dom.toggleHint.textContent    = 'Estás en estado de flujo total ✦';
  } else {
    dom.toggleLabel.textContent   = 'Activar Modo Enfoque';
    dom.toggleHint.textContent    = 'Presiona para iniciar tu estado de flujo';
  }
});

/* ============================================================
   7. Gestión de Metas (Tasks)
   ============================================================ */

/** Actualiza el contador de tareas. */
function updateTaskCount() {
  const total     = state.tasks.length;
  const completed = state.tasks.filter(t => t.done).length;
  dom.tasksCount.textContent = `${completed} / ${total}`;
}

/** Muestra u oculta el estado vacío. */
function toggleEmptyState() {
  const isEmpty = state.tasks.length === 0;
  dom.emptyState.style.display = isEmpty ? 'flex'   : 'none';
  dom.emptyState.setAttribute('aria-hidden', (!isEmpty).toString());
}

/** Renderiza una tarea como elemento del DOM. */
function createTaskElement(task) {
  const li = document.createElement('li');
  li.className = 'task-item' + (task.done ? ' completed' : '');
  li.dataset.taskId = task.id;

  li.innerHTML = `
    <label class="task-check-label" aria-label="Completar tarea">
      <input
        type="checkbox"
        class="task-checkbox"
        ${task.done ? 'checked' : ''}
        aria-label="${escapeHtml(task.text)}"
      />
      <span class="task-check-custom">
        <svg viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <polyline
            points="2.5,8.5 6.5,12 13.5,4"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </span>
    </label>
    <span class="task-text">${escapeHtml(task.text)}</span>
    <button class="task-delete" aria-label="Eliminar tarea: ${escapeHtml(task.text)}">
      <i class="fa-solid fa-xmark" aria-hidden="true"></i>
    </button>
  `;

  // Evento: toggle completado
  const checkbox = li.querySelector('.task-checkbox');
  checkbox.addEventListener('change', () => {
    toggleTask(task.id, checkbox.checked, li);
  });

  // Evento: eliminar
  const deleteBtn = li.querySelector('.task-delete');
  deleteBtn.addEventListener('click', () => removeTask(task.id, li));

  return li;
}

/** Añade una nueva tarea al estado y al DOM. */
function addTask(text) {
  const trimmed = text.trim();
  if (!trimmed) return;

  const task = {
    id:   state.nextId++,
    text: trimmed,
    done: false,
  };

  state.tasks.push(task);

  const el = createTaskElement(task);
  dom.taskList.appendChild(el);

  updateTaskCount();
  toggleEmptyState();

  // Foco de vuelta al input
  dom.taskInput.value = '';
  dom.taskInput.focus();
}

/** Cambia el estado completado de una tarea. */
function toggleTask(id, done, listItem) {
  const task = state.tasks.find(t => t.id === id);
  if (!task) return;

  task.done = done;

  if (done) {
    // Pequeño delay para que el usuario vea el check pop primero
    setTimeout(() => {
      listItem.classList.add('completed');
    }, 120);
  } else {
    listItem.classList.remove('completed');
  }

  updateTaskCount();
}

/** Elimina una tarea con animación. */
function removeTask(id, listItem) {
  listItem.classList.add('removing');

  listItem.addEventListener('animationend', () => {
    state.tasks = state.tasks.filter(t => t.id !== id);
    listItem.remove();
    updateTaskCount();
    toggleEmptyState();
  }, { once: true });
}

/* ── Eventos de tareas ── */
dom.addTaskBtn.addEventListener('click', () => addTask(dom.taskInput.value));

dom.taskInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') addTask(dom.taskInput.value);
});

/* ── Prevenir el formulario de la página en "Enter" ── */
dom.taskInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') e.preventDefault();
});

/* ============================================================
   8. Session Overlay
   ============================================================ */
function showSessionOverlay() {
  dom.sessionOverlay.removeAttribute('hidden');
  // forzar reflow para que la transición se active
  void dom.sessionOverlay.offsetWidth;
}

function hideSessionOverlay() {
  dom.sessionOverlay.setAttribute('hidden', '');
  resetTimer();
}

dom.overlayDismiss.addEventListener('click', hideSessionOverlay);

// Cerrar con Escape
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !dom.sessionOverlay.hasAttribute('hidden')) {
    hideSessionOverlay();
  }
});

/* ============================================================
   9. Atajos de Teclado Globales
   ============================================================ */
document.addEventListener('keydown', (e) => {
  // No activar si el usuario está escribiendo en el input
  if (e.target === dom.taskInput) return;
  if (dom.sessionOverlay && !dom.sessionOverlay.hasAttribute('hidden')) return;

  switch (e.code) {
    case 'Space':
      e.preventDefault();
      if (state.isRunning) pauseTimer();
      else                 startTimer();
      break;
    case 'KeyR':
      if (!e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        resetTimer();
      }
      break;
    case 'KeyF':
      if (!e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        dom.focusToggle.click();
      }
      break;
  }
});

/* ============================================================
   10. Inicialización
   ============================================================ */
function init() {
  // Render inicial del ring
  updateRing(state.remainingSeconds, state.totalSeconds);
  dom.timerDisplay.textContent = formatTime(state.totalSeconds);

  // Estado inicial de la lista
  toggleEmptyState();
  updateTaskCount();

  // Tareas de ejemplo predefinidas
  const exampleTasks = [
    'Diseñar la arquitectura del módulo principal',
    'Revisar y refactorizar el código del sprint',
    'Escribir documentación de los endpoints',
  ];

  exampleTasks.forEach((text) => {
    const task = { id: state.nextId++, text, done: false };
    state.tasks.push(task);
    const el = createTaskElement(task);
    dom.taskList.appendChild(el);
  });

  updateTaskCount();
  toggleEmptyState();

  console.log(
    '%cDeep-Focus iniciado ✦',
    'color: #3ECFBF; font-family: monospace; font-size: 14px;'
  );
  console.log('%cAtaljos: [Space] Pausar/Reanudar · [R] Reiniciar · [F] Modo Enfoque', 'color: #888; font-size: 11px;');
}

init();
