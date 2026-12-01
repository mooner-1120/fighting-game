// 캔버스로 그리는 텍스처 (외부 이미지 없음)
(function () {
  'use strict';
  const SB = (window.SB = window.SB || {});
  const SERIF = '"Gowun Batang", "Nanum Myeongjo", serif';
  const SANS = '"Noto Sans KR", "Apple SD Gothic Neo", sans-serif';
  const cache = new Map();

  function make(key, w, h, draw, opts) {
    if (cache.has(key)) return cache.get(key);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    draw(g, w, h);
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    if (opts && opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.repeat[0], opts.repeat[1]); }
    cache.set(key, t);
    return t;
  }
  function seeded(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
  function speckle(g, w, h, n, alpha, seed) {
    const r = seeded(seed || 7);
    for (let i = 0; i < n; i++) {
      const v = r() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${alpha * r()})`;
      g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
    }
  }

  const T = {
    wall: () => make('wall', 256, 256, (g, w, h) => {
      g.fillStyle = '#d9d6cc'; g.fillRect(0, 0, w, h); speckle(g, w, h, 1800, 0.06, 3);
    }, { repeat: [3, 2] }),
    floor: () => make('floor', 256, 256, (g, w, h) => {
      g.fillStyle = '#b9b3a4'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(70,60,50,.25)'; g.lineWidth = 2;
      for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.stroke(); g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); }
      speckle(g, w, h, 1400, 0.08, 11);
    }, { repeat: [3, 3] }),
    ceiling: () => make('ceil', 128, 128, (g, w, h) => {
      g.fillStyle = '#e4e2dc'; g.fillRect(0, 0, w, h); speckle(g, w, h, 900, 0.1, 5);
    }, { repeat: [4, 4] }),

    clock(numerals, mirror, time) {
      return make(`clock${numerals}${mirror}${time}`, 256, 256, (g, w) => {
        const c = w / 2;
        g.fillStyle = '#f4f1e8'; g.beginPath(); g.arc(c, c, c - 4, 0, 7); g.fill();
        g.lineWidth = 10; g.strokeStyle = '#2b2b2b'; g.stroke();
        g.fillStyle = '#222'; g.font = `600 30px ${SANS}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        for (let i = 1; i <= numerals; i++) {
          const a = (i / numerals) * Math.PI * 2;
          const x = c + Math.sin(a) * 92, y = c - Math.cos(a) * 92;
          g.save(); g.translate(x, y); if (mirror) g.scale(-1, 1); g.fillText(String(i), 0, 0); g.restore();
        }
        for (let i = 0; i < 60; i++) {
          const a = (i / 60) * Math.PI * 2, r1 = i % 5 ? 112 : 106;
          g.lineWidth = i % 5 ? 1.5 : 3; g.beginPath();
          g.moveTo(c + Math.sin(a) * r1, c - Math.cos(a) * r1); g.lineTo(c + Math.sin(a) * 117, c - Math.cos(a) * 117); g.stroke();
        }
        const [hh, mm] = time.split(':').map(Number);
        const hand = (a, len, wd) => { g.lineWidth = wd; g.lineCap = 'round'; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.sin(a) * len, c - Math.cos(a) * len); g.stroke(); };
        hand(((hh % 12) + mm / 60) / 12 * Math.PI * 2, 55, 8);
        hand((mm / 60) * Math.PI * 2, 85, 5);
        g.fillStyle = '#b33'; g.beginPath(); g.arc(c, c, 6, 0, 7); g.fill();
      });
    },

    landscape: () => make('land', 256, 170, (g, w, h) => {
      const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#8db4cf'); sky.addColorStop(1, '#e9d6b2');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      g.fillStyle = '#f6e7a8'; g.beginPath(); g.arc(190, 48, 20, 0, 7); g.fill();
      g.fillStyle = '#6f8f6a'; g.beginPath(); g.moveTo(0, 120); g.quadraticCurveTo(80, 70, 160, 115); g.quadraticCurveTo(210, 95, 256, 110); g.lineTo(256, 170); g.lineTo(0, 170); g.fill();
      g.fillStyle = '#4e6b4c'; g.beginPath(); g.moveTo(0, 150); g.quadraticCurveTo(120, 115, 256, 145); g.lineTo(256, 170); g.lineTo(0, 170); g.fill();
      g.fillStyle = '#efe7d8'; g.fillRect(60, 112, 26, 18); g.fillStyle = '#a14d3a';
      g.beginPath(); g.moveTo(56, 113); g.lineTo(73, 100); g.lineTo(90, 113); g.fill();
      g.fillStyle = '#3d2f26'; g.fillRect(70, 120, 6, 10);
    }),

    portrait(turn) {
      return make('portrait' + turn, 180, 240, (g, w, h) => {
        const bg = g.createRadialGradient(90, 100, 10, 90, 120, 150); bg.addColorStop(0, '#5a4a3c'); bg.addColorStop(1, '#1d1712');
        g.fillStyle = bg; g.fillRect(0, 0, w, h);
        g.fillStyle = '#2c2a33'; g.beginPath(); g.moveTo(20, 240); g.quadraticCurveTo(90, 150, 160, 240); g.fill();
        g.fillStyle = '#c9a588';
        g.fillRect(78, 140, 24, 24);
        const fx = turn ? 74 : 90;
        g.beginPath(); g.ellipse(fx, 105, turn ? 30 : 34, 44, 0, 0, 7); g.fill();
        g.fillStyle = '#2a1f19'; g.beginPath(); g.ellipse(turn ? 82 : 90, 72, 38, 22, 0, Math.PI, 0); g.fill();
        g.fillStyle = '#1b1411';
        if (turn) {
          // 고개를 돌려 왼쪽(침대 쪽)을 본다 — 눈 하나, 옆얼굴 코
          g.beginPath(); g.ellipse(60, 102, 5, 3, 0, 0, 7); g.fill();
          g.fillStyle = '#b48c70'; g.beginPath(); g.moveTo(46, 104); g.lineTo(38, 120); g.lineTo(48, 122); g.fill();
          g.fillStyle = '#7a4a40'; g.fillRect(48, 132, 12, 3);
        } else {
          g.beginPath(); g.ellipse(77, 102, 5, 3, 0, 0, 7); g.ellipse(103, 102, 5, 3, 0, 0, 7); g.fill();
          g.fillStyle = '#b48c70'; g.fillRect(88, 106, 4, 16);
          g.fillStyle = '#7a4a40'; g.fillRect(80, 132, 20, 3);
        }
        g.strokeStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 40; i++) { g.beginPath(); g.moveTo(Math.random() * w, Math.random() * h); g.lineTo(Math.random() * w, Math.random() * h); g.stroke(); }
      });
    },

    cover(title, color) {
      return make('cover' + title + color, 128, 180, (g, w, h) => {
        g.fillStyle = color; g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, 0, 10, h);
        g.fillStyle = '#f3ead6'; g.font = `700 22px ${SERIF}`; g.textAlign = 'center';
        const parts = title.split(' ');
        parts.forEach((p, i) => g.fillText(p, w / 2 + 4, 60 + i * 30));
        g.font = `400 11px ${SANS}`; g.fillText('세레니티 문고', w / 2 + 4, 160);
      });
    },

    calendar(day, wrong) {
      const d = wrong ? day + 3 : day;
      return make('cal' + d, 160, 200, (g, w, h) => {
        g.fillStyle = '#fbfaf5'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#b8473c'; g.fillRect(0, 0, w, 42);
        g.fillStyle = '#fff'; g.font = `700 24px ${SANS}`; g.textAlign = 'center'; g.fillText('12월', w / 2, 30);
        g.fillStyle = '#222'; g.font = `700 92px ${SANS}`; g.fillText(String(d), w / 2, 140);
        const dow = ['화', '수', '목', '금', '토', '일', '월'][(d - 1) % 7];
        g.font = `400 20px ${SANS}`; g.fillText(dow + '요일', w / 2, 180);
      });
    },

    plate(name) {
      return make('plate' + name, 256, 96, (g, w, h) => {
        g.fillStyle = '#e9e4d6'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#8b8473'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
        g.fillStyle = '#2e3a36'; g.font = `700 40px ${SANS}`; g.textAlign = 'center'; g.fillText('307', 70, 62);
        g.font = `500 34px ${SANS}`; g.fillText(name, 175, 62);
      });
    },

    notice(alt) {
      const lines = SB.Rules.NOTICE.slice();
      if (alt) lines[4] = SB.Rules.NOTICE_ALT;
      return make('notice' + alt, 256, 340, (g, w, h) => {
        g.fillStyle = '#f7f5ee'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#4f7a6c'; g.fillRect(0, 0, w, 54);
        g.fillStyle = '#fff'; g.font = `700 24px ${SANS}`; g.textAlign = 'center'; g.fillText(lines[0], w / 2, 36);
        g.fillStyle = '#2a2a2a'; g.textAlign = 'left'; g.font = `500 15px ${SANS}`;
        lines.slice(1).forEach((l, i) => g.fillText(l, 16, 100 + i * 52));
        g.fillStyle = '#7b7b7b'; g.font = `400 12px ${SANS}`; g.fillText('세레니티 수면의학연구소', 16, 322);
      });
    },

    family(people) {
      return make('family' + people, 160, 120, (g, w, h) => {
        const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#a8c3d6'); bg.addColorStop(1, '#d9cbb0');
        g.fillStyle = bg; g.fillRect(0, 0, w, h);
        g.fillStyle = '#6c8a64'; g.fillRect(0, 86, w, 34);
        const xs = people === 3 ? [42, 80, 122] : [58, 104];
        xs.forEach((x, i) => {
          const tall = i === 2 ? 1.12 : 1;
          g.fillStyle = i === 2 ? '#1a1a1a' : ['#c46a5c', '#5c7cc4'][i];
          g.fillRect(x - 12, 60 / tall + 8, 24, 60);
          g.fillStyle = i === 2 ? '#111' : '#e5c3a2';
          g.beginPath(); g.arc(x, 56 / tall + 4, 11, 0, 7); g.fill();
        });
      });
    },

    sky(morning, rain) {
      return make(`sky${morning}${rain}`, 256, 192, (g, w, h) => {
        const s = g.createLinearGradient(0, 0, 0, h);
        if (morning) { s.addColorStop(0, rain ? '#8c97a3' : '#9cc4e4'); s.addColorStop(1, rain ? '#c2c6c8' : '#f2e3c6'); }
        else { s.addColorStop(0, '#05070f'); s.addColorStop(1, rain ? '#1a2130' : '#1b2440'); }
        g.fillStyle = s; g.fillRect(0, 0, w, h);
        // 먼 나무와 담장
        g.fillStyle = morning ? (rain ? '#58635c' : '#5b7a56') : '#070a0f';
        for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(i * 32 + 10, 150, 26 + (i % 3) * 6, 0, 7); g.fill(); }
        g.fillRect(0, 150, w, 42);
        if (!morning && !rain) { g.fillStyle = '#e8e3c8'; g.beginPath(); g.arc(200, 40, 11, 0, 7); g.fill(); }
        if (rain) {
          g.strokeStyle = morning ? 'rgba(255,255,255,.55)' : 'rgba(180,200,230,.45)'; g.lineWidth = 1.4;
          const r = seeded(99);
          for (let i = 0; i < 160; i++) { const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 3, y + 14); g.stroke(); }
          g.fillStyle = 'rgba(255,255,255,.18)';
          for (let i = 0; i < 40; i++) { g.beginPath(); g.arc(r() * w, r() * h, 1 + r() * 2.5, 0, 7); g.fill(); }
        }
      });
    },

    // 갑툭튀용 얼굴
    scaryFace: () => make('scary', 256, 340, (g, w, h) => {
      g.fillStyle = '#0b0a0a'; g.fillRect(0, 0, w, h);
      const fg = g.createRadialGradient(128, 150, 10, 128, 175, 150);
      fg.addColorStop(0, '#ece6da'); fg.addColorStop(0.65, '#b3a896'); fg.addColorStop(1, '#1e1b18');
      g.fillStyle = fg; g.beginPath(); g.ellipse(128, 175, 92, 145, 0, 0, 7); g.fill();
      g.fillStyle = '#050505'; g.beginPath(); g.moveTo(14, 0); g.lineTo(242, 0); g.lineTo(236, 170);
      g.quadraticCurveTo(206, 62, 128, 52); g.quadraticCurveTo(50, 62, 20, 170); g.fill();
      g.fillStyle = '#000';
      for (const x of [86, 170]) { g.beginPath(); g.ellipse(x, 158, 25, 33, x < 128 ? 0.15 : -0.15, 0, 7); g.fill(); }
      g.fillStyle = '#fff'; g.beginPath(); g.arc(90, 162, 2.5, 0, 7); g.arc(166, 162, 2.5, 0, 7); g.fill();
      g.fillStyle = '#000'; g.beginPath(); g.ellipse(128, 262, 30, 56, 0, 0, 7); g.fill();
      g.fillStyle = '#d6cdbb'; for (let i = 0; i < 5; i++) g.fillRect(107 + i * 9, 210, 5, 10);
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2;
      for (let i = 0; i < 14; i++) { g.beginPath(); const x = 60 + Math.random() * 136; g.moveTo(x, 200 + Math.random() * 40); g.lineTo(x + (Math.random() - 0.5) * 30, 300 + Math.random() * 40); g.stroke(); }
    }),

    footprints: () => make('foot', 256, 512, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = 'rgba(30,45,55,.55)';
      for (let i = 0; i < 6; i++) {
        const x = 90 + (i % 2) * 70, y = 470 - i * 82;
        g.beginPath(); g.ellipse(x, y, 16, 30, 0.1, 0, 7); g.fill();
        g.beginPath(); g.ellipse(x + 2, y - 40, 12, 14, 0, 0, 7); g.fill();
      }
    }),

    sign(text, sub) {
      return make('sign' + text + sub, 256, 96, (g, w, h) => {
        g.fillStyle = '#1f5e43'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#e9f5ee'; g.font = `700 36px ${SANS}`; g.textAlign = 'center'; g.fillText(text, w / 2, 52);
        g.font = `400 16px ${SANS}`; g.fillText(sub || '', w / 2, 80);
      });
    },

    cwall: () => make('cwall', 256, 256, (g, w, h) => {
      g.fillStyle = '#9fb0a5'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#6f8178'; g.fillRect(0, 196, w, 60);
      g.fillStyle = '#c8c9bb'; g.fillRect(0, 186, w, 10);
      speckle(g, w, h, 2400, 0.1, 21);
      g.fillStyle = 'rgba(60,40,30,.12)';
      for (let i = 0; i < 6; i++) g.fillRect(Math.random() * w, 0, 2 + Math.random() * 4, h * Math.random());
    }, { repeat: [2, 1] }),
    cfloor: () => make('cfloor', 256, 256, (g, w, h) => {
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
        g.fillStyle = (x + y) % 2 ? '#8d8a7d' : '#a9a595'; g.fillRect(x * 64, y * 64, 64, 64);
      }
      speckle(g, w, h, 2000, 0.12, 31);
    }, { repeat: [2, 4] }),
    doorNum(n) {
      return make('dn' + n, 128, 64, (g, w, h) => {
        g.fillStyle = '#e1dccd'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#2b2f2c'; g.font = `700 40px ${SANS}`; g.textAlign = 'center'; g.fillText(n, w / 2, 47);
      });
    },
  };

  SB.Tex = T;
  SB.FONTS = { SERIF, SANS };
})();
