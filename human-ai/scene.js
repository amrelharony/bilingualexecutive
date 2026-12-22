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

// A working 3D model of a result, in the same ink. js/series-model.js builds it from
// the parts that human-ai/models.js derives from the reader's own entries.
const open = new Set()
export async function setModel(host, build) {
  host.classList.add('model')
  for (const item of open) if (!item.host.isConnected) { item.stage.destroy(); open.delete(item) }
  const [{stage,pressReady},models] = await Promise.all([import('../js/series-model.js?v=2'),import('./models.js')])
  if (!await pressReady()) return host.classList.add('is-missing')
  if (!host.isConnected) return
  const item = {host,stage:stage(host)}
  open.add(item)
  const show = () => {
    const model = build(models)
    host.classList.toggle('is-empty',!model)
    if (model) item.stage.show(model)
  }
  show()
  return show
}
