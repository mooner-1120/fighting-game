// node sleep-boundary/tests/rules.test.js
const assert = require('assert');
const R = require('../js/rules.js');

const r = R.rng(42);
const base = R.baseState();

// 모든 변화는 실제로 상태를 바꾼다
for (const c of R.CHANGES) {
  const st = R.clone(base);
  if (c.ok && !c.ok(st)) continue;
  c.apply(st, R.rng(7));
  assert.notDeepStrictEqual(st, base, c.id + ' 가 아무것도 바꾸지 않음');
}

// 층 생성: 요청한 수만큼, 오브젝트당 하나씩
for (let i = 0; i < 200; i++) {
  for (const night of R.NIGHTS) for (const spec of night.layers.filter((l) => l.dream)) {
    const L = R.makeLayer(base, spec, r);
    const want = (spec.forced || []).length + (spec.easy || 0) + (spec.normal || 0) + (spec.hard || 0);
    assert.strictEqual(L.changes.length, want);
    const objs = L.changes.map((id) => R.byId[id].obj);
    assert.strictEqual(new Set(objs).size, objs.length);
    assert.notDeepStrictEqual(L.state, base);
  }
}

// 매일 재배치는 기준 방을 바꾼다
let b = base;
for (let d = 2; d <= 3; d++) { const n = R.clinicRearrange(b, d, r); assert.notDeepStrictEqual(n, b); assert.strictEqual(n.calendar.day, d); b = n; }

// 판정
const L = R.makeLayer(base, { forced: ['frame1_flip'], easy: 1 }, R.rng(3));
let j = R.judge(true, L.changes, true, ['frame1', 'desk']);
assert.strictEqual(j.kind, 'dream-dream'); assert.ok(j.fragment); assert.deepStrictEqual(j.wrong, ['desk']);
j = R.judge(true, L.changes, true, []); assert.ok(!j.fragment);
assert.strictEqual(R.judge(false, [], false, []).kind, 'real-real');
assert.strictEqual(R.judge(true, L.changes, false, []).kind, 'dream-real');
assert.strictEqual(R.judge(false, [], true, []).correct, false);

// 현실 점검: 현실은 항상 정상, 위장 확률 0이면 꿈은 항상 이상
for (let i = 0; i < 100; i++) { assert.ok(!R.checkAbnormal(false, 0, r)); assert.ok(R.checkAbnormal(true, 0, r)); }

// 퀴즈: 정답 하나
for (let i = 0; i < 100; i++) { const q = R.quiz(base, r); assert.strictEqual(q.options.filter((o) => o.correct).length, 1); assert.strictEqual(q.options.length, 3); }

// 최종 판별: 5개 중 정답 하나, 정답은 첫날 방과 같고 나머지는 다르다
const b2 = R.clinicRearrange(base, 2, r), b3 = R.clinicRearrange(b2, 3, r);
for (let i = 0; i < 50; i++) {
  const rooms = R.finalRooms([base, b2, b3], r);
  assert.strictEqual(rooms.length, 5);
  assert.strictEqual(rooms.filter((x) => x.correct).length, 1);
  for (const x of rooms) if (x.correct) assert.deepStrictEqual(x.state, base); else assert.notDeepStrictEqual(x.state, base);
}
assert.strictEqual(R.FRAGMENTS_NEEDED, 6);
console.log('rules ok');
