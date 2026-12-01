// 잠의 경계 — 게임 규칙 (순수 데이터·로직, THREE 없이 동작 → node 테스트 가능)
// 병실 상태(state)는 평범한 JSON이고, 변화(change)는 state를 바꾸는 함수다.
(function (root) {
  'use strict';
  const SB = (root.SB = root.SB || {});

  function rng(seed) {
    let s = Math.floor(seed) % 2147483647;
    if (s <= 0) s += 2147483646;
    const f = () => (s = (s * 16807) % 2147483647) / 2147483647;
    f.int = (n) => Math.floor(f() * n);
    f.pick = (a) => a[Math.floor(f() * a.length)];
    f.shuffle = (a) => {
      a = a.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(f() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };
    return f;
  }
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const other = (arr, cur, r) => r.pick(arr.filter((x) => x !== cur));

  const PAL = {
    blanket: ['#7d93b2', '#b07f7f', '#86a883', '#c9ad72'],
    curtain: ['#8fa79a', '#a8737e', '#6b7ea6', '#c4a25e'],
    pills: ['#e8a33d', '#4f93d1', '#d65b5b', '#6fbf6a'],
    vase: ['#e59ab4', '#f2d16b', '#8fa9e8', '#e2795f'],
    coat: ['#a9c0cf', '#d4b39a', '#adc29a'],
    rug: ['#a3785b', '#66779a', '#8a6690'],
    towel: ['#f1efe8', '#e9ddc5'],
    lamp: ['#efe4c8', '#e6cfae'],
  };
  const TITLES = [
    ['잠의 해부학', '잠의 학부해'],
    ['밤의 번역가', '밤의 번가역'],
    ['꿈꾸는 기계', '꿈꾸는 계기'],
    ['시간의 바깥', '시간의 깥바'],
  ];
  const NOTICE = ['수면 위생 수칙', '1. 잠들기 전 화면을 보지 마세요', '2. 오후 2시 이후 카페인 금지', '3. 잠이 오지 않으면 침대에서 나오세요', '4. 꿈속에서는 손가락을 세어 보세요'];
  const NOTICE_ALT = '4. 깨어나지 마세요';

  const NAMES = {
    bed: '침대', pillow: '베개', blanket: '이불', nightstand: '협탁', cup: '물컵', pills: '약통',
    lamp: '스탠드', clock: '벽시계', frame1: '풍경화', frame2: '인물화', curtain: '커튼', window: '창문',
    slippers: '슬리퍼', book: '책', desk: '책상', chair: '의자', calendar: '달력', plant: '화분',
    vase: '꽃병', coat: '가운', trash: '휴지통', iv: '링거대', outlets: '콘센트', switch: '전등 스위치',
    door: '문패', notice: '안내문', towel: '수건', rug: '러그', glasses: '안경', radio: '라디오',
    family: '가족사진', wardrobe: '옷장', sink: '세면대', room: '벽 · 방 크기', light: '천장 조명',
    footprints: '젖은 발자국', sign: '복도 표지판',
  };

  function baseState() {
    return {
      scale: 1,
      blanket: { color: PAL.blanket[0] }, pillow: { foot: false },
      cup: { slot: 0, water: 0.75 }, pills: { color: PAL.pills[0] },
      lamp: { shade: PAL.lamp[0] }, glasses: { present: true },
      clock: { numerals: 12, mirror: false },
      frame1: { present: true, flipped: false },
      frame2: { turn: 0 },
      curtain: { color: PAL.curtain[0] },
      window: { rain: false },
      slippers: { pos: 0, swapped: false },
      book: { title: 0, swapped: false },
      chair: { pos: 0 }, calendar: { day: 1, wrong: false },
      plant: { present: true, leaves: 5 }, vase: { flower: PAL.vase[0] },
      coat: { color: PAL.coat[0] }, trash: { pos: 0 }, iv: { pos: 0 },
      outlets: { count: 2 }, switch: { high: false }, door: { name: '한서윤' },
      notice: { alt: false }, towel: { color: PAL.towel[0] }, rug: { color: PAL.rug[0] },
      radio: { present: true }, family: { people: 2 }, wardrobe: { ajar: false },
      traces: { footprints: false, sign: false },
    };
  }

  // d: 1 쉬움 · 2 보통 · 3 어려움
  const CHANGES = [];
  const C = (id, obj, d, text, ok, apply) => CHANGES.push({ id, obj, d, text, ok, apply });
  C('frame1_flip', 'frame1', 1, '풍경화가 거꾸로 걸려 있었다', (s) => s.frame1.present && !s.frame1.flipped, (s) => { s.frame1.flipped = true; });
  C('frame1_gone', 'frame1', 1, '풍경화가 사라져 있었다', (s) => s.frame1.present, (s) => { s.frame1.present = false; });
  C('curtain_color', 'curtain', 1, '커튼 색이 바뀌어 있었다', null, (s, r) => { s.curtain.color = other(PAL.curtain, s.curtain.color, r); });
  C('blanket_color', 'blanket', 1, '이불 색이 바뀌어 있었다', null, (s, r) => { s.blanket.color = other(PAL.blanket, s.blanket.color, r); });
  C('cup_move', 'cup', 1, '물컵 자리가 바뀌어 있었다', null, (s, r) => { s.cup.slot = other([0, 1, 2], s.cup.slot, r); });
  C('chair_move', 'chair', 1, '의자 위치가 바뀌어 있었다', null, (s, r) => { s.chair.pos = other([0, 1, 2], s.chair.pos, r); });
  C('plant_gone', 'plant', 1, '화분이 사라져 있었다', (s) => s.plant.present, (s) => { s.plant.present = false; });
  C('slippers_move', 'slippers', 1, '슬리퍼 위치가 바뀌어 있었다', null, (s) => { s.slippers.pos = 1 - s.slippers.pos; });
  C('iv_move', 'iv', 1, '링거대가 옮겨져 있었다', null, (s) => { s.iv.pos = 1 - s.iv.pos; });
  C('wardrobe_ajar', 'wardrobe', 1, '옷장 문이 열려 있었다', (s) => !s.wardrobe.ajar, (s) => { s.wardrobe.ajar = true; });
  C('radio_gone', 'radio', 1, '라디오가 사라져 있었다', (s) => s.radio.present, (s) => { s.radio.present = false; });
  C('rug_color', 'rug', 1, '러그 색이 바뀌어 있었다', null, (s, r) => { s.rug.color = other(PAL.rug, s.rug.color, r); });
  C('clock_13', 'clock', 2, '벽시계 숫자가 13까지 있었다', (s) => s.clock.numerals === 12, (s) => { s.clock.numerals = 13; });
  C('clock_mirror', 'clock', 2, '벽시계 숫자가 거울처럼 뒤집혀 있었다', (s) => !s.clock.mirror, (s) => { s.clock.mirror = true; });
  C('book_title', 'book', 2, '책 제목의 글자 순서가 바뀌어 있었다', (s) => !s.book.swapped, (s) => { s.book.swapped = true; });
  C('weather', 'window', 2, '창밖 날씨가 잠들기 전과 달랐다', null, (s) => { s.window.rain = !s.window.rain; });
  C('calendar', 'calendar', 2, '달력 날짜가 달랐다', (s) => !s.calendar.wrong, (s) => { s.calendar.wrong = true; });
  C('door_name', 'door', 2, '문패 이름이 「한서운」으로 바뀌어 있었다', (s) => s.door.name === '한서윤', (s) => { s.door.name = '한서운'; });
  C('pills_color', 'pills', 2, '약통 색이 달랐다', null, (s, r) => { s.pills.color = other(PAL.pills, s.pills.color, r); });
  C('vase_color', 'vase', 2, '꽃 색이 달랐다', null, (s, r) => { s.vase.flower = other(PAL.vase, s.vase.flower, r); });
  C('pillow_foot', 'pillow', 2, '베개가 발치에 놓여 있었다', (s) => !s.pillow.foot, (s) => { s.pillow.foot = true; });
  C('notice_line', 'notice', 2, '안내문 마지막 줄이 「깨어나지 마세요」로 바뀌어 있었다', (s) => !s.notice.alt, (s) => { s.notice.alt = true; });
  C('coat_color', 'coat', 2, '가운 색이 달랐다', null, (s, r) => { s.coat.color = other(PAL.coat, s.coat.color, r); });
  C('frame2_turn', 'frame2', 2, '인물화 속 사람이 고개를 돌려 침대를 보고 있었다', (s) => s.frame2.turn === 0, (s) => { s.frame2.turn = 1; });
  C('family_more', 'family', 2, '가족사진 속 사람이 한 명 늘어 있었다', (s) => s.family.people === 2, (s) => { s.family.people = 3; });
  C('glasses_gone', 'glasses', 2, '안경이 사라져 있었다', (s) => s.glasses.present, (s) => { s.glasses.present = false; });
  C('slippers_swap', 'slippers', 3, '슬리퍼가 좌우 반대로 놓여 있었다', (s) => !s.slippers.swapped, (s) => { s.slippers.swapped = true; });
  C('outlet_plus', 'outlets', 3, '콘센트가 하나 늘어 있었다', (s) => s.outlets.count === 2, (s) => { s.outlets.count = 3; });
  C('room_wider', 'room', 3, '방이 미세하게 넓어져 있었다', (s) => s.scale === 1, (s) => { s.scale = 1.08; });
  C('water_level', 'cup', 3, '물컵의 물 높이가 달랐다', null, (s) => { s.cup.water = s.cup.water > 0.5 ? 0.25 : 0.75; });
  C('switch_high', 'switch', 3, '전등 스위치가 더 높이 붙어 있었다', (s) => !s.switch.high, (s) => { s.switch.high = true; });
  C('towel_color', 'towel', 3, '수건 색이 미묘하게 달랐다', null, (s, r) => { s.towel.color = other(PAL.towel, s.towel.color, r); });
  C('plant_leaf', 'plant', 3, '화분 잎이 하나 늘어 있었다', (s) => s.plant.present && s.plant.leaves === 5, (s) => { s.plant.leaves = 6; });
  C('lamp_shade', 'lamp', 3, '스탠드 갓 색이 미묘하게 달랐다', null, (s, r) => { s.lamp.shade = other(PAL.lamp, s.lamp.shade, r); });
  C('trash_move', 'trash', 3, '휴지통 위치가 바뀌어 있었다', null, (s) => { s.trash.pos = 1 - s.trash.pos; });
  const byId = Object.fromEntries(CHANGES.map((c) => [c.id, c]));

  // 간호사가 매일 바꿔 두는 것들 — 다음 밤의 '기준 방'이 된다
  const CLINIC = ['blanket_color', 'pills_color', 'cup_move', 'chair_move', 'vase_color', 'coat_color', 'rug_color', 'curtain_color'];

  // 3일 프로토타입 구성 (기안서: 초반 3분 → 후반 90초, 중첩 최대 3겹, 바깥 층일수록 미세)
  const NIGHTS = [
    { memory: 180, chase: 2.4, judgeDisguise: 0, layers: [
      { dream: true, forced: ['frame1_flip'], easy: 1, tick: 'none', steps: false },
      { dream: false },
    ] },
    { memory: 150, chase: 2.9, judgeDisguise: 0.5, layers: [
      { dream: true, easy: 1, normal: 2, tick: 'none', steps: false },
      { dream: true, normal: 1, hard: 1, tick: 'irregular', steps: true },
      { dream: false },
    ] },
    { memory: 120, chase: 3.4, judgeDisguise: 0.7, disguisedCheck: true, layers: [
      { dream: true, normal: 2, hard: 1, tick: 'irregular', steps: true },
      { dream: true, normal: 1, hard: 1, tick: 'normal', steps: true },
      { dream: true, hard: 1, photo: true, tick: 'normal', steps: true },
      { dream: false },
    ] },
  ];
  const FRAGMENTS_NEEDED = NIGHTS.reduce((n, x) => n + x.layers.filter((l) => l.dream).length, 0);

  function applyChange(st, ch, r, used) {
    if (used && used.has(ch.obj)) return false;
    if (ch.ok && !ch.ok(st)) return false;
    ch.apply(st, r);
    if (used) used.add(ch.obj);
    return true;
  }

  function clinicRearrange(prev, day, r) {
    const st = clone(prev);
    st.traces = { footprints: false, sign: false };
    const used = new Set();
    let n = 3;
    for (const id of r.shuffle(CLINIC)) {
      if (n <= 0) break;
      if (applyChange(st, byId[id], r, used)) n--;
    }
    st.window.rain = r() < 0.5;
    st.book.title = (st.book.title + 1) % TITLES.length; // 간호사가 새 책을 놓고 감
    st.calendar.day = day;
    return st;
  }

  function makeLayer(base, spec, r) {
    const st = clone(base);
    const used = new Set();
    const changes = [];
    const add = (c) => { if (applyChange(st, c, r, used)) { changes.push(c.id); return true; } return false; };
    (spec.forced || []).forEach((id) => add(byId[id]));
    [[1, 'easy'], [2, 'normal'], [3, 'hard']].forEach(([d, key]) => {
      let n = spec[key] || 0;
      for (const c of r.shuffle(CHANGES.filter((x) => x.d === d))) {
        if (n <= 0) break;
        if (add(c)) n--;
      }
    });
    return { state: st, changes };
  }

  function applyTraces(st, erosion) {
    st.traces = { footprints: erosion >= 35, sign: erosion >= 65 };
    return st;
  }

  // 판정: declaredDream — 플레이어가 "아직 꿈이다"를 골랐는가
  function judge(isDream, changes, declaredDream, marks) {
    const changed = changes.map((id) => byId[id].obj);
    const found = changes.filter((id) => marks.includes(byId[id].obj));
    const missed = changes.filter((id) => !marks.includes(byId[id].obj));
    const wrong = marks.filter((o) => !changed.includes(o));
    const kind = (isDream ? 'dream' : 'real') + '-' + (declaredDream ? 'dream' : 'real');
    return { kind, correct: isDream === declaredDream, found, missed, wrong, fragment: isDream && declaredDream && found.length > 0 };
  }

  // 현실 점검: 꿈이면 이상한 결과, 단 위장 꿈이면 정상처럼 보인다. 현실은 늘 정상.
  function checkAbnormal(isDream, disguiseChance, r) {
    return isDream && r() >= disguiseChance;
  }

  const get = (o, path) => path.split('.').reduce((a, k) => a[k], o);
  const QUIZ = [
    { q: '잠들기 전, 커튼은 무슨 색이었지?', key: 'curtain.color', pal: 'curtain' },
    { q: '잠들기 전, 이불은 무슨 색이었지?', key: 'blanket.color', pal: 'blanket' },
    { q: '약통은 무슨 색이었지?', key: 'pills.color', pal: 'pills' },
    { q: '꽃병의 꽃은 무슨 색이었지?', key: 'vase.flower', pal: 'vase' },
    { q: '물컵은 어디에 있었지?', key: 'cup.slot', opts: ['협탁 왼쪽', '협탁 오른쪽', '책상 위'] },
    { q: '의자는 어디에 있었지?', key: 'chair.pos', opts: ['책상 앞', '창가', '문 옆'] },
    { q: '책상 위 책의 제목은?', key: 'book.title', opts: TITLES.map((t) => '「' + t[0] + '」') },
  ];
  function quiz(base, r) {
    const Q = r.pick(QUIZ);
    const val = get(base, Q.key);
    let options;
    if (Q.pal) {
      const wrong = r.shuffle(PAL[Q.pal].filter((c) => c !== val)).slice(0, 2);
      options = r.shuffle([val, ...wrong]).map((c) => ({ color: c, correct: c === val }));
    } else {
      const wrong = r.shuffle(Q.opts.map((_, i) => i).filter((i) => i !== val)).slice(0, 2);
      options = r.shuffle([val, ...wrong]).map((i) => ({ label: Q.opts[i], correct: i === val }));
    }
    return { q: Q.q, options };
  }

  // 최종 판별: 첫날 밤의 방 + 비슷한 방 4개
  function finalRooms(baselines, r) {
    const b1 = baselines[0];
    const list = [{ state: clone(b1), correct: true, why: '입원 첫날 밤의 방이다.' }];
    if (baselines[1]) list.push({ state: clone(baselines[1]), correct: false, why: '둘째 날 밤의 방이었다. 간호사가 물건을 바꿔 둔 뒤의 방.' });
    if (baselines[2]) list.push({ state: clone(baselines[2]), correct: false, why: '셋째 날 밤의 방이었다.' });
    let k = 0;
    while (list.length < 5) {
      const L = makeLayer(b1, k++ % 2 ? { hard: 1 } : { normal: 1 }, r);
      list.push({ state: L.state, correct: false, why: '첫날과 거의 같았지만 — ' + byId[L.changes[0]].text + '.' });
    }
    return r.shuffle(list);
  }

  SB.Rules = {
    rng, clone, PAL, TITLES, NOTICE, NOTICE_ALT, NAMES, CHANGES, byId, NIGHTS, FRAGMENTS_NEEDED,
    baseState, clinicRearrange, makeLayer, applyTraces, applyChange, judge, checkAbnormal, quiz, finalRooms,
  };
  if (typeof module !== 'undefined') module.exports = SB.Rules;
})(typeof window !== 'undefined' ? window : globalThis);
