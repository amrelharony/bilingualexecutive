// The Academy's activity as a town of days. Each day is a plot, seven to a street, and what
// was done that day is built on it. The grid of days below holds the same record.
import {stage, pressReady} from './series-model.js?v=2';
const towns = new WeakMap(), gap = .3, put = (key, kind, x, y, z, w, h, d, more) => ({key, kind, at:[x, y, z], size:[w, h, d], ...more});
const date = key => new Date(key + 'T12:00:00'), said = (key, how) => date(key).toLocaleDateString('en', how);

function build(host, state) {
  const count = host.clientWidth < 560 ? 13 : 26, weeks = state.days.weeks.slice(-count), parts = [], labels = [], front = 3.5 * gap + .16;
  const most = Math.max(4, ...weeks.flat().map(day => day.count)); let month = '', left = -9;
  const high = done => done ? .1 + (done / most) ** .8 * 1.15 : 0, top = done => high(done) > .7 ? .31 + high(done) * 1.3 : .16 + high(done);
  weeks.forEach((week, i) => {
    const x = (i - (count - 1) / 2) * gap, name = week[0].date && said(week[0].date, {month:'short'});
    // A month is named where its first full week starts.
    if (name && name !== month) { if (x - left > gap * 2.4 && i < count - 1) { labels.push({at:[x, 0, front], foot:true, text:name}); left = x; } month = name; }
    week.forEach((day, j) => {
      if (!day.date) return;
      const z = (j - 3) * gap, key = 'd' + day.date, here = day.date === state.days.chosen, today = day.date === state.days.today;
      parts.push(put(key, 'box', x, 0, z, gap * .86, .05, gap * .86, {tone:day.count || here ? 1 : .5, gold:here || today ? 1 : 0, mark:day.count ? 1 : 0}));
      if (here && (day.count || !today)) labels.push({at:[x, top(day.count), z], text:`${said(day.date, {month:'short', day:'numeric'})}: ${state.days.say(day.count)}`, gold:true});
      if (!day.count) return;
      const h = high(day.count);
      parts.push(put(key + '~a', 'box', x, .05, z, gap * .66, h, gap * .66, {mark:4, gold:here ? 1 : 0}));
      if (h > .7) parts.push(put(key + '~b', 'box', x, .05 + h, z, gap * .44, h * .3, gap * .44, {mark:4}), put(key + '~c', 'cone', x, .05 + h * 1.3, z, gap * .3, .26, gap * .3, {gold:1}));
      else parts.push(put(key + '~b', 'roof', x, .05 + h, z, gap * .74, .1, gap * .74, {mark:1}));
    });
  });
  const wide = count * gap;
  parts.push(put('ground', 'box', 0, -.06, 0, wide + .3, .06, 7 * gap + .3, {mark:5, tone:.72}));
  return {parts, labels, tip:.5, caption:`A town with a plot for each day of the last ${count} weeks. Days with Academy activity have a building.`};
}

export async function draw(host, days) {
  if (!await pressReady()) { host.hidden = true; return; }
  host.hidden = false;
  let state = towns.get(host);
  if (!state) {
    towns.set(host, state = {days});
    const day = key => /^d([\d-]+)/.exec(key)?.[1];
    state.stage = stage(host, {yaw:-.3, room:[.48, .94, .1], pick(key, how) { if (how === undefined) return !!day(key); if (how !== 'over' && key) state.days.choose(day(key)); }});
    let small = host.clientWidth < 560;
    new ResizeObserver(() => { if (host.clientWidth && small !== host.clientWidth < 560) { small = !small; state.stage.show(build(host, state)); } }).observe(host);
  }
  state.days = days; state.stage.show(build(host, state));
}
