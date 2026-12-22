// Live artwork behind a heading. js/series-art.js draws it, and finds the canvas
// by itself when it arrives after this.
export function setScene(header, name) {
  const canvas = document.createElement('canvas')
  canvas.dataset.seriesArt = 'aside'
  canvas.dataset.relief = name
  canvas.setAttribute('aria-hidden','true')
  const spot = document.createElement('span')
  spot.className = 'relief-at'
  const words = document.createElement('div')
  words.dataset.quiet = ''
  words.append(...header.childNodes)
  header.classList.add('scene-head','art-field')
  header.append(canvas,words,spot)
  window.SeriesArt?.mount(canvas)
}
