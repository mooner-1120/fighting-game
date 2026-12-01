// 악몽: 끝없이 이어지는 클리닉 복도 + 잠식자(그림자)
(function () {
  'use strict';
  const SB = (window.SB = window.SB || {});
  const L = 6, HW = 1.3, H = 2.8, N = 9;

  function build() {
    const M = SB.M, Tex = SB.Tex;
    const root = new THREE.Group();
    const wallM = M('#ffffff', { map: Tex.cwall() });
    const floorM = M('#ffffff', { map: Tex.cfloor(), r: 0.6 });
    const ceilM = M('#8e938c');
    const doorM = M('#6f7d76', { r: 0.6 });
    const frameM = M('#c7c6b8');
    const panelM = M('#fdfbf0', { e: '#f4f7e8', ei: 1 });
    const panelOff = M('#55574f');

    const slots = [];
    for (let i = 0; i < N; i++) {
      const g = new THREE.Group();
      const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
      const f = add(new THREE.PlaneGeometry(HW * 2, L), floorM, 0, 0, 0); f.rotation.x = -Math.PI / 2;
      const c = add(new THREE.PlaneGeometry(HW * 2, L), ceilM, 0, H, 0); c.rotation.x = Math.PI / 2;
      add(new THREE.PlaneGeometry(L, H), wallM, -HW, H / 2, 0).rotation.y = Math.PI / 2;
      add(new THREE.PlaneGeometry(L, H), wallM, HW, H / 2, 0).rotation.y = -Math.PI / 2;
      const panel = add(new THREE.BoxGeometry(0.5, 0.04, 1.4), panelM, 0, H - 0.02, 0);
      const door = new THREE.Group();
      const dm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.05, 0.95), doorM); dm.position.y = 1.03; door.add(dm);
      const fr = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.15, 1.1), frameM); fr.position.set(-0.01, 1.07, 0); fr.scale.set(1, 1, 1); door.add(fr);
      fr.renderOrder = -1; dm.position.x = 0.02;
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), M('#b9b4a2', { r: 0.3, m: 0.6 })); knob.position.set(0.07, 1.0, 0.35); door.add(knob);
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.13), M('#ffffff', { map: Tex.doorNum('305') }));
      plate.position.set(0.055, 1.65, 0); plate.rotation.y = Math.PI / 2; door.add(plate);
      g.add(door);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.3), M('#ffffff', { map: Tex.sign('수면검사실 →', 'SLEEP LAB') }));
      sign.position.set(0, 2.35, -L / 2 + 0.02); g.add(sign);
      const bench = new THREE.Group();
      const bm = M('#7d6a55');
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 1.4), bm); b1.position.y = 0.45; bench.add(b1);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.45, 1.4), bm); b2.position.set(-0.18, 0.72, 0); bench.add(b2);
      for (const z of [-0.6, 0.6]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.45, 0.04), M('#444')); l.position.set(0, 0.22, z); bench.add(l); }
      g.add(bench);
      root.add(g);
      slots.push({ g, door, plate, panel, sign, bench, k: null, side: 1 });
    }
    // 바깥 막다른 벽 없음 — 안개 속으로 이어진다

    function configure(s, k) {
      s.k = k;
      s.g.position.z = -k * L;
      s.side = (k & 1) ? 1 : -1;
      s.door.position.set(s.side * (HW - 0.03), 0, 0.6);
      s.door.rotation.y = s.side > 0 ? Math.PI : 0;
      // 문 번호는 볼 때마다 바뀐다 (가끔 307)
      const n = Math.random() < 0.18 ? '307' : String(301 + Math.floor(Math.random() * 18));
      s.plate.material = M('#ffffff', { map: Tex.doorNum(n) });
      s.num = n;
      s.sign.visible = Math.random() < 0.3;
      s.bench.visible = Math.random() < 0.35;
      s.bench.position.set(-s.side * (HW - 0.25), 0, -1.2);
      s.bench.rotation.y = s.side > 0 ? 0 : Math.PI;
      s.panel.material = Math.random() < 0.15 ? panelOff : panelM;
    }

    // 조명: 가까운 구간 3개만 실제 조명
    const lights = [];
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xe8f0dc, 0.9, 9, 1.6); root.add(l); lights.push(l); }
    root.add(new THREE.HemisphereLight(0x6f8a7a, 0x1a1512, 0.25));

    // 잠식자
    const shadow = new THREE.Group();
    const sm = new THREE.MeshBasicMaterial({ color: 0x020203, transparent: true, opacity: 0.94 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.32, 1.7, 12), sm); body.position.y = 0.95; shadow.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), sm); head.position.y = 1.98; head.scale.y = 1.25; shadow.add(head);
    const arms = [];
    for (const sx of [-1, 1]) {
      const a = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.025, 1.3, 8), sm);
      a.position.set(sx * 0.24, 1.1, 0); a.rotation.z = sx * 0.08; shadow.add(a); arms.push(a);
    }
    const haze = new THREE.Mesh(new THREE.SphereGeometry(0.75, 14, 10), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.14, depthWrite: false }));
    haze.position.y = 1.1; haze.scale.set(0.6, 1.4, 0.6); shadow.add(haze);
    root.add(shadow);

    // 출구 (307호 문, 따뜻한 빛)
    const exit = new THREE.Group();
    const ed = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.05, 0.95), M('#c9b38d', { e: '#ffcf8a', ei: 0.35 })); ed.position.y = 1.03; exit.add(ed);
    const ep = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.13), M('#ffffff', { map: Tex.doorNum('307'), e: '#ffffff', ei: 0.2 }));
    ep.position.set(0.035, 1.65, 0); ep.rotation.y = Math.PI / 2; exit.add(ep);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.05), new THREE.MeshBasicMaterial({ color: 0xffd9a0 }));
    glow.position.set(0.12, 0.02, 0); glow.rotation.set(-Math.PI / 2, 0, Math.PI / 2); exit.add(glow);
    const el = new THREE.PointLight(0xffc477, 1.6, 6, 1.5); el.position.set(0.6, 1.4, 0); exit.add(el);
    exit.visible = false;
    root.add(exit);

    let t = 0;
    function update(pz, dt) {
      t += dt;
      const base = Math.round(-pz / L);
      for (let k = base - 4; k <= base + 4; k++) {
        const s = slots[((k % N) + N) % N];
        if (s.k !== k) configure(s, k);
      }
      lights.forEach((l, i) => {
        const k = base - 1 + i;
        l.position.set(0, H - 0.3, -k * L);
        const flick = Math.sin(t * 37 + i * 3) > 0.96 || Math.random() < 0.01 ? 0.15 : 1;
        l.intensity = 0.72 * flick;
      });
      arms.forEach((a, i) => { a.rotation.x = Math.sin(t * 1.7 + i) * 0.08; });
      head.position.x = Math.sin(t * 9) * 0.012;
    }

    function nearestDoor(px, pz) {
      let best = null, bd = 1e9;
      for (const s of slots) {
        if (s.k == null) continue;
        const dx = s.door.position.x - px, dz = s.g.position.z + 0.6 - pz;
        const d = Math.hypot(dx, dz);
        if (d < bd) { bd = d; best = { slot: s, d, x: s.door.position.x, z: s.g.position.z + 0.6, num: s.num }; }
      }
      return best;
    }

    function setExit(z, side) {
      exit.visible = true;
      exit.position.set(side * (HW - 0.02), 0, z);
      exit.rotation.y = side > 0 ? Math.PI : 0;
    }

    return { group: root, update, shadow, exit, setExit, nearestDoor, L, HW, H };
  }

  SB.Corridor = { build, HW };
})();
