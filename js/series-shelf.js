// Keep the cover and title pointing to the full table of contents. Offer
// the last chapter directly from the shelf on devices with a saved place.
(() => {
  const action = document.getElementById('book-two-open');
  if (!action) return;
  const defaultLabel = action.firstChild.nodeValue;
  function update() {
    let place;
    try { place = JSON.parse(localStorage.getItem('human-ai:reading-position')); } catch {}
    const n = place?.n;
    const valid = !place?.extra && Number.isInteger(n) && n >= 1 && n <= 13;
    action.href = valid ? 'human-ai/?chapter=' + n + '&resume=1' : 'human-ai/';
    action.firstChild.nodeValue = valid ? 'Continue Ch. ' + n + ' ' : defaultLabel;
  }
  window.addEventListener('pageshow',update);
  window.addEventListener('storage',update);
  update();
})();
