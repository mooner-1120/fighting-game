// 307호 병실 — 상태(JSON)로부터 매번 새로 짓는다
(function () {
  'use strict';
  const SB = (window.SB = window.SB || {});
  const Tex = SB.Tex;
  const D = 6, H = 2.8;

  const mats = new Map();
  function M(color, o) {
    o = o || {};
    const key = color + JSON.stringify(o, (k, v) => (v && v.isTexture ? v.uuid : v));
    if (mats.has(key)) return mats.get(key);
    const p = { color, roughness: o.r != null ? o.r : 0.85, metalness: o.m || 0 };
    if (o.map) p.map = o.map;
    if (o.e) { p.emissive = new THREE.Color(o.e); p.emissiveIntensity = o.ei != null ? o.ei : 1; }
    if (o.opacity != null) { p.transparent = true; p.opacity = o.opacity; p.depthWrite = o.opacity > 0.9; }
    if (o.side) p.side = o.side;
    const m = o.basic ? new THREE.MeshBasicMaterial({ color, map: o.map, transparent: !!o.transparent, side: o.side || THREE.FrontSide }) : new THREE.MeshStandardMaterial(p);
    mats.set(key, m);
    return m;
  }
  SB.M = M;

  function build(st, opts) {
    opts = opts || {};
    const mode = opts.mode || 'night';
    const W = 5 * st.scale, hw = W / 2;
    const root = new THREE.Group();
    const objects = {};
    const colliders = [];
    const obj = (id) => { const g = new THREE.Group(); g.userData.obj = id; root.add(g); objects[id] = g; return g; };
    const add = (parent, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
    const box = (p, w, h, d, mat, x, y, z) => add(p, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
    const cyl = (p, rt, rb, h, mat, x, y, z, seg) => add(p, new THREE.CylinderGeometry(rt, rb, h, seg || 18), mat, x, y, z);
    const plane = (p, w, h, mat, x, y, z, ry) => { const m = add(p, new THREE.PlaneGeometry(w, h), mat, x, y, z); m.rotation.y = ry || 0; return m; };
    const solid = (cx, cz, sx, sz) => colliders.push({ x0: cx - sx / 2, x1: cx + sx / 2, z0: cz - sz / 2, z1: cz + sz / 2 });

    const wallM = M('#ffffff', { map: Tex.wall() });
    const white = M('#eeeae0'), metal = M('#9aa0a3', { r: 0.35, m: 0.6 }), wood = M('#8a6a4c', { r: 0.7 }), dark = M('#2a2a2a');

    // ── 벽·바닥·천장 (room) ─────────────────────────
    const shell = obj('room');
    const fl = plane(shell, W, D, M('#ffffff', { map: Tex.floor() }), 0, 0, 0); fl.rotation.x = -Math.PI / 2;
    const ce = plane(shell, W, D, M('#ffffff', { map: Tex.ceiling() }), 0, H, 0); ce.rotation.x = Math.PI / 2;
    plane(shell, D, H, wallM, -hw, H / 2, 0, Math.PI / 2);
    plane(shell, D, H, wallM, hw, H / 2, 0, -Math.PI / 2);
    // 북쪽 벽(창문 구멍)
    const wx0 = -0.15, wx1 = 1.35, wy0 = 0.9, wy1 = 2.2;
    plane(shell, wx0 + hw, H, wallM, (-hw + wx0) / 2, H / 2, -D / 2);
    plane(shell, hw - wx1, H, wallM, (wx1 + hw) / 2, H / 2, -D / 2);
    plane(shell, wx1 - wx0, wy0, wallM, (wx0 + wx1) / 2, wy0 / 2, -D / 2);
    plane(shell, wx1 - wx0, H - wy1, wallM, (wx0 + wx1) / 2, (H + wy1) / 2, -D / 2);
    // 남쪽 벽(문 구멍)
    const dx0 = -0.875, dx1 = 0.075, dy1 = 2.1;
    plane(shell, dx0 + hw, H, wallM, (-hw + dx0) / 2, H / 2, D / 2, Math.PI);
    plane(shell, hw - dx1, H, wallM, (dx1 + hw) / 2, H / 2, D / 2, Math.PI);
    plane(shell, dx1 - dx0, H - dy1, wallM, (dx0 + dx1) / 2, (H + dy1) / 2, D / 2, Math.PI);
    // 걸레받이
    const base = M('#7d8c86');
    box(shell, W, 0.1, 0.02, base, 0, 0.05, -D / 2 + 0.01);
    box(shell, 0.02, 0.1, D, base, -hw + 0.01, 0.05, 0);
    box(shell, 0.02, 0.1, D, base, hw - 0.01, 0.05, 0);

    // ── 천장 조명 ─────────────────────────
    const light = obj('light');
    box(light, 1.0, 0.05, 0.5, mode === 'night' ? M('#fff6e0', { e: '#fff1d0', ei: 0.9 }) : M('#e8e8e8'), 0, H - 0.03, 0);

    // ── 창문 + 창밖 ─────────────────────────
    const win = obj('window');
    plane(win, 2.2, 1.7, M('#ffffff', { basic: true, map: Tex.sky(mode !== 'night', st.window.rain) }), 0.6, 1.55, -D / 2 - 0.35);
    const frame = M('#e9e6df', { r: 0.5 });
    box(win, 1.6, 0.06, 0.12, frame, 0.6, wy1, -D / 2);
    box(win, 1.6, 0.06, 0.12, frame, 0.6, wy0, -D / 2);
    box(win, 0.06, 1.36, 0.12, frame, wx0, 1.55, -D / 2);
    box(win, 0.06, 1.36, 0.12, frame, wx1, 1.55, -D / 2);
    box(win, 0.04, 1.3, 0.06, frame, 0.6, 1.55, -D / 2);
    box(win, 1.7, 0.04, 0.24, frame, 0.6, wy0 - 0.02, -D / 2 + 0.1); // 창턱
    plane(win, 1.5, 1.3, M('#cfe0ea', { opacity: 0.12, r: 0.1 }), 0.6, 1.55, -D / 2 - 0.01);
    if (st.window.rain && mode !== 'night') plane(win, 1.5, 1.3, M('#ffffff', { map: Tex.sky(true, true), opacity: 0.25 }), 0.6, 1.55, -D / 2 + 0.02);

    // ── 커튼 ─────────────────────────
    const cur = obj('curtain');
    const curMat = M(st.curtain.color, { r: 0.95, side: THREE.DoubleSide });
    const curtainPanel = (cx) => {
      const g = new THREE.PlaneGeometry(0.55, 1.75, 16, 1);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 34) * 0.035);
      g.computeVertexNormals();
      add(cur, g, curMat, cx, 1.45, -D / 2 + 0.08);
    };
    curtainPanel(wx0 - 0.25); curtainPanel(wx1 + 0.25);
    cyl(cur, 0.015, 0.015, 2.3, metal, 0.6, 2.34, -D / 2 + 0.08).rotation.z = Math.PI / 2;

    // ── 꽃병 (창턱) ─────────────────────────
    const vase = obj('vase');
    cyl(vase, 0.05, 0.04, 0.18, M('#dfe8ea', { r: 0.2, opacity: 0.85 }), 1.05, wy0 + 0.09, -D / 2 + 0.12);
    const stem = M('#4d7a43');
    for (let i = 0; i < 3; i++) {
      const a = (i - 1) * 0.35;
      const s = cyl(vase, 0.006, 0.006, 0.22, stem, 1.05 + Math.sin(a) * 0.05, wy0 + 0.27, -D / 2 + 0.12);
      s.rotation.z = -a;
      add(vase, new THREE.SphereGeometry(0.04, 10, 8), M(st.vase.flower, { r: 0.7 }), 1.05 + Math.sin(a) * 0.1, wy0 + 0.38 - Math.abs(a) * 0.05, -D / 2 + 0.12);
    }

    // ── 침대 ─────────────────────────
    const bx = -hw + 0.55, bz = -1.6;
    const bed = obj('bed');
    box(bed, 1.0, 0.25, 2.1, metal, bx, 0.3, bz);
    for (const [ox, oz] of [[-0.45, -1], [0.45, -1], [-0.45, 1], [0.45, 1]]) cyl(bed, 0.025, 0.025, 0.3, metal, bx + ox, 0.15, bz + oz);
    box(bed, 0.96, 0.15, 2.05, M('#f4f3ee'), bx, 0.5, bz);
    box(bed, 1.04, 0.85, 0.06, M('#c9cfcc', { r: 0.5 }), bx, 0.6, bz - 1.07);
    box(bed, 1.04, 0.5, 0.06, M('#c9cfcc', { r: 0.5 }), bx, 0.45, bz + 1.07);
    box(bed, 0.04, 0.2, 0.9, metal, bx + 0.52, 0.72, bz - 0.4); // 난간
    solid(bx, bz, 1.06, 2.2);
    const blanket = obj('blanket');
    box(blanket, 1.02, 0.1, 1.45, M(st.blanket.color, { r: 0.95 }), bx, 0.6, bz + 0.32);
    box(blanket, 1.03, 0.04, 0.25, M('#f4f3ee'), bx, 0.66, bz - 0.38);
    const pillow = obj('pillow');
    const pz = st.pillow.foot ? bz + 0.8 : bz - 0.82;
    const pm = add(pillow, new THREE.SphereGeometry(0.5, 18, 10), M('#fbfaf6'), bx, 0.65, pz);
    pm.scale.set(0.75, 0.16, 0.36);

    // ── 협탁 + 위의 물건 ─────────────────────────
    const nx = -hw + 1.45, nz = -2.6, top = 0.6;
    const ns = obj('nightstand');
    box(ns, 0.5, top, 0.45, wood, nx, top / 2, nz);
    box(ns, 0.44, 0.02, 0.01, M('#5c4632'), nx, 0.42, nz + 0.226);
    solid(nx, nz, 0.5, 0.45);
    const lamp = obj('lamp');
    cyl(lamp, 0.07, 0.08, 0.03, dark, nx - 0.1, top + 0.015, nz - 0.1);
    cyl(lamp, 0.012, 0.012, 0.28, metal, nx - 0.1, top + 0.16, nz - 0.1);
    cyl(lamp, 0.08, 0.14, 0.17, M(st.lamp.shade, mode === 'night' ? { e: st.lamp.shade, ei: 0.55, side: THREE.DoubleSide } : { side: THREE.DoubleSide }), nx - 0.1, top + 0.34, nz - 0.1, 20);
    const pills = obj('pills');
    cyl(pills, 0.035, 0.035, 0.1, M(st.pills.color, { r: 0.4 }), nx + 0.14, top + 0.05, nz - 0.08);
    cyl(pills, 0.037, 0.037, 0.03, M('#fafafa', { r: 0.4 }), nx + 0.14, top + 0.115, nz - 0.08);
    if (st.glasses.present) {
      const gl = obj('glasses');
      const rim = M('#222', { r: 0.3, m: 0.4 });
      for (const ox of [-0.035, 0.035]) { const t = add(gl, new THREE.TorusGeometry(0.028, 0.004, 6, 16), rim, nx + ox, top + 0.01, nz + 0.16); t.rotation.x = Math.PI / 2; }
      box(gl, 0.02, 0.004, 0.004, rim, nx, top + 0.012, nz + 0.16);
    }
    const cupPos = [[nx - 0.15, top, nz + 0.1], [nx + 0.16, top, nz + 0.1], [hw - 0.42, 0.75, -0.25]][st.cup.slot];
    const cup = obj('cup');
    cyl(cup, 0.04, 0.034, 0.12, M('#e6f0f4', { r: 0.05, opacity: 0.35 }), cupPos[0], cupPos[1] + 0.06, cupPos[2]);
    const wh = 0.11 * st.cup.water;
    cyl(cup, 0.034, 0.031, wh, M('#9fc6dc', { r: 0.1, opacity: 0.75 }), cupPos[0], cupPos[1] + 0.005 + wh / 2, cupPos[2]);

    // ── 링거대 ─────────────────────────
    const iv = obj('iv');
    const ivp = st.iv.pos === 0 ? [-hw + 1.3, -1.95] : [-hw + 1.35, -0.25];
    cyl(iv, 0.012, 0.012, 1.9, metal, ivp[0], 0.95, ivp[1]);
    for (let i = 0; i < 4; i++) { const l = box(iv, 0.3, 0.02, 0.03, metal, ivp[0], 0.04, ivp[1]); l.rotation.y = (i * Math.PI) / 2; l.translateX(0.12); }
    box(iv, 0.12, 0.18, 0.04, M('#e3eef0', { opacity: 0.6, r: 0.2 }), ivp[0] + 0.08, 1.72, ivp[1]);
    solid(ivp[0], ivp[1], 0.3, 0.3);

    // ── 슬리퍼 ─────────────────────────
    const sl = obj('slippers');
    const sp = st.slippers.pos === 0 ? [-hw + 1.3, -0.95, Math.PI / 2] : [-hw + 0.55, -0.2, 0];
    const slMat = M('#cfd8de'), strap = M('#5e7f9a');
    const slipper = (side, off) => {
      const g = new THREE.Group();
      const sole = add(g, new THREE.CylinderGeometry(0.5, 0.5, 0.025, 20), slMat, 0, 0.012, 0); sole.scale.set(0.11, 1, 0.27);
      // 엄지발가락 쪽이 볼록 → 좌우 구분
      const toe = add(g, new THREE.SphereGeometry(0.045, 10, 8), slMat, side * 0.03, 0.015, 0.1); toe.scale.y = 0.35;
      box(g, 0.11, 0.035, 0.06, strap, 0, 0.035, 0.05);
      box(g, 0.012, 0.012, 0.03, M('#e2a33f'), -side * 0.045, 0.05, 0.05);
      g.position.set(sp[0] + Math.cos(sp[2]) * off, 0, sp[1] - Math.sin(sp[2]) * off);
      g.rotation.y = sp[2];
      sl.add(g);
    };
    const sw = st.slippers.swapped ? -1 : 1;
    slipper(-1 * sw, -0.08 * sw); slipper(1 * sw, 0.08 * sw);

    // ── 풍경화 (서쪽 벽, 침대 위) ─────────────────────────
    if (st.frame1.present) {
      const f1 = obj('frame1');
      const g = new THREE.Group();
      box(g, 0.04, 0.68, 0.98, M('#6b4e35', { r: 0.6 }), 0, 0, 0);
      plane(g, 0.88, 0.58, M('#ffffff', { map: Tex.landscape() }), 0.021, 0, 0, Math.PI / 2);
      g.position.set(-hw + 0.03, 1.65, bz);
      if (st.frame1.flipped) g.rotation.x = Math.PI;
      f1.add(g);
    }

    // ── 세면대 + 거울 + 수건 (서쪽 벽 남쪽) ─────────────────────────
    const sink = obj('sink');
    box(sink, 0.45, 0.14, 0.55, white, -hw + 0.23, 0.85, 1.95);
    cyl(sink, 0.04, 0.04, 0.78, white, -hw + 0.15, 0.39, 1.95);
    cyl(sink, 0.012, 0.012, 0.14, metal, -hw + 0.08, 0.98, 1.95);
    box(sink, 0.02, 0.6, 0.45, M('#aeb9be', { r: 0.15, m: 0.5 }), -hw + 0.012, 1.55, 1.95);
    solid(-hw + 0.23, 1.95, 0.46, 0.56);
    const towel = obj('towel');
    cyl(towel, 0.01, 0.01, 0.42, metal, -hw + 0.06, 1.15, 1.25).rotation.x = Math.PI / 2;
    box(towel, 0.03, 0.5, 0.36, M(st.towel.color, { r: 1 }), -hw + 0.07, 0.92, 1.25);

    // ── 책상 + 위의 물건 (동쪽 벽) ─────────────────────────
    const dx = hw - 0.32, dz = -0.6;
    const desk = obj('desk');
    box(desk, 0.6, 0.04, 1.2, wood, dx, 0.73, dz);
    for (const [ox, oz] of [[-0.27, -0.56], [0.27, -0.56], [-0.27, 0.56], [0.27, 0.56]]) box(desk, 0.04, 0.72, 0.04, wood, dx + ox, 0.36, dz + oz);
    solid(dx, dz, 0.62, 1.22);
    const book = obj('book');
    const title = SB.Rules.TITLES[st.book.title][st.book.swapped ? 1 : 0];
    const bookColors = ['#7a4b3a', '#33506b', '#4f6b47', '#6b3f5e'];
    const bk = new THREE.Group();
    box(bk, 0.2, 0.03, 0.28, M(bookColors[st.book.title]), 0, 0, 0);
    const cv = plane(bk, 0.19, 0.27, M('#ffffff', { map: Tex.cover(title, bookColors[st.book.title]) }), 0, 0.016, 0);
    cv.rotation.x = -Math.PI / 2;
    bk.position.set(dx - 0.08, 0.765, dz - 0.3); bk.rotation.y = Math.PI / 2 + 0.15;
    book.add(bk);
    if (st.radio.present) {
      const radio = obj('radio');
      box(radio, 0.12, 0.13, 0.24, M('#b9a58a', { r: 0.6 }), dx + 0.15, 0.815, dz + 0.3);
      add(radio, new THREE.CircleGeometry(0.045, 16), M('#3c3a36'), dx + 0.088, 0.815, dz + 0.36).rotation.y = -Math.PI / 2;
      cyl(radio, 0.004, 0.004, 0.3, metal, dx + 0.18, 1.0, dz + 0.2).rotation.x = 0.4;
    }
    const fam = obj('family');
    const fg = new THREE.Group();
    box(fg, 0.02, 0.15, 0.2, M('#3d3a36'), 0, 0, 0);
    plane(fg, 0.17, 0.125, M('#ffffff', { map: Tex.family(st.family.people) }), -0.011, 0, 0, -Math.PI / 2);
    fg.position.set(dx + 0.18, 0.83, dz - 0.05); fg.rotation.z = 0.12;
    fam.add(fg);

    // ── 의자 ─────────────────────────
    const chair = obj('chair');
    const cp = [[hw - 0.85, -0.6, -Math.PI / 2], [0.1, -2.25, 0.4], [0.75, 2.35, Math.PI]][st.chair.pos];
    const cg = new THREE.Group();
    const chM = M('#5f7d8c', { r: 0.7 });
    box(cg, 0.44, 0.05, 0.44, chM, 0, 0.45, 0);
    box(cg, 0.44, 0.45, 0.04, chM, 0, 0.7, 0.21);
    for (const [ox, oz] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) cyl(cg, 0.015, 0.015, 0.45, metal, ox, 0.225, oz);
    cg.position.set(cp[0], 0, cp[1]); cg.rotation.y = cp[2];
    chair.add(cg);
    solid(cp[0], cp[1], 0.46, 0.46);

    // ── 벽시계·달력·인물화·콘센트 (동쪽 벽) ─────────────────────────
    const clock = obj('clock');
    const time = opts.time || (mode === 'night' ? '22:47' : '06:52');
    cyl(clock, 0.235, 0.235, 0.04, M('#2b2b2b'), hw - 0.02, 2.0, dz, 32).rotation.z = Math.PI / 2;
    plane(clock, 0.44, 0.44, M('#ffffff', { map: Tex.clock(st.clock.numerals, st.clock.mirror, time), opacity: 0.999 }), hw - 0.043, 2.0, dz, -Math.PI / 2);
    const cal = obj('calendar');
    plane(cal, 0.24, 0.3, M('#ffffff', { map: Tex.calendar(st.calendar.day, st.calendar.wrong) }), hw - 0.005, 1.45, 0.45, -Math.PI / 2);
    const f2 = obj('frame2');
    box(f2, 0.04, 0.66, 0.5, M('#2f2620', { r: 0.5 }), hw - 0.025, 1.6, 1.2);
    plane(f2, 0.42, 0.56, M('#ffffff', { map: Tex.portrait(st.frame2.turn) }), hw - 0.047, 1.6, 1.2, -Math.PI / 2);
    const outl = obj('outlets');
    [-1.55, 0.85, 0.25].slice(0, st.outlets.count).forEach((z) => {
      box(outl, 0.015, 0.11, 0.08, M('#f1f0ea', { r: 0.4 }), hw - 0.008, 0.3, z);
      box(outl, 0.004, 0.012, 0.012, dark, hw - 0.017, 0.3, z - 0.018);
      box(outl, 0.004, 0.012, 0.012, dark, hw - 0.017, 0.3, z + 0.018);
    });

    // ── 옷장 ─────────────────────────
    const wd = obj('wardrobe');
    const wdx = hw - 0.3, wdz = 2.3, wdM = M('#c8b89c', { r: 0.7 });
    box(wd, 0.6, 2.0, 1.0, wdM, wdx, 1.0, wdz);
    box(wd, 0.005, 1.9, 0.004, M('#6d5f4c'), wdx - 0.302, 1.0, wdz);
    if (st.wardrobe.ajar) {
      box(wd, 0.01, 1.9, 0.48, M('#151311'), wdx - 0.305, 1.0, wdz + 0.25);
      const dg = new THREE.Group();
      box(dg, 0.03, 1.9, 0.48, wdM, 0, 0, -0.24);
      dg.position.set(wdx - 0.32, 1.0, wdz + 0.49); dg.rotation.y = -0.7;
      wd.add(dg);
    } else {
      box(wd, 0.02, 0.12, 0.02, metal, wdx - 0.31, 1.0, wdz + 0.06);
    }
    solid(wdx, wdz, 0.62, 1.02);

    // ── 휴지통 ─────────────────────────
    const tr = obj('trash');
    const tp = st.trash.pos === 0 ? [hw - 0.25, 0.45] : [0.45, 2.7];
    cyl(tr, 0.12, 0.1, 0.3, M('#8a9ba3', { r: 0.6 }), tp[0], 0.15, tp[1]);
    solid(tp[0], tp[1], 0.25, 0.25);

    // ── 화분 (창가 바닥) ─────────────────────────
    if (st.plant.present) {
      const pl = obj('plant');
      const px = hw - 0.35, pz2 = -2.6;
      cyl(pl, 0.15, 0.11, 0.3, M('#b0664a', { r: 0.8 }), px, 0.15, pz2);
      cyl(pl, 0.012, 0.012, 0.5, M('#5a6b3c'), px, 0.5, pz2);
      for (let i = 0; i < st.plant.leaves; i++) {
        const a = (i / st.plant.leaves) * Math.PI * 2;
        const lf = add(pl, new THREE.SphereGeometry(0.1, 10, 6), M('#5f8f4e', { r: 0.7 }), px + Math.cos(a) * 0.12, 0.6 + (i % 2) * 0.12, pz2 + Math.sin(a) * 0.12);
        lf.scale.set(1.3, 0.25, 0.55); lf.rotation.y = -a; lf.rotation.z = 0.4;
      }
      solid(px, pz2, 0.32, 0.32);
    }

    // ── 러그 ─────────────────────────
    const rug = obj('rug');
    const rg = plane(rug, 1.7, 1.1, M(st.rug.color, { r: 1 }), 0, 0.004, 0.6); rg.rotation.x = -Math.PI / 2;

    // ── 문·스위치·안내문·가운 (남쪽 벽) ─────────────────────────
    const door = obj('door');
    box(door, 0.93, 2.08, 0.05, M('#a7b3ad', { r: 0.6 }), -0.4, 1.04, D / 2 + 0.02);
    box(door, 0.04, 0.04, 0.14, metal, -0.05, 1.0, D / 2 - 0.05);
    plane(door, 0.34, 0.13, M('#ffffff', { map: Tex.plate(st.door.name) }), -0.4, 1.55, D / 2 - 0.006, Math.PI);
    const frameM = M('#e2e0d8');
    box(door, 0.06, 2.12, 0.1, frameM, dx0 - 0.03, 1.06, D / 2);
    box(door, 0.06, 2.12, 0.1, frameM, dx1 + 0.03, 1.06, D / 2);
    box(door, 1.06, 0.06, 0.1, frameM, -0.4, dy1 + 0.03, D / 2);
    const swt = obj('switch');
    box(swt, 0.09, 0.13, 0.015, M('#f2f1ec', { r: 0.4 }), 0.35, st.switch.high ? 1.5 : 1.2, D / 2 - 0.008);
    box(swt, 0.03, 0.05, 0.012, M('#d8d6ce'), 0.35, st.switch.high ? 1.5 : 1.2, D / 2 - 0.02);
    const nt = obj('notice');
    plane(nt, 0.4, 0.53, M('#ffffff', { map: Tex.notice(st.notice.alt) }), -1.7, 1.45, D / 2 - 0.005, Math.PI);
    const coat = obj('coat');
    box(coat, 0.05, 0.05, 0.08, metal, 1.25, 1.75, D / 2 - 0.04);
    const gown = add(coat, new THREE.CylinderGeometry(0.15, 0.27, 1.0, 16), M(st.coat.color, { r: 1 }), 1.25, 1.24, D / 2 - 0.09);
    gown.scale.z = 0.32;
    box(coat, 0.34, 0.06, 0.1, M(st.coat.color, { r: 1 }), 1.25, 1.72, D / 2 - 0.08);

    // ── 꿈의 흔적 (침식) ─────────────────────────
    if (st.traces.footprints) {
      const fp = obj('footprints');
      const p = plane(fp, 0.6, 1.2, M('#ffffff', { map: Tex.footprints(), opacity: 0.99, r: 0.2 }), -0.4, 0.006, 2.1);
      p.rotation.x = -Math.PI / 2; p.material.transparent = true;
      const p2 = plane(fp, 0.6, 1.2, p.material, -0.75, 0.006, 0.9);
      p2.rotation.x = -Math.PI / 2; p2.rotation.z = 0.5;
    }
    if (st.traces.sign) {
      const sg = obj('sign');
      const s = box(sg, 0.9, 0.34, 0.03, [M('#1f5e43'), M('#1f5e43'), M('#1f5e43'), M('#1f5e43'), M('#ffffff', { map: Tex.sign('출구 없음', 'EXIT  ✕') }), M('#1f5e43')], 1.7, 0.4, 2.85);
      s.rotation.x = -0.25; s.rotation.y = Math.PI;
    }

    // ── 조명 ─────────────────────────
    const lights = new THREE.Group();
    if (mode === 'night') {
      lights.add(new THREE.HemisphereLight(0xc8d0e0, 0x3a3028, 0.5));
      const c = new THREE.PointLight(0xffefd2, 0.65, 10, 1.4); c.position.set(0, 2.5, 0); lights.add(c);
      const l = new THREE.PointLight(0xffc98a, 0.9, 4.5, 1.6); l.position.set(nx - 0.1, top + 0.4, nz - 0.05); lights.add(l);
      const w = new THREE.PointLight(0x6b85c9, 0.25, 4); w.position.set(0.6, 1.6, -D / 2 + 0.4); lights.add(w);
    } else {
      lights.add(new THREE.HemisphereLight(st.window.rain ? 0xc8cdd2 : 0xe2ecf7, 0x4a4038, st.window.rain ? 0.6 : 0.7));
      const s = new THREE.DirectionalLight(st.window.rain ? 0xcdd5dc : 0xfff0d8, st.window.rain ? 0.45 : 0.85);
      s.position.set(0.6, 2.4, -6); s.target.position.set(-0.5, 0, 1); lights.add(s); lights.add(s.target);
      const f = new THREE.PointLight(0xdde6f0, 0.35, 8); f.position.set(0, 2.3, 1); lights.add(f);
    }
    root.add(lights);

    const picks = [];
    root.traverse((m) => { if (m.isMesh) picks.push(m); });
    const pad = 0.22;
    return { group: root, objects, colliders, picks, lights, bounds: { x0: -hw + pad, x1: hw - pad, z0: -D / 2 + pad, z1: D / 2 - pad } };
  }

  function objOf(mesh) {
    let o = mesh;
    while (o && !(o.userData && o.userData.obj)) o = o.parent;
    return o ? o.userData.obj : null;
  }

  function dispose(room) {
    room.group.traverse((m) => { if (m.isMesh) m.geometry.dispose(); });
  }

  SB.Room = { build, objOf, dispose, D, H };
})();
