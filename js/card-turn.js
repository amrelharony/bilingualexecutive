// Flashcards turn over like real cards. A press changes the words at once, as before.
// A copy of the old side turns away while the new side comes round, so the reader's
// place, focus and screen reader output never wait for the movement.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const cards = '.ac-card, .study-card';
let busy = null;

function copy(card) {
  const ghost = card.cloneNode(true);
  ghost.classList.add('card-ghost'); ghost.inert = true; ghost.removeAttribute('data-action'); ghost.setAttribute('aria-hidden', 'true');
  for (const node of [ghost, ...ghost.querySelectorAll('*')]) for (const {name} of [...node.attributes]) if (/^(x-|@|:|id$|aria-live)/.test(name)) node.removeAttribute(name);
  Object.assign(ghost.style, {position:'absolute', left:card.offsetLeft + 'px', top:card.offsetTop + 'px', width:card.offsetWidth + 'px', height:card.offsetHeight + 'px', minHeight:'0', margin:'0'});
  return ghost;
}

function turn(card, ghost, way) {
  const far = 'perspective(1500px) ', time = {duration:way ? 430 : 620, easing:way ? 'cubic-bezier(.3,.7,.3,1)' : 'cubic-bezier(.45,.05,.25,1)', fill:'backwards'};
  // The old side leaves over the top of the pack, or turns about the card's own middle.
  const away = way ? [{transform:far + 'none', opacity:1}, {transform:far + `translate3d(${way * -58}%,-3%,140px) rotateZ(${way * -7}deg) rotateY(${way * 24}deg)`, opacity:0}]
    : [{transform:far + 'rotateY(0)'}, {transform:far + 'translateZ(90px) rotateY(90deg)', offset:.5}, {transform:far + 'rotateY(180deg)'}];
  const come = way ? [{transform:far + 'translate3d(0,9px,-60px)'}, {transform:far + 'none'}]
    : [{transform:far + 'rotateY(-180deg)'}, {transform:far + 'translateZ(90px) rotateY(-90deg)', offset:.5}, {transform:far + 'rotateY(0)'}];
  const moves = [ghost.animate(away, time), card.animate(come, time)];
  busy = () => { busy = null; for (const move of moves) move.cancel(); ghost.remove(); };
  moves[0].finished.then(busy, () => {});
}

// The copy is made before the page's own handler changes the words.
document.addEventListener('click', event => {
  const button = event.target.closest?.('button'), frame = button?.closest('.ac-practice, .study-frame'), card = frame?.querySelector(cards);
  if (!card || calm.matches || !card.animate || !card.offsetWidth) return;
  const flip = button === card, way = flip ? 0 : button.dataset.action === 'back' ? -1 : button.dataset.action === 'next' || button.closest('footer') ? 1 : null;
  if (way === null) return;
  busy?.();
  const before = card.textContent, ghost = copy(card);
  requestAnimationFrame(() => {
    if (!card.isConnected || !card.offsetWidth || card.textContent === before) return;
    card.after(ghost); turn(card, ghost, way);
  });
}, true);
