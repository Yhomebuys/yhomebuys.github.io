// 글 안의 작은 시뮬레이터. 계산은 sim.js, 자료는 data.js
{
  const $ = i => document.getElementById(i);
  if ($('c')) {
    const pct = v => Math.round(v) + '%', paint = (id, v) => document.querySelectorAll('#' + id + ' .w').forEach((w, i) => w.setAttribute('class', 'w ' + (i < Math.round(v) ? 'on' : 'no')));
    const sum = m => m.filter(v => v.y > 2025).reduce((s, v) => s + v.first, 0);
    const base = () => +(Sim.trend(DATA[$('c').value]) * 100).toFixed(1);
    const draw = () => {
      const c = DATA[$('c').value], g = +$('g').value, h = +$('h').value, m = Sim.mean(c, { growth: g / 100, heat: h / 100 }), b = Sim.mean(c, { growth: base() / 100 });
      const now = m.find(v => v.y === 2025).own, end = m.at(-1).own, d = Math.round(end) - Math.round(b.at(-1).own);
      $('go').value = g.toFixed(1) + '%'; $('ho').value = (h > 0 ? '+' : '') + h + '%';
      paint('p1', now); paint('p2', end); $('n1').textContent = pct(now); $('n2').textContent = pct(end);
      $('say').textContent = `${c.name}: 2026~2035년에 100가구 중 약 ${Math.round(sum(m))}가구가 첫 에어컨을 살 것으로 나타남. ` + (d ? `처음 조건보다 2035년 보급률이 ${Math.abs(d)}%p ${d > 0 ? '높음' : '낮음'}.` : '2035년 보급률은 처음 조건과 거의 같음.');
    };
    const reset = () => { $('g').value = base(); $('h').value = 0; draw(); };
    $('c').onchange = reset; $('g').oninput = $('h').oninput = draw; $('reset').onclick = reset; reset();
  }
}
// 국가별 장표: 이름 단추, 이전과 다음, 옆으로 밀기
{
  const d = document.getElementById('deck');
  if (d) {
    const box = d.querySelector('.slides'), tabs = [...d.querySelectorAll('[data-i]')], mv = [...d.querySelectorAll('[data-d]')];
    let at = 0;
    const mark = i => { at = i; tabs.forEach((t, j) => j === i ? t.setAttribute('aria-current', 'true') : t.removeAttribute('aria-current')); document.getElementById('deckno').textContent = `${i + 1} / ${tabs.length}`; mv[0].disabled = i === 0; mv[1].disabled = i === tabs.length - 1; };
    const go = i => box.scrollTo({ left: i * box.clientWidth, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
    tabs.forEach((t, i) => t.onclick = () => go(i)); mv.forEach(b => b.onclick = () => go(Math.max(0, Math.min(tabs.length - 1, at + +b.dataset.d))));
    box.addEventListener('scroll', () => { if (box.clientWidth) { const i = Math.round(box.scrollLeft / box.clientWidth); if (i !== at) mark(i); } }, { passive: true });
    addEventListener('resize', () => box.scrollTo({ left: at * box.clientWidth }));
    mark(0);
  }
}
