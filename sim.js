// 에어컨 구매 추이 시뮬레이터의 계산 부분. 화면과 분리해 두어 node에서도 검사할 수 있어요.
const Sim = (() => {
  const REF = 20000, FIRST = 2026, LAST = 2035;
  const B0 = 2.86; // 소득층별 자료가 없는 나라에 쓰는 소득 민감도 (엑셀 첫 버전의 값)
  const sens = c => c.b ?? B0; // 자료가 있으면 소득층별 실제 보급률에 맞춘 나라별 값 (check.js)
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const logit = z => 1 / (1 + Math.exp(-z));
  // 정규분포 역함수 (Acklam 근사)
  function inv(p) {
    const a=[-39.69683028665376,220.9460984245205,-275.9285104469687,138.357751867269,-30.66479806614716,2.506628277459239],
      b=[-54.47609879822406,161.5858368580409,-155.6989798598866,66.80131188771972,-13.28068155288572],
      c=[-.007784894002430293,-.3223964580411365,-2.400758277161838,-2.549732539343734,4.374664141464968,2.938163982698783],
      d=[.007784695709041462,.3224671290700398,2.445134137142996,3.754408661907416];
    if (p > .97575) return -inv(1 - p);
    if (p < .02425) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1); }
    const q = p - .5, r = q * q;
    return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q/(((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1);
  }
  const Z = Array.from({ length: 400 }, (_, i) => inv((i + .5) / 400));
  const sigma = g => Math.SQRT2 * inv((1 + g / 100) / 2); // 지니계수를 로그정규 소득 분포의 폭으로
  const ceil = cdd => clamp(.994 - 1.17 * Math.exp(-.00298 * cdd), .01, .994); // CLASP 기술 부록
  const share = (a, inc, g, B) => { const s = sigma(g); let t = 0; for (const z of Z) t += logit(a + B * Math.log(inc * Math.exp(s * z - s * s / 2) / REF)); return t / Z.length; };
  function solve(target, inc, g, B) { let lo = -40, hi = 40; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; share(m, inc, g, B) < target ? lo = m : hi = m; } return (lo + hi) / 2; }
  // 기준 연도의 실제 보급률과 맞도록 나라별 구매 성향을 정함
  function tune(c, B = sens(c)) {
    const [y, p] = c.anchor, obs = p / 100, lift = Math.max(0, Math.min(.99, obs + .03) - ceil(c.cdd));
    return { lift, a: solve(obs / Math.min(.99, ceil(c.cdd) + lift), c.gdp[y], c.gini, B) };
  }
  // 2018년 무렵 보급률에서 2025년까지, 소득으로 설명되지 않는 변화가 2035년까지 같은 속도로 이어질 때의 구매 성향
  function momentum(c, B = sens(c)) {
    const [y, p] = c.past, t = tune(c, B), a = solve(p / 100 / Math.min(.99, ceil(c.cdd) + t.lift), c.gdp[y], c.gini, B);
    return t.a + (t.a - a) / (2025 - y) * 10;
  }
  const trend = c => (c.gdp[2025] / c.gdp[2018]) ** (1 / 7) - 1;
  function rng(s) { return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  // o: growth 소득 증가율, heat 2035년까지 더위 변화율, gini 2035년까지 지니 변화, life 교체 주기, a 2035년에 도달할 구매 성향, b 소득 민감도
  // wave: { years 폭염이 오는 해, t 평년보다 높은 기온, k 1도당 구매 증가율, fresh 늘어난 첫 구매 중 곧 살 가구가 아니라 무작위 가구의 비율 }. 늘어난 구매는 아직 없는 가구와 오래된 에어컨이 있는 가구에서 나오므로 이후 구매가 줄어듦
  // q: 소득 순으로 200가구씩 나눈 층. 0이 하위 20%, 4가 상위 20%
  function run(c, o = {}, seed = 1, n = 1000) {
    const B = o.b ?? sens(c), t = tune(c, B), r = rng(seed * 7919), g = o.growth ?? trend(c), life = o.life ?? 12, H = [];
    for (let i = 0; i < n; i++) H.push({ z: inv(clamp(r(), 1e-6, 1 - 1e-6)), u: r(), v: r(), l: life * (.6 + .8 * r()), age: -1, k: r() });
    H.map((h, i) => [h.z, i]).sort((x, y) => x[0] - y[0]).forEach(([, i], j) => H[i].q = Math.floor(j * 5 / n));
    const years = []; let inc = c.gdp[2018];
    for (let y = 2018; y <= LAST; y++) {
      const f = clamp((y - 2025) / 10, 0, 1);
      inc = y <= 2025 ? c.gdp[y] : inc * (1 + g);
      const s = sigma(clamp(c.gini + (o.gini ?? 0) * f, 15, 65)), a = t.a + ((o.a ?? t.a) - t.a) * f;
      const cap = Math.min(.99, ceil(c.cdd * (1 + (o.heat ?? 0) * f)) + t.lift);
      let own = 0, first = 0, again = 0; const state = new Uint8Array(n), q = Array.from({ length: 5 }, () => ({ own: 0, first: 0, again: 0 }));
      H.forEach((h, i) => {
        const want = h.v < cap && logit(a + B * Math.log(inc * Math.exp(s * h.z - s * s / 2) / REF)) > h.u;
        if (h.age < 0) { if (want) { if (y === 2018) h.age = h.k * h.l; else { h.age = 0; first++; q[h.q].first++; state[i] = 2; } } }
        else if (++h.age >= h.l) { h.age = 0; again++; q[h.q].again++; state[i] = 3; }
        if (h.age >= 0) { own++; q[h.q].own++; if (!state[i]) state[i] = 1; }
      });
      if (o.wave && o.wave.years.includes(y)) {
        const m = (1 + o.wave.k) ** o.wave.t - 1, take = (x, k) => { // k: 2 첫 구매, 3 교체
          const e = Math.floor(x * m + r()), score = h => k === 2 ? logit(a + B * Math.log(inc * Math.exp(s * h.z - s * s / 2) / REF)) / h.u : h.age / h.l;
          const pick = H.map((h, i) => [h, i]).filter(([h, i]) => k === 2 ? h.age < 0 && h.v < cap : h.age > 0 && !(state[i] > 1)).sort((p, q) => score(q[0]) - score(p[0]));
          const near = k === 2 ? e - Math.round(e * (o.wave.fresh ?? 0)) : e, rest = pick.splice(near).sort((p, q) => p[0].k - q[0].k); pick.push(...rest.slice(0, e - near));
          for (const [h, i] of pick) { h.age = 0; state[i] = k; const w = q[h.q]; if (k === 2) { own++; first++; w.own++; w.first++; } else { again++; w.again++; } }
        };
        const f0 = first, a0 = again; take(f0, 2); take(a0, 3);
      }
      years.push({ y, inc, own: own / n * 100, first: first / n * 100, again: again / n * 100, state, q: q.map(v => ({ own: v.own / n * 500, first: v.first / n * 500, again: v.again / n * 500 })) });
    }
    years.band = H.map(h => h.q);
    return years;
  }
  function mean(c, o, runs = 20) {
    const R = Array.from({ length: runs }, (_, i) => run(c, o, i + 1));
    return R[0].map((d, j) => ({ y: d.y, inc: d.inc, ...Object.fromEntries(['own', 'first', 'again'].map(k => [k, R.reduce((s, r) => s + r[j][k], 0) / runs])),
      q: d.q.map((_, i) => Object.fromEntries(['own', 'first', 'again'].map(k => [k, R.reduce((s, r) => s + r[j].q[i][k], 0) / runs]))) }));
  }
  // 소득 백분위 p0~p1 가구의 보급률(%). 실제 소득층별 자료와 비교할 때 씀
  function band(c, y, own, p0, p1, B = sens(c)) {
    const t = tune({ ...c, anchor: [y, own] }, B), s = sigma(c.gini), cap = Math.min(.99, ceil(c.cdd) + t.lift); let v = 0;
    for (let k = 0; k < 400; k++) { const z = inv(clamp(p0 + (p1 - p0) * (k + .5) / 400, 1e-9, 1 - 1e-9)); v += logit(t.a + B * Math.log(c.gdp[y] * Math.exp(s * z - s * s / 2) / REF)); }
    return cap * v / 4;
  }
  // 층별 1인당 소득의 평균이 나라 평균의 몇 배인지
  const incomeOf = g => { const s = sigma(g); return [0, 1, 2, 3, 4].map(i => { let v = 0; for (let k = 0; k < 400; k++) v += Math.exp(s * inv((i + (k + .5) / 400) / 5) - s * s / 2); return v / 400; }); };
  return { run, mean, momentum, band, sens, incomeOf, tune, trend, ceil, share, solve, FIRST, LAST };
})();
if (typeof module !== 'undefined') module.exports = Sim;
