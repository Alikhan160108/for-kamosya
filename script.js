(() => {
  'use strict';

  /* ================= НАСТРОЙКИ ================= */
  const CONFIG = {
    // Ответы, которые открывают сайт (регистр, «ё» и пробелы не важны)
    secretNames: ['камося', 'камоська', 'камосечка', 'kamosya', 'kamosia'],
    // Ваш ник в Telegram без @ (например, "durov"). Если пусто — откроется обычное окно «Поделиться».
    telegramUsername: '',
    // Подпись в конце (например, "Твой Хамуд"). Если пусто — подписи не будет.
    signature: '',
  };

  const STORE_KEY = 'kamosya-quest-v1';
  const ORDER = ['intro', 'q1', 'q2', 'q3', 'q4', 'q5', 'final'];
  const QUEST_IDS = ['q1', 'q2', 'q3', 'q4', 'q5'];
  const QUEST_ICONS = ['⭐', '🃏', '✨', '💭', '💌'];

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const rand = (min, max) => Math.random() * (max - min) + min;
  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ================= СОСТОЯНИЕ ================= */
  const state = Object.assign(
    { unlocked: false, screen: 'intro', done: [], answer: null, sound: true },
    loadState()
  );

  function loadState() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; }
  }
  function saveState() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch { /* private mode */ }
  }

  /* ================= ЗВУК ================= */
  let audioCtx = null;
  function ensureAudio() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  }
  function tone(freq, start, dur = 0.5, vol = 0.12, type = 'sine') {
    if (!audioCtx || !state.sound) return;
    const t = audioCtx.currentTime + start;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }
  const sfx = {
    tap: () => tone(880 + rand(-60, 120), 0, 0.25, 0.08, 'triangle'),
    good: () => [659, 784, 988].forEach((f, i) => tone(f, i * 0.08, 0.4, 0.1)),
    bad: () => { tone(220, 0, 0.25, 0.08, 'triangle'); tone(196, 0.12, 0.3, 0.08, 'triangle'); },
    win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.11, 0.8, 0.1)),
    flip: () => tone(520, 0, 0.12, 0.05, 'triangle'),
  };

  /* ================= ЗВЁЗДНОЕ НЕБО ================= */
  const sky = $('#sky');
  const skyCtx = sky.getContext('2d');
  let stars = [];
  let shooting = null;

  function resizeSky() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    sky.width = innerWidth * dpr;
    sky.height = innerHeight * dpr;
    skyCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.round((innerWidth * innerHeight) / 6000);
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * innerWidth,
      y: Math.random() * innerHeight,
      r: rand(0.3, 1.5),
      phase: Math.random() * Math.PI * 2,
      speed: rand(0.6, 2),
    }));
    if (reducedMotion) drawSky(0);
  }

  function drawSky(time) {
    skyCtx.clearRect(0, 0, innerWidth, innerHeight);
    const t = time / 1000;
    for (const s of stars) {
      const a = 0.35 + 0.65 * Math.abs(Math.sin(s.phase + t * s.speed));
      skyCtx.globalAlpha = a;
      skyCtx.fillStyle = '#fff6e0';
      skyCtx.beginPath();
      skyCtx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      skyCtx.fill();
    }
    skyCtx.globalAlpha = 1;

    if (!shooting && Math.random() < 0.003) {
      shooting = { x: rand(0, innerWidth * 0.7), y: rand(0, innerHeight * 0.4), life: 0 };
    }
    if (shooting) {
      shooting.life += 1;
      const len = 110;
      const x = shooting.x + shooting.life * 9;
      const y = shooting.y + shooting.life * 4;
      const grad = skyCtx.createLinearGradient(x, y, x - len, y - len * 0.45);
      grad.addColorStop(0, 'rgba(255,240,210,0.9)');
      grad.addColorStop(1, 'rgba(255,240,210,0)');
      skyCtx.strokeStyle = grad;
      skyCtx.lineWidth = 2;
      skyCtx.beginPath();
      skyCtx.moveTo(x, y);
      skyCtx.lineTo(x - len, y - len * 0.45);
      skyCtx.stroke();
      if (shooting.life > 50) shooting = null;
    }
  }

  function skyLoop(time) {
    drawSky(time);
    requestAnimationFrame(skyLoop);
  }

  window.addEventListener('resize', resizeSky);
  resizeSky();
  if (!reducedMotion) requestAnimationFrame(skyLoop);

  /* ================= САЛЮТ ИЗ СЕРДЕЧЕК ================= */
  const fx = $('#fx');
  const fxCtx = fx.getContext('2d');
  let particles = [];
  let fxRunning = false;

  function resizeFx() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    fx.width = innerWidth * dpr;
    fx.height = innerHeight * dpr;
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resizeFx);
  resizeFx();

  function burst(x = innerWidth / 2, y = innerHeight / 2, count = 40, symbols = ['💛', '💖', '✨', '⭐', '💕']) {
    if (reducedMotion) return;
    for (let i = 0; i < count; i++) {
      const angle = rand(0, Math.PI * 2);
      const speed = rand(3, 10);
      particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 4,
        size: rand(16, 30),
        rot: rand(-1, 1),
        vr: rand(-0.1, 0.1),
        life: 0,
        max: rand(70, 120),
        ch: symbols[Math.floor(Math.random() * symbols.length)],
      });
    }
    if (!fxRunning) { fxRunning = true; requestAnimationFrame(fxLoop); }
  }

  function fxLoop() {
    fxCtx.clearRect(0, 0, innerWidth, innerHeight);
    particles = particles.filter((p) => p.life < p.max);
    for (const p of particles) {
      p.life += 1;
      p.vy += 0.18;
      p.vx *= 0.985;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      fxCtx.save();
      fxCtx.globalAlpha = Math.max(0, 1 - p.life / p.max);
      fxCtx.translate(p.x, p.y);
      fxCtx.rotate(p.rot);
      fxCtx.font = `${p.size}px serif`;
      fxCtx.textAlign = 'center';
      fxCtx.textBaseline = 'middle';
      fxCtx.fillText(p.ch, 0, 0);
      fxCtx.restore();
    }
    if (particles.length) requestAnimationFrame(fxLoop);
    else { fxRunning = false; fxCtx.clearRect(0, 0, innerWidth, innerHeight); }
  }

  function celebrate(big = false) {
    const n = big ? 6 : 1;
    for (let i = 0; i < n; i++) {
      setTimeout(() => burst(rand(innerWidth * 0.2, innerWidth * 0.8), rand(innerHeight * 0.2, innerHeight * 0.5), big ? 45 : 30), i * 350);
    }
  }

  /* ================= TELEGRAM ================= */
  function openTelegram(text) {
    const enc = encodeURIComponent(text);
    const user = CONFIG.telegramUsername.replace(/^@/, '').trim();
    const url = user ? `https://t.me/${user}?text=${enc}` : `https://t.me/share/url?url=${encodeURIComponent(' ')}&text=${enc}`;
    window.open(url, '_blank', 'noopener');
  }

  /* ================= ВХОД ================= */
  const gate = $('#gate');
  const app = $('#app');
  const normalize = (s) => s.toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я]/g, '');
  const gateHints = [
    'Хм, не то 🤔 Попробуй ещё',
    'Подсказка: это ласковое имя, которым я тебя называю',
    'Начинается на «Кам…» 😉',
  ];
  let gateFails = 0;

  $('#gateForm').addEventListener('submit', (e) => {
    e.preventDefault();
    ensureAudio();
    const input = $('#gateInput');
    const val = normalize(input.value);
    if (CONFIG.secretNames.map(normalize).includes(val)) {
      sfx.win();
      celebrate();
      state.unlocked = true;
      saveState();
      gate.classList.add('leaving');
      setTimeout(openApp, 650);
    } else {
      sfx.bad();
      $('#gateHint').textContent = gateHints[Math.min(gateFails, gateHints.length - 1)];
      gateFails += 1;
      const card = $('.gate-card');
      card.animate(
        [{ transform: 'translateX(0)' }, { transform: 'translateX(-10px)' }, { transform: 'translateX(10px)' }, { transform: 'translateX(0)' }],
        { duration: 350 }
      );
      input.select();
    }
  });

  function openApp() {
    gate.hidden = true;
    app.hidden = false;
    document.title = 'Для Камоси ✨';
    show(state.screen || 'intro');
  }

  /* ================= НАВИГАЦИЯ ================= */
  const progressEl = $('#progress');
  QUEST_ICONS.forEach((icon) => {
    const s = document.createElement('span');
    s.textContent = icon;
    progressEl.appendChild(s);
  });

  function renderProgress() {
    $$('span', progressEl).forEach((el, i) => {
      el.classList.toggle('on', state.done.includes(QUEST_IDS[i]));
      el.classList.toggle('now', state.screen === QUEST_IDS[i]);
    });
  }

  const inits = {};

  // Панели «задание пройдено» выносим из карточек на уровень приложения,
  // чтобы они всплывали снизу поверх экрана и не удлиняли страницу
  const doneEls = {};
  QUEST_IDS.forEach((id) => {
    const el = $(`#${id} .done`);
    el.hidden = true;
    doneEls[id] = el;
    app.appendChild(el);
  });

  function show(id) {
    // Нельзя перепрыгнуть вперёд: финал открывается только после всех заданий
    const idx = ORDER.indexOf(id);
    if (idx > 0) {
      const needed = ORDER.slice(1, idx).filter((q) => QUEST_IDS.includes(q));
      const firstMissing = needed.find((q) => !state.done.includes(q));
      if (firstMissing) id = firstMissing;
    }
    if ((id === 'yes' || id === 'think') && !state.answer) id = 'final';

    $$('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
    Object.values(doneEls).forEach((el) => { el.hidden = true; });
    state.screen = id;
    saveState();
    renderProgress();
    $('.stage').scrollTop = 0;
    if (inits[id]) inits[id]();
  }

  document.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (go) {
      ensureAudio();
      sfx.tap();
      show(go.dataset.go);
    }
  });

  function complete(id) {
    if (!state.done.includes(id)) state.done.push(id);
    saveState();
    renderProgress();
    sfx.win();
    celebrate();
    if (state.screen === id) doneEls[id].hidden = false;
  }

  function resetDone(id) {
    doneEls[id].hidden = true;
  }

  /* ================= ЗАДАНИЕ 1: ЗВЁЗДОЧКИ ================= */
  const STAR_GOAL = 10;
  let starTimers = [];
  let starCaught = 0;
  let starActive = false;

  function clearStars() {
    starTimers.forEach(clearTimeout);
    starTimers = [];
    starActive = false;
    $$('.star', $('#starField')).forEach((s) => s.remove());
  }

  inits.q1 = () => {
    clearStars();
    starCaught = 0;
    $('#starCount').textContent = '0';
    resetDone('q1');
    $('#starStart').hidden = false;
    $('#starStart').textContent = 'Начать';
  };

  $('#starStart').addEventListener('click', () => {
    ensureAudio();
    $('#starStart').hidden = true;
    starActive = true;
    spawnStar();
    starTimers.push(setTimeout(spawnStar, 500));
  });

  function spawnStar() {
    if (!starActive) return;
    const field = $('#starField');
    const star = document.createElement('button');
    star.className = 'star';
    star.type = 'button';
    star.setAttribute('aria-label', 'Звёздочка');
    star.textContent = Math.random() < 0.15 ? '🌟' : '⭐';
    star.style.left = `${rand(10, 90)}%`;
    star.style.top = `${rand(12, 88)}%`;
    let handled = false;

    const lifetime = Math.max(900, 1600 - starCaught * 60);
    const expire = setTimeout(() => {
      if (handled) return;
      handled = true;
      star.classList.add('gone');
      setTimeout(() => star.remove(), 300);
      spawnStar();
    }, lifetime);
    starTimers.push(expire);

    star.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (handled || !starActive) return;
      handled = true;
      clearTimeout(expire);
      starCaught += 1;
      $('#starCount').textContent = String(starCaught);
      sfx.tap();
      const r = star.getBoundingClientRect();
      burst(r.left + r.width / 2, r.top + r.height / 2, 8, ['✨', '⭐']);
      star.classList.add('caught');
      setTimeout(() => star.remove(), 350);
      if (starCaught >= STAR_GOAL) {
        clearStars();
        complete('q1');
      } else {
        spawnStar();
      }
    });

    field.appendChild(star);
  }

  /* ================= ЗАДАНИЕ 2: ПАРЫ ================= */
  const MEM_SYMBOLS = ['🌸', '☕', '🎧', '🍓', '🌙', '🐱'];
  let memOpen = [];
  let memLock = false;
  let memMoves = 0;
  let memMatched = 0;

  inits.q2 = () => {
    resetDone('q2');
    memOpen = [];
    memLock = false;
    memMoves = 0;
    memMatched = 0;
    $('#memMoves').textContent = '0';
    const grid = $('#memory');
    grid.innerHTML = '';
    shuffle([...MEM_SYMBOLS, ...MEM_SYMBOLS]).forEach((sym) => {
      const card = document.createElement('button');
      card.className = 'mem-card';
      card.type = 'button';
      card.dataset.sym = sym;
      card.setAttribute('aria-label', 'Закрытая карточка');
      card.innerHTML = `<div class="mem-inner"><div class="mem-face mem-back">?</div><div class="mem-face mem-front">${sym}</div></div>`;
      card.addEventListener('click', () => flipCard(card));
      grid.appendChild(card);
    });
  };

  function flipCard(card) {
    if (memLock || card.classList.contains('flipped') || card.classList.contains('matched')) return;
    ensureAudio();
    sfx.flip();
    card.classList.add('flipped');
    card.setAttribute('aria-label', card.dataset.sym);
    memOpen.push(card);
    if (memOpen.length < 2) return;

    memMoves += 1;
    $('#memMoves').textContent = String(memMoves);
    const [a, b] = memOpen;
    memOpen = [];
    if (a.dataset.sym === b.dataset.sym) {
      setTimeout(() => {
        a.classList.add('matched');
        b.classList.add('matched');
        sfx.good();
        memMatched += 1;
        if (memMatched === MEM_SYMBOLS.length) setTimeout(() => complete('q2'), 400);
      }, 350);
    } else {
      memLock = true;
      setTimeout(() => {
        a.classList.remove('flipped');
        b.classList.remove('flipped');
        a.setAttribute('aria-label', 'Закрытая карточка');
        b.setAttribute('aria-label', 'Закрытая карточка');
        memLock = false;
      }, 850);
    }
  }

  /* ================= ЗАДАНИЕ 3: СТИРАЛКИ ================= */
  inits.q3 = () => {
    resetDone('q3');
    // Ждём кадр, чтобы у блоков появились реальные размеры
    requestAnimationFrame(() => $$('#q3 .scratch').forEach(setupScratch));
  };

  function setupScratch(box) {
    box.classList.remove('revealed');
    const old = $('canvas', box);
    const canvas = old.cloneNode(); // убираем старые обработчики
    old.replaceWith(canvas);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = box.clientWidth;
    const h = box.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#d9a5ff');
    grad.addColorStop(0.5, '#ffb48f');
    grad.addColorStop(1, '#ff8fb3');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, rand(0.5, 2), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(58, 24, 56, 0.85)';
    ctx.font = '700 17px Comfortaa, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✨ Сотри меня ✨', w / 2, h / 2);

    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 34;

    let drawing = false;
    let last = null;
    let moves = 0;

    // Пока палец на карточке, браузер не должен ничего листать или зумить
    const block = (e) => e.preventDefault();
    canvas.addEventListener('touchstart', block, { passive: false });
    canvas.addEventListener('touchmove', block, { passive: false });

    const pos = (e) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    canvas.addEventListener('pointerdown', (e) => {
      ensureAudio();
      drawing = true;
      last = pos(e);
      canvas.setPointerCapture(e.pointerId);
      ctx.beginPath();
      ctx.arc(last.x, last.y, 17, 0, Math.PI * 2);
      ctx.fill();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      const p = pos(e);
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      last = p;
      if (++moves % 8 === 0) checkCleared();
    });
    const stop = () => { if (drawing) { drawing = false; checkCleared(); } };
    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);

    function checkCleared() {
      if (box.classList.contains('revealed')) return;
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let clear = 0;
      let total = 0;
      for (let i = 3; i < data.length; i += 4 * 16) {
        total += 1;
        if (data[i] < 40) clear += 1;
      }
      if (clear / total > 0.5) {
        box.classList.add('revealed');
        sfx.good();
        const r = box.getBoundingClientRect();
        burst(r.left + r.width / 2, r.top + r.height / 2, 14);
        if ($$('#q3 .scratch').every((b) => b.classList.contains('revealed'))) {
          setTimeout(() => complete('q3'), 1200); // даём дочитать последний комплимент
        }
      }
    }
  }

  window.addEventListener('resize', () => {
    if (state.screen === 'q3') {
      $$('#q3 .scratch:not(.revealed)').forEach(setupScratch);
    }
  });

  /* ================= ЗАДАНИЕ 4: МИНИ-ТЕСТ ================= */
  const QUIZ = [
    {
      q: 'Сколько раз в день я о тебе думаю?',
      opts: ['Раз или два', 'Раз десять', 'Почти постоянно'],
      react: (i) => (i === 2
        ? 'Правильно. И это немного мешает мне жить 😅'
        : 'Не угадала. Правильный ответ: почти постоянно 🙈'),
    },
    {
      q: 'Что я делаю, когда приходит сообщение от тебя?',
      opts: ['Сразу открываю', 'Улыбаюсь как балбес', 'Перечитываю несколько раз'],
      react: () => 'Подвох: правильный ответ — всё сразу 😌',
    },
    {
      q: 'На что ты похожа больше всего?',
      opts: ['На солнышко ☀️', 'На котёнка 🐱', 'На самое лучшее, что со мной случалось'],
      react: (i) => (i === 2
        ? 'В точку. Хотя первые два варианта тоже правда 💛'
        : 'Тоже правда! Но главный ответ — третий 💛'),
    },
  ];
  let quizIndex = 0;

  inits.q4 = () => {
    resetDone('q4');
    quizIndex = 0;
    renderQuiz();
  };

  function renderQuiz() {
    const box = $('#quiz');
    const item = QUIZ[quizIndex];
    box.innerHTML = '';

    const step = document.createElement('div');
    step.className = 'quiz-step';
    step.textContent = `Вопрос ${quizIndex + 1} из ${QUIZ.length}`;
    const q = document.createElement('div');
    q.className = 'quiz-q';
    q.textContent = item.q;
    const opts = document.createElement('div');
    opts.className = 'quiz-opts';

    item.opts.forEach((text, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'quiz-opt';
      b.textContent = text;
      b.addEventListener('click', () => {
        ensureAudio();
        sfx.good();
        $$('.quiz-opt', opts).forEach((o) => { o.disabled = true; });
        b.classList.add('picked');
        opts.classList.add('answered');

        const react = document.createElement('div');
        react.className = 'quiz-react';
        react.textContent = item.react(i);
        box.appendChild(react);

        const last = quizIndex === QUIZ.length - 1;
        const next = document.createElement('button');
        next.type = 'button';
        next.className = 'btn btn-primary';
        next.textContent = last ? 'Готово ✓' : 'Следующий вопрос →';
        next.addEventListener('click', () => {
          sfx.tap();
          if (last) { next.remove(); complete('q4'); } else { quizIndex += 1; renderQuiz(); }
        });
        box.appendChild(next);
      });
      opts.appendChild(b);
    });

    box.append(step, q, opts);
  }

  /* ================= ЗАДАНИЕ 5: СОБЕРИ ФРАЗУ ================= */
  const PHRASE = ['Камося,', 'ты', 'мне', 'очень', 'нравишься'];

  inits.q5 = () => {
    resetDone('q5');
    $('#phraseHint').textContent = '';
    const answer = $('#phraseAnswer');
    const pool = $('#phrasePool');
    answer.innerHTML = '';
    answer.classList.remove('correct', 'shake');
    pool.innerHTML = '';
    let order = shuffle(PHRASE);
    while (order.join(' ') === PHRASE.join(' ')) order = shuffle(PHRASE);
    order.forEach((w) => pool.appendChild(makeWord(w)));
  };

  function makeWord(text) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'word';
    b.textContent = text;
    b.addEventListener('click', () => {
      const answer = $('#phraseAnswer');
      if (answer.classList.contains('correct')) return;
      ensureAudio();
      sfx.tap();
      if (b.parentElement === answer) $('#phrasePool').appendChild(b);
      else answer.appendChild(b);
      checkPhrase();
    });
    return b;
  }

  function checkPhrase() {
    const answer = $('#phraseAnswer');
    const words = $$('.word', answer).map((w) => w.textContent);
    if (words.length < PHRASE.length) return;

    // Засчитываем любой порядок, где имя в начале, а «нравишься» — в конце
    const ok = words[0] === PHRASE[0] && words[words.length - 1] === 'нравишься';
    if (ok) {
      answer.classList.add('correct');
      complete('q5');
    } else {
      sfx.bad();
      answer.classList.remove('shake');
      void answer.offsetWidth;
      answer.classList.add('shake');
      $('#phraseHint').textContent = words[0] !== PHRASE[0]
        ? 'Почти! Подсказка: начни с имени 😉'
        : 'Почти! Самое главное слово должно быть в конце 😉';
      setTimeout(() => {
        $$('.word', answer).forEach((w) => $('#phrasePool').appendChild(w));
        answer.classList.remove('shake');
      }, 900);
    }
  }

  /* ================= ФИНАЛ ================= */
  const NO_LABELS = ['Нет', 'Точно нет?', 'Подумай ещё 🥺', 'Ну пожалуйста', 'Не-а, не поймаешь', 'Кнопка устала 😅', 'Последний шанс!'];
  let noTries = 0;

  inits.final = () => {
    noTries = 0;
    const no = $('#noBtn');
    no.textContent = NO_LABELS[0];
    no.classList.remove('loose');
    no.style.left = '';
    no.style.top = '';
    $('#yesBtn').style.transform = '';
    $('#thinkBtn').hidden = true;
  };

  function dodge(e) {
    if (e) e.preventDefault();
    ensureAudio();
    const arena = $('#arena');
    const no = $('#noBtn');
    const yes = $('#yesBtn');
    noTries += 1;

    if (!no.classList.contains('loose')) {
      // Фиксируем текущую позицию, чтобы кнопка «уехала» плавно
      const ar = arena.getBoundingClientRect();
      const nr = no.getBoundingClientRect();
      no.style.left = `${nr.left - ar.left}px`;
      no.style.top = `${nr.top - ar.top}px`;
      no.classList.add('loose');
      void no.offsetWidth;
    }

    no.textContent = NO_LABELS[Math.min(noTries, NO_LABELS.length - 1)];
    const ar = arena.getBoundingClientRect();
    const maxX = Math.max(0, ar.width - no.offsetWidth);
    const maxY = Math.max(0, ar.height - no.offsetHeight);

    // Итоговый размер «Да» после увеличения (считаем сами: transform ещё анимируется)
    // «Да» растёт, но так, чтобы сверху или снизу всегда оставалось место для «Нет»
    const roomScale = (ar.height - 2 * no.offsetHeight - 16) / yes.offsetHeight;
    const scale = Math.max(1, Math.min(1 + noTries * 0.1, 1.5, roomScale));
    yes.style.transform = `scale(${scale})`;
    const yesCx = yes.offsetLeft + yes.offsetWidth / 2;
    const yesCy = yes.offsetTop + yes.offsetHeight / 2;
    const yesHalfW = (yes.offsetWidth * scale) / 2;
    const yesHalfH = (yes.offsetHeight * scale) / 2;

    // Ищем место, где «Нет» не перекрывает «Да» (лучший вариант из 40 попыток)
    let best = { x: 0, y: 0, score: -Infinity };
    for (let i = 0; i < 40; i++) {
      const x = rand(0, maxX);
      const y = rand(0, maxY);
      const dx = Math.abs(x + no.offsetWidth / 2 - yesCx) - (yesHalfW + no.offsetWidth / 2);
      const dy = Math.abs(y + no.offsetHeight / 2 - yesCy) - (yesHalfH + no.offsetHeight / 2);
      const score = Math.max(dx, dy); // > 0 — не пересекаются
      if (score > best.score) best = { x, y, score };
      if (score > 10) break;
    }
    no.style.left = `${best.x}px`;
    no.style.top = `${best.y}px`;
    sfx.flip();

    if (noTries >= 4) $('#thinkBtn').hidden = false;
  }

  const noBtn = $('#noBtn');
  noBtn.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') dodge(e); });
  noBtn.addEventListener('pointerdown', dodge);
  // Мышь/палец уже обработаны в pointerdown; клик с клавиатуры (detail === 0) тоже убегает
  noBtn.addEventListener('click', (e) => { if (e.detail === 0) dodge(e); else e.preventDefault(); });

  $('#yesBtn').addEventListener('click', () => {
    ensureAudio();
    state.answer = 'yes';
    saveState();
    sfx.win();
    setTimeout(sfx.win, 600);
    show('yes'); // салют запускается в inits.yes
  });

  $('#thinkBtn').addEventListener('click', () => {
    state.answer = 'think';
    saveState();
    sfx.tap();
    show('think');
  });

  inits.yes = () => {
    if (!reducedMotion) setTimeout(() => celebrate(true), 300);
  };

  $('#tgYes').addEventListener('click', () => openTelegram('Да! Я буду твоей девушкой 💛'));
  $('#tgThink').addEventListener('click', () => openTelegram('Я прошла твой квест 🙂 Мне нужно немного подумать'));

  if (CONFIG.signature) {
    $('#signYes').textContent = CONFIG.signature;
    $('#signThink').textContent = CONFIG.signature;
  }

  /* ================= ЗВУК / СБРОС ================= */
  const soundBtn = $('#soundBtn');
  const renderSound = () => { soundBtn.textContent = state.sound ? '🔊' : '🔇'; };
  soundBtn.addEventListener('click', () => {
    ensureAudio();
    state.sound = !state.sound;
    saveState();
    renderSound();
    sfx.tap();
  });
  renderSound();

  $('#resetBtn').addEventListener('click', () => {
    if (!confirm('Начать всё заново? Прогресс сбросится.')) return;
    try { localStorage.removeItem(STORE_KEY); } catch { /* ignore */ }
    location.reload();
  });

  /* ================= СТАРТ ================= */
  if (state.unlocked) {
    openApp();
  } else {
    setTimeout(() => $('#gateInput').focus(), 300);
  }
})();
