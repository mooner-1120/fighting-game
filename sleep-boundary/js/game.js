// 잠의 경계 — 게임 진행 (기억 → 악몽 → 거짓 각성 판별 → 낮 → … → 최종 판별)
(function () {
  'use strict';
  const SB = window.SB, R = SB.Rules, A = SB.Audio, S = SB.Story;
  const $ = (id) => document.getElementById(id);
  const wait = (ms) => new Promise((res) => setTimeout(res, ms));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const YUN = '윤 박사 (녹음)';

  // ── 렌더러 ─────────────────────────
  const canvas = $('view');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputEncoding = THREE.sRGBEncoding;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(72, 1, 0.03, 60);
  camera.rotation.order = 'YXZ';
  const fx = $('fx'), fxg = fx.getContext('2d');
  let VW = 1, VH = 1, DPR = 1;
  function resize() {
    VW = window.innerWidth; VH = window.innerHeight; DPR = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setSize(VW, VH, false);
    camera.aspect = VW / VH; camera.updateProjectionMatrix();
    fx.width = VW * DPR; fx.height = VH * DPR;
  }
  window.addEventListener('resize', resize);
  resize();

  // ── 상태 ─────────────────────────
  const P = { x: 0, y: 1.6, z: 0, yaw: 0, pitch: 0, roll: 0, bob: 0, stepD: 0 };
  let G = null;
  let room = null, corridor = null;
  const NIGHTS = R.NIGHTS;

  function newGame(photoMax) {
    const seed = (Date.now() % 2147483000) + 1;
    G = {
      seed, r: R.rng(seed), phase: 'title', modal: null, night: 0, layerIdx: 0,
      baselines: [], photos: [[], [], []], photoMax, erosion: 0, fragments: [], penalty: 0,
      marks: new Map(), cur: null, nm: null, check: null, caption: null, timeLeft: 0,
      seen: {}, scareOn: true, scareLog: {}, steps: true, hoverObj: null, final: null, anim: null, wrongJudges: 0,
    };
  }

  // ── 입력 ─────────────────────────
  const keys = new Set();
  let locked = false, noLock = false, drag = null, mouse = { x: 0, y: 0 };
  const interactive = () => G && !G.modal && ['memory', 'judge', 'nightmare', 'final', 'fake'].includes(G.phase);
  function requestLock() {
    if (noLock || locked) return;
    try {
      const p = canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => { noLock = true; updateLockHint(); });
    } catch (e) { noLock = true; }
  }
  function releaseLock() { if (locked && document.exitPointerLock) document.exitPointerLock(); }
  document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === canvas; updateLockHint(); });
  document.addEventListener('pointerlockerror', () => { noLock = true; updateLockHint(); });
  function updateLockHint() {
    $('lockHint').hidden = !(interactive() && !locked && !noLock && G.phase !== 'fake');
    document.body.classList.toggle('freeCursor', !locked);
  }

  canvas.addEventListener('mousedown', (e) => {
    if (!interactive()) return;
    if (locked) { if (e.button === 0) clickAt(0, 0); return; }
    drag = { x: e.clientX, y: e.clientY, moved: 0 };
  });
  window.addEventListener('mousemove', (e) => {
    mouse.x = (e.clientX / VW) * 2 - 1; mouse.y = -(e.clientY / VH) * 2 + 1;
    if (!G || !interactive()) return;
    if (locked) look(e.movementX, e.movementY);
    else if (drag && e.buttons & 1) { look((e.clientX - drag.x) * 1.4, (e.clientY - drag.y) * 1.4); drag.moved += Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y); drag.x = e.clientX; drag.y = e.clientY; }
  });
  window.addEventListener('mouseup', () => {
    if (drag && drag.moved < 6 && interactive()) {
      if (!noLock) requestLock();
      if (noLock) clickAt(mouse.x, mouse.y);
    }
    drag = null;
  });
  function look(dx, dy) {
    P.yaw -= dx * 0.0022; P.pitch = clamp(P.pitch - dy * 0.0022, -1.35, 1.35);
  }
  window.addEventListener('keydown', (e) => {
    if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
    if (!e.repeat) onKey(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  function onKey(code) {
    if (!G || SC) return;
    if (G.modal === 'dlg') { if (code === 'Space' || code === 'Enter' || code === 'KeyE') advanceDlg(); return; }
    if (G.modal === 'note') { if (code === 'Tab' || code === 'KeyQ' || code === 'Escape') closeNote(); return; }
    if (G.modal === 'reveal') { if (code === 'Space' || code === 'Enter') $('revealBtn').click(); return; }
    if (G.modal === 'choice') { if (code === 'Escape' && G.choiceCancel) closeChoice(G.choiceCancel); return; }
    if (G.modal) return;
    const ph = G.phase;
    if ((code === 'Tab' || code === 'KeyQ') && ['memory', 'judge', 'final'].includes(ph)) return openNote();
    if (ph === 'memory') {
      if (code === 'KeyC') return takePhoto();
      if (code === 'KeyE' && ['bed', 'pillow', 'blanket'].includes(G.hoverObj)) return askSleep();
    }
    if ((ph === 'nightmare' || ph === 'judge') && CHECK_KEYS[code]) return startCheck(CHECK_KEYS[code]);
    if (ph === 'nightmare' && code === 'KeyE') return nightmareInteract();
    if (ph === 'judge' && code === 'Enter') return askDeclare();
    if (ph === 'final') {
      const d = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4 }[code];
      if (d != null) return showFinalRoom(d);
      if (code === 'Enter') return askFinal();
    }
  }
  const CHECK_KEYS = { KeyF: 'finger', KeyR: 'text', KeyT: 'clock', KeyN: 'nose' };

  // ── 이동·충돌 ─────────────────────────
  function move(dt, speed) {
    const f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const s = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    if (!f && !s) { P.bob *= 0.9; return 0; }
    const sp = (speed * dt) / Math.hypot(f, s), sn = Math.sin(P.yaw), cs = Math.cos(P.yaw);
    const dx = (-sn * f + cs * s) * sp, dz = (-cs * f - sn * s) * sp;
    const ox = P.x, oz = P.z;
    tryMove(dx, 0); tryMove(0, dz);
    const d = Math.hypot(P.x - ox, P.z - oz);
    P.stepD += d;
    P.bob = Math.sin(P.stepD * 5.2) * 0.025;
    if (P.stepD > 0.62) { P.stepD = 0; if (G.steps) A.step(); }
    return d;
  }
  function tryMove(dx, dz) {
    const nx = P.x + dx, nz = P.z + dz, r = 0.2;
    if (G.phase === 'nightmare') { P.x = clamp(nx, -corridor.HW + 0.28, corridor.HW - 0.28); P.z = nz; return; }
    if (!room) return;
    const b = room.bounds;
    if (nx < b.x0 || nx > b.x1 || nz < b.z0 || nz > b.z1) return;
    for (const c of room.colliders) if (nx > c.x0 - r && nx < c.x1 + r && nz > c.z0 - r && nz < c.z1 + r) return;
    P.x = nx; P.z = nz;
  }

  // ── 방 ─────────────────────────
  function loadRoom(state, mode, time) {
    if (SC) { if (SC.m) scene.remove(SC.m); SC = null; P.roll = 0; }
    if (room) { scene.remove(room.group); SB.Room.dispose(room); }
    if (corridor) scene.remove(corridor.group);
    room = SB.Room.build(state, { mode, time });
    scene.add(room.group);
    scene.fog = null;
    scene.background = new THREE.Color(0x000000);
    clearMarks();
  }
  function setPlayer(x, z, yaw, pitch) { P.x = x; P.z = z; P.yaw = yaw; P.pitch = pitch || 0; P.y = 1.6; P.roll = 0; }

  const ray = new THREE.Raycaster();
  function pickAt(nx, ny) {
    if (!room) return null;
    ray.setFromCamera({ x: nx, y: ny }, camera);
    ray.far = 6;
    const hit = ray.intersectObjects(room.picks, false)[0];
    if (!hit) return null;
    return { obj: SB.Room.objOf(hit.object), point: hit.point, normal: hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new THREE.Vector3(0, 1, 0) };
  }

  // 표시(이상함)
  let ringTex = null;
  function ring() {
    if (ringTex) return ringTex;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    g.strokeStyle = '#ff4a3d'; g.lineWidth = 7; g.beginPath(); g.arc(32, 32, 24, 0, 7); g.stroke();
    g.fillStyle = '#ff4a3d'; g.beginPath(); g.arc(32, 32, 6, 0, 7); g.fill();
    ringTex = new THREE.CanvasTexture(c);
    return ringTex;
  }
  function clearMarks() {
    if (G) { G.marks.forEach((s) => s.parent && s.parent.remove(s)); G.marks.clear(); }
    renderMarks();
  }
  function clickAt(nx, ny) {
    if (G.phase !== 'judge') return;
    const h = pickAt(nx, ny);
    if (!h || !h.obj) return;
    if (G.marks.has(h.obj)) { const s = G.marks.get(h.obj); scene.remove(s); G.marks.delete(h.obj); A.unmark(); }
    else {
      if (G.marks.size >= 6) return setCaption('표시는 여섯 곳까지만 할 수 있다.');
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ring(), depthTest: false, transparent: true }));
      s.scale.set(0.16, 0.16, 0.16); s.renderOrder = 10;
      s.position.copy(h.point).addScaledVector(h.normal, 0.03);
      scene.add(s); G.marks.set(h.obj, s); A.mark();
    }
    renderMarks();
  }
  function renderMarks() {
    const el = $('marks');
    if (!G || G.phase !== 'judge' || !G.marks.size) { el.hidden = true; return; }
    el.hidden = false;
    el.textContent = '표시: ' + [...G.marks.keys()].map((k) => R.NAMES[k] || k).join(', ');
  }

  // ── HUD ─────────────────────────
  function hud() {
    const ph = G ? G.phase : 'title';
    $('hud').hidden = !G || ['title', 'ending'].includes(ph);
    if (!G) return;
    const n = G.night + 1;
    const label = {
      memory: `${n}일째 밤 · 기억하기`, nightmare: `${n}일째 밤 · 악몽`, judge: `${n}일째 아침? · 판별`,
      final: '마지막 판별', fake: `${n}일째 아침`, story: '', trans: '', collapse: '', wake: `${n}일째 아침?`, sedate: '',
    }[ph] || '';
    $('phase').textContent = label;
    $('timer').hidden = ph !== 'memory';
    if (ph === 'memory') {
      const t = Math.max(0, Math.ceil(G.timeLeft));
      $('timer').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
      $('timer').classList.toggle('low', t <= 20);
    }
    $('photos').hidden = ph !== 'memory';
    $('photos').textContent = `사진 ${G.photos[G.night] ? G.photos[G.night].length : 0}/${G.photoMax}`;
    $('checks').hidden = ph !== 'judge';
    if (G.cur) $('checks').textContent = `현실 점검 ${G.cur.checksLeft}/2`;
    $('erosion').style.setProperty('--v', G.erosion / 100);
    $('erosionWrap').hidden = ['story', 'title'].includes(ph);
    $('awareWrap').hidden = ph !== 'nightmare';
    if (G.nm) $('aware').style.setProperty('--v', clamp(G.nm.aware / G.nm.need, 0, 1));
    $('frag').textContent = `기억 조각 ${G.fragments.length}/${R.FRAGMENTS_NEEDED}`;
    $('cross').hidden = !(locked && interactive());
    $('lockHint').hidden = !(interactive() && !locked && !noLock && ph !== 'fake');
    if (ph !== 'nightmare') $('interact').hidden = true;
    // 호버 라벨
    const hl = $('hoverLabel');
    if (G.hoverObj && (G.hoverObj !== 'room' || ph === 'judge') && (ph === 'memory' || ph === 'judge' || ph === 'final') && !G.modal) {
      hl.hidden = false;
      hl.textContent = (R.NAMES[G.hoverObj] || '') + (ph === 'judge' && G.marks.has(G.hoverObj) ? ' · 표시됨' : '');
      if (locked) { hl.style.left = '50%'; hl.style.top = 'calc(50% + 22px)'; }
      else { hl.style.left = ((mouse.x + 1) / 2) * VW + 'px'; hl.style.top = ((1 - mouse.y) / 2) * VH + 22 + 'px'; }
    } else hl.hidden = true;
  }
  function setHint(t) { $('hint').textContent = t || ''; }
  let capTimer = null;
  function setCaption(t, ms) {
    const c = $('caption'); c.textContent = t; c.classList.add('on');
    clearTimeout(capTimer); capTimer = setTimeout(() => c.classList.remove('on'), ms || 3200);
  }
  function fade(color, to, ms) {
    const f = $('fade'); f.style.transition = `opacity ${ms}ms ease`; f.style.background = color;
    f.style.opacity = to;
    return wait(ms + 30);
  }
  function addErosion(v) { G.erosion = clamp(G.erosion + v, 0, 100); }

  // ── 대화 ─────────────────────────
  let dlgLines = [], dlgDone = null;
  function say(lines, then) {
    releaseLock();
    dlgLines = lines.slice(); dlgDone = then; G.modal = 'dlg';
    $('dlg').hidden = false;
    advanceDlg();
  }
  function advanceDlg() {
    if (!dlgLines.length) {
      $('dlg').hidden = true; G.modal = null; updateLockHint();
      const f = dlgDone; dlgDone = null; if (f) f();
      return;
    }
    const l = dlgLines.shift();
    $('dlgWho').textContent = l.who || '';
    $('dlgWho').hidden = !l.who;
    $('dlgText').textContent = l.text;
    $('dlg').classList.toggle('narr', !l.who);
    if (l.who) A.voice();
  }
  $('dlg').addEventListener('click', () => advanceDlg());

  // 선택 모달
  function choose(title, body, options, cancel) {
    releaseLock();
    G.modal = 'choice'; G.choiceCancel = cancel || null;
    $('choiceTitle').textContent = title;
    $('choiceBody').textContent = body || '';
    $('choiceBody').hidden = !body;
    const box = $('choiceBtns'); box.innerHTML = '';
    options.forEach((o) => {
      const b = document.createElement('button');
      b.textContent = o.label; b.className = o.cls || '';
      b.addEventListener('click', () => closeChoice(o.fn));
      box.appendChild(b);
    });
    $('choice').hidden = false;
  }
  function closeChoice(fn) { $('choice').hidden = true; G.modal = null; updateLockHint(); if (fn) fn(); }

  function reveal(title, html, btn, then) {
    releaseLock();
    G.modal = 'reveal';
    $('revealTitle').textContent = title;
    $('revealBody').innerHTML = html;
    $('revealBtn').textContent = btn || '계속';
    $('revealBtn').onclick = () => { $('reveal').hidden = true; G.modal = null; updateLockHint(); then && then(); };
    $('reveal').hidden = false;
  }
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ── 기억 노트 ─────────────────────────
  function notePhotos() {
    if (G.phase === 'final') return { title: '기억 노트 — 첫날 밤', list: G.photos[0] };
    const list = (G.photos[G.night] || []).slice();
    if (G.phase === 'judge' && G.cur && G.cur.altered) list[G.cur.altered.idx] = { url: G.cur.altered.url };
    return { title: `기억 노트 — ${G.night + 1}일째 밤`, list };
  }
  function openNote() {
    releaseLock();
    G.modal = 'note';
    const { title, list } = notePhotos();
    $('noteTitle').textContent = title;
    const box = $('noteImgs'); box.innerHTML = '';
    for (let i = 0; i < G.photoMax; i++) {
      const d = document.createElement('figure');
      if (list[i]) { const im = new Image(); im.src = list[i].url; im.alt = `사진 ${i + 1}`; d.appendChild(im); }
      else { d.className = 'empty'; d.textContent = '빈 칸'; }
      const cap = document.createElement('figcaption'); cap.textContent = `${i + 1}`; d.appendChild(cap);
      box.appendChild(d);
    }
    $('note').hidden = false;
    // 갑툭튀: 침식이 높으면 사진 속에 그것이 찍혀 있다
    if (G.phase === 'judge' && G.scareOn && G.erosion >= 35 && G.scareLog.note !== G.night && G.r() < 0.5) {
      const figs = [...box.querySelectorAll('figure:not(.empty)')];
      if (figs.length) {
        G.scareLog.note = G.night;
        const gh = document.createElement('div'); gh.className = 'ghost'; gh.innerHTML = GHOST_SVG;
        G.r.pick(figs).appendChild(gh);
        setTimeout(() => { A.scare(); gh.classList.add('lunge'); }, 650);
        setTimeout(() => gh.remove(), 1100);
      }
    }
  }
  function closeNote() { $('note').hidden = true; G.modal = null; updateLockHint(); }
  $('noteClose').addEventListener('click', closeNote);

  function snapshot() {
    const src = renderer.domElement, c = document.createElement('canvas');
    c.width = 480; c.height = 270;
    const g = c.getContext('2d');
    const sa = src.width / src.height, ta = c.width / c.height;
    let sw = src.width, sh = src.height, sx = 0, sy = 0;
    if (sa > ta) { sw = sh * ta; sx = (src.width - sw) / 2; } else { sh = sw / ta; sy = (src.height - sh) / 2; }
    g.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85);
  }
  function takePhoto() {
    const list = G.photos[G.night];
    if (list.length >= G.photoMax) return setCaption(`사진은 ${G.photoMax}장까지만 남길 수 있다. 나머지는 외워야 한다.`);
    applyCamera();
    renderer.render(scene, camera);
    list.push({ url: snapshot(), pose: { x: P.x, y: P.y, z: P.z, yaw: P.yaw, pitch: P.pitch, aspect: camera.aspect } });
    A.shutter();
    const f = $('flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
    setCaption(`찰칵. 기억 노트에 저장했다 (${list.length}/${G.photoMax}).`, 1800);
  }

  // 악의적 변화: 사진 노트 속 사진 한 장을 바꿔 놓는다
  function renderStateFrom(state, pose) {
    const tmp = new THREE.Scene(); tmp.background = new THREE.Color(0);
    const rm = SB.Room.build(state, { mode: 'night' }); tmp.add(rm.group);
    const cam = new THREE.PerspectiveCamera(72, pose.aspect, 0.03, 60); cam.rotation.order = 'YXZ';
    cam.position.set(pose.x, pose.y, pose.z); cam.rotation.set(pose.pitch, pose.yaw, 0);
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    cam.aspect = camera.aspect; cam.updateProjectionMatrix();
    renderer.render(tmp, cam);
    const url = snapshot();
    SB.Room.dispose(rm);
    return { url, rm, cam };
  }
  function alterPhoto() {
    const list = G.photos[G.night];
    if (!list.length) return;
    const base = G.baselines[G.night];
    const cands = ['curtain_color', 'blanket_color', 'frame1_gone', 'rug_color', 'chair_move', 'vase_color', 'plant_gone', 'wardrobe_ajar', 'frame2_turn', 'cup_move'];
    const v = new THREE.Vector3();
    for (const idx of G.r.shuffle(list.map((_, i) => i))) {
      const pose = list[idx].pose;
      const probe = SB.Room.build(base, { mode: 'night' });
      const cam = new THREE.PerspectiveCamera(72, pose.aspect, 0.03, 60); cam.rotation.order = 'YXZ';
      cam.position.set(pose.x, pose.y, pose.z); cam.rotation.set(pose.pitch, pose.yaw, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      probe.group.updateMatrixWorld(true);
      for (const id of G.r.shuffle(cands)) {
        const ch = R.byId[id], g = probe.objects[ch.obj];
        if (!g || (ch.ok && !ch.ok(base))) continue;
        new THREE.Box3().setFromObject(g).getCenter(v);
        v.project(cam);
        if (Math.abs(v.x) < 0.85 && Math.abs(v.y) < 0.85 && v.z < 1) {
          const st = R.clone(base); ch.apply(st, G.r);
          const out = renderStateFrom(st, pose);
          G.cur.altered = { idx, url: out.url, text: ch.text };
          SB.Room.dispose(probe);
          return;
        }
      }
      SB.Room.dispose(probe);
    }
  }

  // ── 흐름: 시작 ─────────────────────────
  function startGame(photoMax) {
    A.init();
    newGame(photoMax);
    $('title').hidden = true;
    G.phase = 'story';
    loadRoom(R.baseState(), 'night');
    setPlayer(0.9, 1.5, 0.45, -0.05);
    A.setAmbience('room'); A.setTick('normal');
    fade('#000', 0, 1200);
    say(S.intro, () => startMemory(0));
  }

  function startMemory(n) {
    G.night = n; G.layerIdx = 0; G.cur = null; G.nm = null;
    const base = n === 0 ? R.baseState() : R.clinicRearrange(G.baselines[n - 1], n + 1, G.r);
    G.baselines[n] = base; G.photos[n] = [];
    loadRoom(base, 'night');
    setPlayer(0.9, 1.5, 0.45, -0.05);
    G.timeLeft = Math.max(60, NIGHTS[n].memory - G.penalty);
    const pen = G.penalty; G.penalty = 0;
    G.steps = true;
    A.setAmbience('room'); A.setTick('normal');
    G.phase = 'story';
    fade('#000', 0, 900);
    const lines = n === 0 ? S.memory1 : [{ who: YUN, text: `${n + 1}일째 밤입니다. 기억할 시간은 ${G.timeLeft}초${pen ? ' — 진정제 때문에 평소보다 짧습니다' : ''}. 어제의 방과 같다고 믿지 마세요.` }];
    say(lines, () => {
      G.phase = 'memory';
      setHint('WASD 이동 · 마우스 시점 · C 사진 · Tab 기억 노트 · 침대를 보고 E 잠들기');
    });
  }

  function askSleep() {
    choose('잠들까?', `남은 시간 ${Math.ceil(G.timeLeft)}초. 잠들면 다시 이 방을 볼 수 없다.`, [
      { label: '잠든다', cls: 'primary', fn: goSleep },
      { label: '더 둘러본다', fn: null },
    ], () => {});
  }

  async function goSleep(forced) {
    G.phase = 'trans'; releaseLock(); setHint('');
    if (forced) setCaption('졸음이 쏟아진다…', 2400);
    A.setTick('none');
    await fade('#000', 1, 1600);
    setCaption('눈을 감는다.', 1800);
    await wait(1400);
    startNightmare({ short: false });
  }

  // ── 악몽 ─────────────────────────
  function startNightmare(opts) {
    if (room) { scene.remove(room.group); SB.Room.dispose(room); room = null; }
    clearMarks();
    if (!corridor) corridor = SB.Corridor.build();
    scene.add(corridor.group);
    scene.fog = new THREE.Fog(0x050607, 1.2, 15);
    scene.background = new THREE.Color(0x050607);
    corridor.exit.visible = false;
    setPlayer(0, 0, 0, 0);
    const night = NIGHTS[G.night];
    G.nm = {
      opts, aware: 0, need: opts.short ? 70 : 100, used: {}, shadowZ: 16, exitOpen: false, exitZ: 0, exitSide: 1,
      quizUsed: false, disguised: night.disguisedCheck ? G.r.pick(['finger', 'text', 'clock', 'nose']) : null,
      chase: night.chase, moving: false,
    };
    corridor.shadow.position.set(0, 0, G.nm.shadowZ);
    corridor.update(0, 0);
    G.steps = false;
    A.setAmbience('dream'); A.setTick('none');
    G.phase = 'nightmare';
    fade('#000', 0, 1400);
    setHint('WASD 이동 · F 손가락 · R 글자 · T 시계 · N 숨 — 점검 사이에 걸어서 거리를 벌려라');
    const tut = [];
    if (!G.seen.nm1) { G.seen.nm1 = true; tut.push(...S.nightmare1); }
    if (G.night >= 1 && !G.seen.imagine) { G.seen.imagine = true; tut.push(...S.imagine); }
    if (opts.short) setCaption('다시 그 복도다.', 2500);
    if (tut.length) say(tut, () => {});
  }

  function updateNightmare(dt) {
    const nm = G.nm;
    const sh = corridor.shadow;
    nm.moving = false;
    if (G.check && G.check.where === 'nightmare') { nm.shadowZ += Math.sign(P.z - nm.shadowZ) * nm.chase * dt; nm.moving = true; }
    else if (!G.modal) move(dt, 2.3);
    if (nm.exitOpen && !G.modal) { nm.shadowZ += Math.sign(P.z - nm.shadowZ) * 0.9 * dt; nm.moving = true; }
    // 너무 멀어지면 안개 가장자리로 따라온다
    const dz = nm.shadowZ - P.z;
    if (Math.abs(dz) > 20) nm.shadowZ = P.z + Math.sign(dz) * 20;
    sh.position.set(0, 0, nm.shadowZ);
    sh.rotation.y = Math.atan2(P.x - sh.position.x, P.z - nm.shadowZ);
    const dist = Math.hypot(P.x, P.z - nm.shadowZ);
    A.setHeart(clamp(1 - (dist - 1.5) / 11, 0, 1));
    A.setWhisper(nm.moving);
    nm.vign = clamp(1 - (dist - 1.2) / 12, 0, 1);
    corridor.update(P.z, dt);
    if (dist < 1.1 && G.phase === 'nightmare') return caught();
    // 상호작용 안내
    let hint = '';
    if (nm.exitOpen && Math.hypot(P.x - corridor.exit.position.x, P.z - nm.exitZ) < 1.6) hint = 'E — 307호 문을 연다';
    else if (!nm.exitOpen && !nm.quizUsed && G.night >= 1) {
      const d = corridor.nearestDoor(P.x, P.z);
      if (d && d.d < 1.3) hint = nm.aware >= 40 ? `E — ${d.num}호 문 너머를 내 병실이라고 믿는다 (침식 +)` : '자각이 부족하다. 지금 문을 열면 그냥 복도다.';
    }
    $('interact').textContent = hint; $('interact').hidden = !hint;
  }

  async function caught() {
    G.phase = 'trans'; G.check = null;
    A.setWhisper(false); A.setHeart(0); A.caught();
    $('interact').hidden = true;
    if (G.scareOn) { G.flashFace = true; A.scare(); await wait(380); G.flashFace = false; }
    await fade('#000', 1, 160);
    addErosion(20);
    setCaption(`강제 각성 — 침식 +20. 같은 밤을 처음부터 다시 꾼다.`, 3200);
    await wait(2400);
    if (G.erosion >= 100) return ending('erosion');
    startNightmare(G.nm.opts);
  }

  function openExit() {
    const nm = G.nm;
    nm.exitOpen = true;
    const dir = -Math.cos(P.yaw) <= 0 ? -1 : 1;
    nm.exitZ = P.z + dir * 9; nm.exitSide = G.r() < 0.5 ? -1 : 1;
    corridor.setExit(nm.exitZ, nm.exitSide);
    A.door();
    setCaption('어딘가에서 문이 열렸다. 307호. 그리고 — 그것이 움직이기 시작했다.', 3800);
  }

  function nightmareInteract() {
    const nm = G.nm;
    if (nm.exitOpen && Math.hypot(P.x - corridor.exit.position.x, P.z - nm.exitZ) < 1.6) return wake();
    if (nm.exitOpen || nm.quizUsed || G.night < 1) return;
    const d = corridor.nearestDoor(P.x, P.z);
    if (!d || d.d > 1.3 || nm.aware < 40) return;
    const q = R.quiz(G.baselines[G.night], G.r);
    releaseLock();
    G.modal = 'quiz';
    $('quizQ').textContent = q.q;
    const box = $('quizOpts'); box.innerHTML = '';
    q.options.forEach((o) => {
      const b = document.createElement('button');
      if (o.color) { b.className = 'swatch'; b.style.background = o.color; b.setAttribute('aria-label', '색 견본'); }
      else b.textContent = o.label;
      b.addEventListener('click', () => answerQuiz(o.correct));
      box.appendChild(b);
    });
    $('quiz').hidden = false;
  }
  $('quizCancel').addEventListener('click', () => { $('quiz').hidden = true; G.modal = null; updateLockHint(); });
  function answerQuiz(ok) {
    $('quiz').hidden = true; G.modal = null; updateLockHint();
    const nm = G.nm; nm.quizUsed = true;
    if (ok) {
      addErosion(8);
      setCaption('문 너머에 307호가 있다. 기억이 길을 열었다. (침식 +8)', 2600);
      A.door();
      if (G.erosion >= 100) return ending('erosion');
      wake();
    } else {
      addErosion(12);
      nm.shadowZ = P.z + Math.sign(nm.shadowZ - P.z) * Math.max(1.6, Math.abs(nm.shadowZ - P.z) - 6);
      A.sting();
      setCaption('문을 열자 — 또 복도다. 기억이 틀렸다. 그것이 바로 뒤에 있다. (침식 +12)', 3400);
      if (G.erosion >= 100) return ending('erosion');
    }
  }

  // ── 현실 점검 ─────────────────────────
  const BAND = '한서윤 · 307호', BAND_ALT = ['한서운 · 307호', '한서윤 · 3O7호', '한서윤 · 370호', '한서윤 · 307흐'];
  function startCheck(type) {
    if (G.check) return;
    let abnormal;
    if (G.phase === 'judge') {
      if (G.cur.checksLeft <= 0) return setCaption('점검은 깨어난 직후 두 번까지만 할 수 있다. 이제 기억을 믿어야 한다.');
      G.cur.checksLeft--;
      abnormal = R.checkAbnormal(G.cur.isDream, NIGHTS[G.night].judgeDisguise, G.r);
    } else {
      abnormal = G.nm.disguised !== type;
    }
    G.check = {
      type, t: 0, dur: type === 'nose' ? 2.8 : 2.4, abnormal, where: G.phase,
      alt: G.r.pick(BAND_ALT), time: G.phase === 'judge' ? '06:52' : '03:3' + G.r.int(10),
    };
    A.check();
    if (type === 'nose') A.breath(!abnormal);
  }
  const RESULT = {
    finger: ['손가락이 여섯 개다. — 꿈이다.', '하나, 둘, 셋, 넷, 다섯. 정상이다'],
    text: ['다시 읽자 글자가 바뀌었다. — 꿈이다.', '두 번 읽어도 같다. 정상이다'],
    clock: ['숫자가 녹아내린다. — 꿈이다.', '시간이 제대로 흐른다. 정상이다'],
    nose: ['코를 막았는데 숨이 쉬어진다. — 꿈이다.', '숨이 막힌다. 정상이다'],
  };
  function finishCheck() {
    const c = G.check; G.check = null;
    const msg = c.abnormal ? RESULT[c.type][0] : RESULT[c.type][1] + (c.where === 'nightmare' ? '…?' : '.');
    setCaption(msg, 3000);
    if (c.where === 'nightmare' && G.phase === 'nightmare') {
      const nm = G.nm;
      if (c.abnormal) { nm.aware += nm.used[c.type] ? 15 : 40; nm.used[c.type] = true; }
      if (nm.aware >= nm.need && !nm.exitOpen) setTimeout(() => G.phase === 'nightmare' && openExit(), 900);
    }
  }

  // ── 깨어남 + 판별 ─────────────────────────
  async function wake() {
    G.phase = 'trans'; G.check = null;
    A.setWhisper(false); A.setHeart(0);
    $('interact').hidden = true;
    await fade('#f4f1ea', 1, 900);
    await wait(500);
    beginAwaken();
  }

  function beginAwaken() {
    const n = G.night, spec = NIGHTS[n].layers[G.layerIdx];
    let state, changes = [];
    if (spec.dream) { const L = R.makeLayer(G.baselines[n], spec, G.r); state = L.state; changes = L.changes; }
    else state = R.clone(G.baselines[n]);
    R.applyTraces(state, G.erosion);
    G.cur = { spec, state, changes, isDream: !!spec.dream, checksLeft: 2, altered: null };
    armScares();
    if (spec.photo) alterPhoto();
    loadRoom(state, 'morning');
    G.steps = spec.dream ? !!spec.steps : true;
    A.setAmbience('room'); A.setTick(spec.dream ? spec.tick : 'normal');
    const hw = 2.5 * state.scale;
    G.anim = { t: 0, dur: 2.2, from: [-hw + 0.55, 0.78, -2.25, 1.25], to: [-hw + 1.55, 1.6, -1.15, 0], yaw: -2.3 };
    setPlayer(-hw + 0.55, -2.25, -2.3, 1.25); P.y = 0.78;
    G.phase = 'wake';
    fade('#f4f1ea', 0, 1600);
    setHint('');
  }

  function enterJudge() {
    G.phase = 'judge';
    setHint('클릭: 이상한 곳 표시 · F/R/T/N 현실 점검(2회) · Tab 기억 노트 · Enter 판정');
    const tut = [];
    if (!G.seen.judge) { G.seen.judge = true; tut.push(...S.judge1); }
    if (G.cur.state.traces.footprints && !G.seen.traces) { G.seen.traces = true; tut.push(...S.traces); }
    if (tut.length) say(tut, () => {});
  }

  function askDeclare() {
    const m = [...G.marks.keys()].map((k) => R.NAMES[k] || k);
    choose('이 방은…', m.length ? `표시한 곳: ${m.join(', ')}` : '아무 곳도 표시하지 않았다.', [
      { label: '여기는 현실이다', cls: 'primary', fn: () => declare(false) },
      { label: '아직 꿈이다', cls: 'danger', fn: () => declare(true) },
      { label: '조금 더 본다', fn: null },
    ], () => {});
  }

  function changeList(res) {
    const li = (id, ok) => `<li class="${ok ? 'ok' : 'miss'}"><b>${ok ? '찾음' : '놓침'}</b> ${esc(R.byId[id].text)}</li>`;
    let h = '';
    if (res.found.length + res.missed.length) h += '<ul class="changes">' + res.found.map((id) => li(id, true)).join('') + res.missed.map((id) => li(id, false)).join('') + '</ul>';
    if (res.wrong.length) h += `<p class="dim">헛짚은 곳: ${esc(res.wrong.map((k) => R.NAMES[k] || k).join(', '))}${G.cur.state.traces.footprints && res.wrong.some((w) => w === 'footprints' || w === 'sign') ? ' — 꿈의 흔적은 현실에도 남는다' : ''}</p>`;
    if (G.cur.altered) h += `<p class="warn">기억 노트의 사진 ${G.cur.altered.idx + 1}번도 고쳐져 있었다: ${esc(G.cur.altered.text)}. 방은 그대로였다.</p>`;
    return h;
  }

  async function declare(dream) {
    const res = R.judge(G.cur.isDream, G.cur.changes, dream, [...G.marks.keys()]);
    G.phase = 'trans'; releaseLock(); setHint('');
    if (res.kind === 'dream-dream') {
      await collapse();
      let h = changeList(res);
      if (res.fragment && G.fragments.length < S.fragments.length) {
        const f = S.fragments[G.fragments.length]; G.fragments.push(f); A.chime();
        h += `<blockquote>기억 조각 ${G.fragments.length}/${R.FRAGMENTS_NEEDED}<br>${esc(f)}</blockquote>`;
      } else if (!res.found.length) h += '<p class="dim">방이 무너졌지만, 무엇이 달랐는지 짚지 못해 기억 조각은 흐릿하게 사라졌다. (달라진 곳을 하나 이상 표시해야 조각을 얻는다)</p>';
      reveal('꿈이었다', h + '<p>방이 무너지고 — 한 층 위에서 다시 눈을 뜬다.</p>', '눈을 뜬다', () => { G.layerIdx++; beginAwaken(); });
    } else if (res.kind === 'real-real') {
      A.chime();
      let h = '<p>시계 초침이 또박또박 움직인다. 복도에서 아침 배식 카트 소리가 난다.</p>';
      if (res.wrong.length) h += changeList(res);
      reveal('현실이다', h, '낮으로', nextDay);
    } else if (res.kind === 'dream-real') {
      G.wrongJudges++;
      addErosion(15);
      fakeDaily(res);
    } else {
      G.wrongJudges++;
      addErosion(5);
      G.penalty = 45;
      G.phase = 'sedate';
      A.sting();
      say(S.sedate, () => {
        if (G.erosion >= 100) return ending('erosion');
        reveal('현실을 꿈으로 착각했다', '<p>진정제를 맞았다. 오늘 밤 기억할 시간이 45초 줄어든다. (침식 +5)</p>' + (res.wrong.length ? changeList(res) : ''), '낮으로', nextDay);
      });
    }
  }

  async function collapse() {
    G.phase = 'collapse';
    A.rumble();
    const parts = Object.values(room.objects);
    parts.forEach((g) => { g.userData.v = new THREE.Vector3((Math.random() - 0.5) * 1.6, Math.random() * 1.2 - 0.2, (Math.random() - 0.5) * 1.6); g.userData.w = (Math.random() - 0.5) * 3; });
    G.anim = { t: 0, collapse: parts };
    fade('#f4f1ea', 1, 2200);
    await wait(2300);
    G.anim = null;
  }

  // 가짜 일상: 처음엔 평범하다가 한 문장씩 어긋난다
  function fakeDaily(res) {
    G.phase = 'fake';
    G.fake = { t: 0, lines: S.fake.slice(), res };
    const hw = 2.5 * G.cur.state.scale;
    setPlayer(-hw + 1.3, -1.3, -2.1, -0.05);
    A.setAmbience('fake'); A.setTick('irregular');
    setCaption('…그래, 여기는 현실이다. 평범한 아침이다.', 2600);
  }
  function updateFake(dt) {
    const f = G.fake; f.t += dt;
    while (f.lines.length && f.t >= f.lines[0][0]) {
      const [, who, text] = f.lines.shift();
      $('sub').hidden = false; $('subWho').textContent = who; $('subText').textContent = text;
      if (who) A.voice();
    }
    if (f.t > 9) A.setTick('none');
    if (f.t > 16 && room) {
      const k = (f.t - 16) / 9;
      room.group.scale.set(1 + k * 0.12, 1 - k * 0.1, 1 + k * 0.9);
      room.lights.children.forEach((l) => { if (l.isLight) l.intensity *= 0.985; });
      P.roll = Math.sin(f.t * 0.7) * 0.12 * k;
      f.red = k;
    }
    if (f.t > 25 && !f.done) {
      f.done = true;
      (async () => {
        await fade('#000', 1, 1400);
        $('sub').hidden = true; f.red = 0; P.roll = 0;
        if (G.erosion >= 100) return ending('erosion');
        reveal('꿈을 현실로 착각했다', changeList(f.res) + '<p>가짜 일상이 무너졌다. 다시 악몽으로 떨어진다. (침식 +15)</p>', '다시 잠든다', () => startNightmare({ short: true }));
      })();
    }
  }

  function nextDay() {
    G.night++; G.layerIdx = 0; G.cur = null;
    if (G.night >= NIGHTS.length) return startFinal();
    G.phase = 'story';
    const stat = { who: '', text: `기억 조각 ${G.fragments.length}/${R.FRAGMENTS_NEEDED} · 침식 ${Math.round(G.erosion)}%` };
    fade('#000', 0.82, 800);
    say([stat, ...S['day' + (G.night + 1)]], () => startMemory(G.night));
  }

  // ── 최종 판별 ─────────────────────────
  function startFinal() {
    G.phase = 'story';
    fade('#000', 0.85, 800);
    say(S.final, () => {
      choose('마지막 선택', '깨어나면 사고의 기억과 마주해야 한다. 여기에 머물면 아무것도 아프지 않다.', [
        { label: '첫날의 방을 찾는다', cls: 'primary', fn: beginFinalRooms },
        { label: '여기에 머문다', fn: () => ending('stay', '서윤은 문을 찾지 않기로 했다.') },
      ]);
    });
  }
  function beginFinalRooms() {
    G.final = { rooms: R.finalRooms(G.baselines, G.r), idx: 0 };
    G.phase = 'final';
    $('finalBar').hidden = false;
    renderFinalBar();
    showFinalRoom(0);
    fade('#000', 0, 900);
    setHint('1~5 방 바꾸기 · Tab 첫날 밤의 사진 · Enter 이 방을 고른다');
    say([{ who: YUN, text: '거의 똑같은 방 다섯 개입니다. 입원 첫날 밤, 서윤 씨가 처음 외운 방은 하나뿐입니다.' }], () => {});
  }
  function renderFinalBar() {
    const box = $('finalRooms'); box.innerHTML = '';
    G.final.rooms.forEach((_, i) => {
      const b = document.createElement('button');
      b.textContent = String(i + 1);
      b.className = i === G.final.idx ? 'on' : '';
      b.addEventListener('click', () => showFinalRoom(i));
      box.appendChild(b);
    });
  }
  function showFinalRoom(i) {
    G.final.idx = i;
    loadRoom(G.final.rooms[i].state, 'night');
    setPlayer(0.9, 1.5, 0.45, -0.05);
    A.blip();
    renderFinalBar();
    setCaption(`${i + 1}번 방`, 1200);
  }
  $('finalPick').addEventListener('click', () => askFinal());
  function askFinal() {
    if (G.modal) return;
    choose(`${G.final.idx + 1}번 방`, '이 방이 입원 첫날 밤의 방인가?', [
      { label: '이 방이다', cls: 'primary', fn: () => finalPick(G.final.idx) },
      { label: '다시 본다', fn: null },
    ], () => {});
  }
  function finalPick(i) {
    const rm = G.final.rooms[i];
    $('finalBar').hidden = true;
    if (rm.correct && G.fragments.length >= R.FRAGMENTS_NEEDED) return ending('awake');
    if (rm.correct) return ending('stay', `방은 맞았다. 그러나 문을 열자 그 너머가 기억나지 않았다. 기억 조각이 부족했다 (${G.fragments.length}/${R.FRAGMENTS_NEEDED}).`);
    ending('stay', '고른 방은 ' + rm.why);
  }

  // ── 엔딩 ─────────────────────────
  async function ending(kind, note) {
    G.phase = 'ending'; G.check = null; releaseLock();
    A.setWhisper(false); A.setHeart(0);
    $('interact').hidden = true; $('finalBar').hidden = true; $('sub').hidden = true;
    ['dlg', 'choice', 'reveal', 'note', 'quiz'].forEach((id) => { $(id).hidden = true; });
    G.modal = null;
    const e = S.endings[kind];
    await fade(kind === 'awake' ? '#f6f3ec' : kind === 'erosion' ? '#2a0707' : '#000', 1, 1500);
    if (kind === 'stay') {
      if (corridor) scene.remove(corridor.group);
      G.stayState = R.clone(G.baselines[0] || R.baseState());
      loadRoom(G.stayState, 'night'); setPlayer(0.9, 1.5, 0.6, -0.1);
      G.stayT = 0;
      A.setAmbience('room'); A.setTick('irregular');
      fade('#000', 0.55, 2000);
    } else {
      A.setAmbience(kind === 'awake' ? 'none' : 'dream'); A.setTick(kind === 'awake' ? 'normal' : 'none');
    }
    const el = $('ending');
    el.className = 'end-' + kind;
    $('endTitle').textContent = e.title;
    $('endLines').innerHTML = e.lines.map((l) => `<p>${esc(l)}</p>`).join('') + (note ? `<p class="note">${esc(note)}</p>` : '');
    $('endStats').textContent = `기억 조각 ${G.fragments.length}/${R.FRAGMENTS_NEEDED} · 침식 ${Math.round(G.erosion)}% · 판정 실수 ${G.wrongJudges}회`;
    el.hidden = false;
    if (kind === 'awake') A.chime();
  }
  $('restart').addEventListener('click', () => {
    $('ending').hidden = true;
    G = null; titleRoom = false;
    $('title').hidden = false;
    fade('#000', 0, 600);
    A.setAmbience('none'); A.setTick('none');
  });

  // ── 프레임 ─────────────────────────
  function applyCamera() {
    camera.position.set(P.x, P.y + P.bob, P.z);
    camera.rotation.set(P.pitch, P.yaw, P.roll);
    camera.updateMatrixWorld();
  }

  let last = performance.now(), hoverTick = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (G) update(dt);
    else idleTitle(dt);
    applyCamera();
    renderer.render(scene, camera);
    drawFx();
    hud();
    requestAnimationFrame(frame);
  }

  function update(dt) {
    const ph = G.phase;
    if (G.check) { G.check.t += dt; if (G.check.t >= G.check.dur) finishCheck(); }
    if (ph === 'memory') {
      if (!G.modal || G.modal === 'note') G.timeLeft -= dt;
      if (!G.modal) move(dt, 1.9);
      if (G.timeLeft <= 0) {
        if (G.modal === 'note' || G.modal === 'choice') { $('note').hidden = true; $('choice').hidden = true; G.modal = null; }
        if (!G.modal) goSleep(true);
      }
    } else if (ph === 'judge' || ph === 'final') {
      if (!G.modal && !G.check && !SC) move(dt, 1.9);
      if (ph === 'judge') updateScares(dt);
    } else if (ph === 'nightmare') updateNightmare(dt);
    else if (ph === 'wake') {
      const a = G.anim; a.t += dt;
      const k = clamp(a.t / a.dur, 0, 1), e = k * k * (3 - 2 * k);
      P.x = a.from[0] + (a.to[0] - a.from[0]) * e; P.y = a.from[1] + (a.to[1] - a.from[1]) * e;
      P.z = a.from[2] + (a.to[2] - a.from[2]) * e; P.pitch = a.from[3] + (a.to[3] - a.from[3]) * e;
      if (k >= 1) { G.anim = null; enterJudge(); }
    } else if (ph === 'collapse' && G.anim) {
      G.anim.collapse.forEach((g) => { g.position.addScaledVector(g.userData.v, dt); g.rotation.y += g.userData.w * dt; g.rotation.x += g.userData.w * 0.4 * dt; g.userData.v.y += 0.4 * dt; });
      P.roll += dt * 0.15;
    } else if (ph === 'fake') updateFake(dt);
    else if (ph === 'ending' && G.stayState) {
      G.stayT += dt;
      P.yaw += dt * 0.05;
      if (G.stayT > 3.5) {
        G.stayT = 0;
        const pool = R.CHANGES.filter((c) => c.d === 1 && c.obj !== 'frame1');
        R.applyChange(G.stayState, G.r.pick(pool), G.r);
        loadRoom(G.stayState, 'night');
      }
    }
    if ((ph === 'memory' || ph === 'judge' || ph === 'final') && ++hoverTick % 3 === 0) {
      const h = !G.modal ? (locked ? pickAt(0, 0) : pickAt(mouse.x, mouse.y)) : null;
      G.hoverObj = h ? h.obj : null;
    } else if (!['memory', 'judge', 'final'].includes(ph)) G.hoverObj = null;
  }

  // 타이틀 배경: 밤의 병실을 천천히 둘러본다
  let titleT = 0, titleRoom = false;
  function idleTitle(dt) {
    if (!titleRoom) { loadRoom(R.baseState(), 'night'); titleRoom = true; }
    titleT += dt;
    setPlayer(0.4 + Math.sin(titleT * 0.05) * 0.3, 1.5, 0.35 + Math.sin(titleT * 0.08) * 0.35, -0.08);
  }

  // ── 2D 효과: 현실 점검 손·팔찌·시계, 비네트 ─────────────────────────
  function drawFx() {
    const g = fxg, W = fx.width, H = fx.height;
    g.clearRect(0, 0, W, H);
    if (!G) return;
    if (G.phase === 'nightmare' || (G.phase === 'trans' && G.nm)) {
      const v = G.nm ? G.nm.vign || 0 : 0;
      const grd = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * (0.45 - v * 0.25), W / 2, H / 2, Math.max(W, H) * 0.75);
      grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, `rgba(${Math.round(v * 40)},0,0,${0.55 + v * 0.4})`);
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
    }
    if (G.phase === 'fake' && G.fake && G.fake.red) {
      g.fillStyle = `rgba(90,0,0,${G.fake.red * 0.45})`; g.fillRect(0, 0, W, H);
    }
    if (G.check) drawCheck(g, W, H, G.check);
    if (G.flashFace) {
      const im = SB.Tex.scaryFace().image, h = H * 1.2, w = (h * im.width) / im.height;
      g.drawImage(im, (W - w) / 2 + (Math.random() - 0.5) * 24 * DPR, (H - h) / 2 + (Math.random() - 0.5) * 24 * DPR, w, h);
    }
  }

  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  function drawCheck(g, W, H, c) {
    const s = Math.min(W, H) / 900;
    const rise = clamp(Math.min(c.t / 0.35, (c.dur - c.t) / 0.3), 0, 1);
    const ease = 1 - Math.pow(1 - rise, 3);
    const cx = W / 2, by = H + 40 * s - ease * 420 * s;
    g.save();
    if (c.type === 'finger') {
      let n = 5;
      if (c.abnormal && c.t > 0.9) n = c.t < 1.6 ? (Math.floor(c.t * 14) % 3 === 0 ? 4 : 6) : 6;
      drawHand(g, cx, by, s, n);
    } else if (c.type === 'text') {
      const dip = c.t > 1.0 && c.t < 1.45 ? Math.sin(((c.t - 1.0) / 0.45) * Math.PI) * 160 * s : 0;
      const second = c.t >= 1.3;
      const txt = second && c.abnormal ? c.alt : BAND;
      g.translate(cx, by + 60 * s + dip);
      g.fillStyle = '#9fb4c6'; rr(g, -260 * s, 60 * s, 520 * s, 400 * s, 40 * s); g.fill(); // 소매
      g.fillStyle = '#e8c2a2'; rr(g, -150 * s, -40 * s, 300 * s, 140 * s, 50 * s); g.fill(); // 손목
      g.fillStyle = '#f7f6f1'; rr(g, -210 * s, -10 * s, 420 * s, 110 * s, 14 * s); g.fill();
      g.strokeStyle = '#8aa'; g.lineWidth = 3 * s; g.stroke();
      g.fillStyle = '#1e2a2c'; g.font = `700 ${40 * s}px ${SB.FONTS.SANS}`; g.textAlign = 'center';
      g.fillText(txt, 0, 48 * s);
      g.font = `400 ${20 * s}px ${SB.FONTS.SANS}`; g.fillStyle = '#5b6b6e';
      g.fillText(second && c.abnormal ? '세레니티 수면의학연구서' : '세레니티 수면의학연구소', 0, 80 * s);
    } else if (c.type === 'clock') {
      g.translate(cx, by + 60 * s);
      g.fillStyle = '#9fb4c6'; rr(g, -260 * s, 60 * s, 520 * s, 400 * s, 40 * s); g.fill();
      g.fillStyle = '#e8c2a2'; rr(g, -150 * s, -40 * s, 300 * s, 140 * s, 50 * s); g.fill();
      g.fillStyle = '#2c2c2e'; rr(g, -60 * s, -120 * s, 120 * s, 340 * s, 20 * s); g.fill();
      g.fillStyle = '#1a1c1a'; rr(g, -130 * s, -60 * s, 260 * s, 150 * s, 24 * s); g.fill();
      g.fillStyle = '#a9c4a0'; rr(g, -110 * s, -42 * s, 220 * s, 114 * s, 10 * s); g.fill();
      let t = c.time;
      if (c.abnormal && c.t > 1.0) {
        const glyphs = '0123456789?ㅁㄹ#';
        t = [0, 1, 2, 3, 4].map((i) => (i === 2 ? ':' : glyphs[Math.floor(Math.random() * glyphs.length)])).join('');
      }
      g.fillStyle = '#1b2a1b'; g.font = `700 ${68 * s}px "Courier New", monospace`; g.textAlign = 'center';
      if (c.abnormal && c.t > 1.0) { g.save(); g.transform(1, 0, Math.sin(c.t * 5) * 0.3, 1 + (c.t - 1) * 0.2, 0, 0); g.fillText(t, 0, 38 * s); g.restore(); }
      else g.fillText(t, 0, 38 * s);
    } else if (c.type === 'nose') {
      const dark = clamp(c.t / 0.8, 0, 1) * clamp((c.dur - c.t) / 0.4, 0, 1);
      g.fillStyle = `rgba(0,0,0,${dark * (c.abnormal ? 0.55 : 0.85)})`; g.fillRect(0, 0, W, H);
      drawHand(g, cx + 40 * s, H * 0.62 + (1 - ease) * 400 * s, s * 1.1, 5, true);
    }
    g.restore();
  }

  function drawHand(g, cx, by, s, fingers, pinch) {
    g.save();
    g.translate(cx, by);
    g.fillStyle = '#9fb4c6'; rr(g, -150 * s, 170 * s, 300 * s, 400 * s, 40 * s); g.fill(); // 소매
    const skin = '#e8c2a2', shade = '#c99c7d';
    g.fillStyle = skin; rr(g, -95 * s, 60 * s, 190 * s, 160 * s, 40 * s); g.fill(); // 손목
    rr(g, -120 * s, -60 * s, 240 * s, 200 * s, 60 * s); g.fill(); // 손바닥
    if (pinch) { g.restore(); return; }
    // 엄지
    g.save(); g.translate(-110 * s, 40 * s); g.rotate(-0.9); g.fillStyle = skin; rr(g, -26 * s, -120 * s, 52 * s, 140 * s, 26 * s); g.fill(); g.restore();
    const spread = 200 * s, n = fingers - 1;
    for (let i = 0; i < n; i++) {
      const k = n === 1 ? 0.5 : i / (n - 1);
      const x = -spread / 2 + k * spread * (n >= 5 ? 1.08 : 1);
      const len = (150 + Math.sin(k * Math.PI) * 50) * s;
      g.save(); g.translate(x * 0.95, -50 * s); g.rotate((k - 0.5) * 0.35);
      g.fillStyle = skin; rr(g, -21 * s, -len, 42 * s, len + 20 * s, 21 * s); g.fill();
      g.strokeStyle = shade; g.lineWidth = 2 * s;
      g.beginPath(); g.moveTo(-12 * s, -len * 0.45); g.lineTo(12 * s, -len * 0.45); g.stroke();
      g.fillStyle = '#f2d8c4'; rr(g, -13 * s, -len + 4 * s, 26 * s, 26 * s, 10 * s); g.fill();
      g.restore();
    }
    g.restore();
  }

  // ── 갑툭튀 (꿈 속에서만) ─────────────────────────
  // 인물화: 꿈의 방에서 인물화를 오래 쳐다보면 얼굴이 튀어나와 눈앞에 왔다가 들어간다
  // 침대: 침대에서 등을 돌리고 있다가 돌아보면 그것이 앉아 있다가 사라진다
  // 그 밖에: 악몽에서 잡힐 때 얼굴 번쩍임, 침식이 높을 때 기억 노트 사진 속 그림자
  let SC = null;
  const GHOST_SVG = '<svg viewBox="0 0 40 60" aria-hidden="true"><ellipse cx="20" cy="14" rx="7" ry="9" fill="#050505"/><path d="M7 60 Q9 26 20 23 Q31 26 33 60Z" fill="#050505"/><circle cx="17" cy="13" r="1" fill="#fff"/><circle cx="23" cy="13" r="1" fill="#fff"/></svg>';
  const tmpV = new THREE.Vector3();
  const FRAME_Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.PI / 2, 0));
  function armScares() {
    const c = G.cur;
    c.scare = { look: 0, away: 0, portrait: false, bed: false, fig: null };
    if (!G.scareOn || !c.isDream) return;
    if (G.scareLog.portrait !== G.night && G.r() < 0.7) c.scare.portrait = true;
    else if (G.scareLog.bed !== G.night && G.night >= 1 && G.r() < 0.6) c.scare.bed = true;
  }
  function inView(pos) { tmpV.copy(pos).project(camera); return Math.abs(tmpV.x) < 0.95 && Math.abs(tmpV.y) < 0.95 && tmpV.z < 1; }
  function updateScares(dt) {
    if (SC) return runScare(dt);
    const c = G.cur;
    if (!c || !c.scare || G.modal || !room) return;
    const s = c.scare;
    if (s.portrait && room.objects.frame2) {
      if (G.hoverObj === 'frame2') s.look += dt; else s.look = Math.max(0, s.look - dt * 2);
      if (s.look > 1.4) { s.portrait = false; G.scareLog.portrait = G.night; startPortrait(); }
    }
    if (s.bed) {
      const hw = 2.5 * c.state.scale, pos = new THREE.Vector3(-hw + 0.8, 1.1, -1.4);
      const vis = inView(pos);
      if (!s.fig) {
        if (vis) s.away = 0;
        else if ((s.away += dt) > 4) { s.fig = sitter(pos); room.group.add(s.fig); }
      } else if (vis) {
        s.bed = false; G.scareLog.bed = G.night;
        SC = { type: 'bed', t: 0, fig: s.fig };
        A.scare(); A.setTick('none');
      }
    }
  }
  function sitter(pos) {
    const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: 0x030304 });
    const part = (geo, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
    part(new THREE.CylinderGeometry(0.15, 0.26, 0.78, 12), 0, 0.98, 0);
    part(new THREE.SphereGeometry(0.15, 12, 10), 0.05, 1.52, 0).scale.y = 1.25;
    part(new THREE.BoxGeometry(0.42, 0.12, 0.32), 0.2, 0.66, 0);
    part(new THREE.BoxGeometry(0.1, 0.62, 0.3), 0.42, 0.32, 0);
    g.position.set(pos.x, 0, pos.z);
    g.rotation.y = Math.atan2(-(P.z - pos.z), P.x - pos.x);
    return g;
  }
  function startPortrait() {
    const pic = room.objects.frame2.children[1];
    const hw = 2.5 * G.cur.state.scale;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.56), new THREE.MeshBasicMaterial({ map: SB.Tex.scaryFace(), depthTest: false, transparent: true }));
    m.renderOrder = 30;
    const from = new THREE.Vector3(hw - 0.06, 1.6, 1.2);
    m.position.copy(from);
    scene.add(m);
    if (pic) pic.visible = false;
    SC = { type: 'portrait', t: 0, m, from, pic };
    A.scare();
  }
  function runScare(dt) {
    SC.t += dt;
    const t = SC.t;
    if (SC.type === 'portrait') {
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      const to = camera.position.clone().addScaledVector(fwd, 0.3);
      const k = t < 0.15 ? 1 - Math.pow(1 - t / 0.15, 3) : t < 0.6 ? 1 : 1 - Math.min(1, (t - 0.6) / 0.22);
      SC.m.position.lerpVectors(SC.from, to, k);
      SC.m.quaternion.slerpQuaternions(FRAME_Q, camera.quaternion, k);
      SC.m.scale.setScalar(1 + k * 0.2);
      if (k > 0.95) { SC.m.position.x += (Math.random() - 0.5) * 0.012; SC.m.position.y += (Math.random() - 0.5) * 0.012; P.roll = (Math.random() - 0.5) * 0.05; }
      else P.roll = 0;
      if (t > 0.85) {
        scene.remove(SC.m); SC.m.geometry.dispose(); SC.m.material.dispose();
        if (SC.pic) SC.pic.visible = true;
        P.roll = 0; SC = null;
      }
    } else if (SC.type === 'bed' && t > 0.55) {
      if (SC.fig.parent) SC.fig.parent.remove(SC.fig);
      A.setTick(G.cur.spec.dream ? G.cur.spec.tick : 'normal');
      SC = null;
    }
  }

  // ── 타이틀 ─────────────────────────
  let photoMax = 3, scareOn = true;
  document.querySelectorAll('[data-scare]').forEach((b) => b.addEventListener('click', () => {
    scareOn = b.dataset.scare === '1';
    document.querySelectorAll('[data-scare]').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
  }));
  document.querySelectorAll('[data-photos]').forEach((b) => b.addEventListener('click', () => {
    photoMax = Number(b.dataset.photos);
    document.querySelectorAll('[data-photos]').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
  }));
  $('start').addEventListener('click', () => {
    startGame(photoMax);
    G.scareOn = scareOn;
    requestLock();
  });
  $('lockHint').addEventListener('click', () => requestLock());

  const fontsReady = document.fonts && document.fonts.ready ? Promise.race([document.fonts.ready, wait(2500)]) : Promise.resolve();
  fontsReady.then(() => {
    $('start').disabled = false;
    fade('#000', 0, 1500);
    requestAnimationFrame(frame);
  });

  // 테스트용 훅
  window.__sb = {
    get G() { return G; }, P, keys,
    startGame, startMemory, goSleep, startNightmare, wake, declare, nextDay, startFinal, beginFinalRooms, finalPick, takePhoto, ending,
    setAware: (v) => { G.nm.aware = v; }, setErosion: (v) => { G.erosion = v; }, check: startCheck, advance: () => advanceDlg(),
    open: openExit, interact: nightmareInteract,
  };
})();
