const get = (el,selector) => el.querySelector(selector)
const el = (tag,cls,text) => {
  const item = document.createElement(tag)
  if (cls) item.className = cls
  if (text != null) item.textContent = text
  return item
}
const action = (text,fn,cls='') => {
  const button = el('button',cls,text)
  button.type = 'button'
  button.addEventListener('click',fn)
  return button
}
function go(text,href,cls) {
  const a = el('a',cls,text)
  a.href = href
  return a
}
const labUrl = (view,app) => '?view='+view+(app ? '&app='+app.id : '')
const pad = number => String(number).padStart(2,'0')
const key = (view,app) => 'human-ai:lab:v1:'+view+':'+app.id
function load(name,session=false) {
  try {
    const data = JSON.parse((session ? sessionStorage : localStorage).getItem(name))
    if (data && typeof data === 'object' && !Array.isArray(data)) return data
  } catch {}
  return null
}
function plot(chart) {
  const figure = el('figure','lab-chart')
  figure.append(el('figcaption',null,chart.title+(chart.unit ? ' · '+chart.unit : '')))
  const vals = chart.points.map(point=>point.value)
  const min = Math.min(0,...vals)
  const distance = Math.max(0,...vals) - min || 1
  const zero = -min * 100 / distance
  for (const {label,value} of chart.points) {
    const row = el('div','lab-point')
    const track = el('div','lab-track')
    track.setAttribute('aria-hidden','true')
    track.style.setProperty('--zero',zero+'%')
    const bar = el('span',value<0 ? 'negative' : '')
    bar.style.left = Math.min(zero, (value-min)*100/distance)+'%'
    bar.style.width = Math.abs(value)*100/distance+'%'
    track.append(bar)
    // The independent failure model has positive probability even below floating point range.
    const text = chart.unit === '%' && value < .001 ? '<0.001' : value.toLocaleString('en-US',{maximumFractionDigits:3})
    row.append(el('span',null,label), track, el('b',null,text))
    figure.append(row)
  }
  return figure
}
const themes = ['Authority','Capacity','Evidence','Suppliers','Value']
const marks = [
  '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12 21 3"/>',
  '<path d="M3 19h18M6 15V9m6 6V4m6 11v-3"/>',
  '<path d="M12 3 4 6v6q1 6 8 9 7-3 8-9V6Z M9 12l2 2 4-4"/>',
  '<path d="M13 5H4v14h9m-3-7h11m-4-4 4 4-4 4"/>',
  '<path d="m3 17 6-6 4 4 8-9m-6 0h6v6"/>'
]
function directory(root,view,apps) {
  const diagnostic = view === 'radar'
  const name = diagnostic ? 'Radar' : 'Forge'
  document.title = name+' · Leading Human–AI Teams'
  const head = el('header','lab-hero')
  head.innerHTML = '<div><p class="kicker">Book 02 · '+(diagnostic?'Diagnostics':'Builders')+'</p><h1>'+name+'</h1><p>'+
    (diagnostic ? 'Test how your team would handle a change in demand, access or cost. Take the findings into Forge.' :
      'Build an agreement, test plan or investment memo your team can review. Start with your own details or work through an example.')+
    '</p></div><div class="lab-art" aria-hidden="true"></div>'
  get(head,'.lab-art').innerHTML = diagnostic ?
    '<svg viewBox="0 0 230 160"><g transform="translate(115 80)" stroke="currentColor" fill="none"><circle r="73"/><circle r="53"/><circle r="32"/><circle r="12"/><path d="M0 -80V80M-84 0H84M-56 -56 56 56M-56 56 56 -56" opacity=".56"/><path d="M0 0L39 -62A73 73 0 0 1 71 17Z" fill="#68cbbc" opacity=".45"/><g fill="#f2ba6b" stroke="none"><circle cx="43" cy="-21" r="5"/><circle cx="-37" cy="15" r="4"/><circle cx="17" cy="32" r="4"/></g></g></svg>':
    '<svg viewBox="0 0 230 160"><g transform="translate(115 84)" stroke="currentColor" fill="none"><path d="m-80 25 80-40 80 40-80 40z" fill="#18675f"/><path d="m-80 0 80-40 80 40-80 40z" fill="#24867c"/><path d="m-80-25 80-40 80 40-80 40z" fill="#91d5c2"/><path d="m-48-26 44-22m-29 30 44-22m-29 30 27-13" stroke="#194845" stroke-width="3"/><path d="m15-12 32-16 9 5-31 16z" fill="#f8bf72"/></g></svg>'
  const grid = el('div','lab-grid')
  apps.forEach((app,index)=>{
    const item = go('',labUrl(view,app),'lab-card')
    const meta = el('div','lab-meta')
    const icon = el('span','lab-icon')
    icon.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">'+marks[index]+'</svg>'
    meta.append(icon,el('span',null,themes[index]),el('small',null,app.minutes+' min'))
    const more = el('footer')
    more.append(el('span',null,'Chapter '+app.chapter),el('b',null,load(key(view,app))?'Resume draft →':diagnostic?'Run test →':'Start building →'))
    item.append(meta,el('h2',null,app.name),el('p',null,app.description),more)
    grid.append(item)
  })
  root.append(head,grid)
}
function fieldControl(field) {
  const item = el('div','lab-field')
  const name = 'lab-'+field.id
  const label = el('label',null,field.label+(field.unit ? ' ('+field.unit+')' : '')+(field.optional ? ' · optional' : ''))
  label.htmlFor = name
  const control = el(['textarea','select'].includes(field.type) ? field.type : 'input')
  if (control.tagName === 'INPUT') control.type = field.type
  if (field.type === 'number') {
    control.min = field.min ?? 0
    if (field.max !== undefined) control.max = field.max
    control.step = field.step ?? 'any'
    control.inputMode = field.step===1 ? 'numeric' : 'decimal'
  } else if (field.type === 'select') {
    control.add(new Option('Choose an option',''))
    for (const [value,text] of Object.entries(field.options)) control.add(new Option(text,value))
  } else if (field.type === 'text' || field.type === 'textarea') control.maxLength = field.type==='text' ? 160 : 850
  control.name = field.id
  control.id = name
  control.required = !(field.optional || field.type === 'checkbox')
  if (field.type === 'checkbox') {
    item.classList.add('lab-check')
    label.prepend(control)
    item.append(label)
  } else if (field.type==='number' && field.min < 0) {
    const entry = el('div','lab-signed')
    const invert = action('+/−',()=>{
      if (Number.isFinite(control.valueAsNumber)) {
        control.valueAsNumber = -control.valueAsNumber
        control.dispatchEvent(new Event('input',{bubbles:true}))
      }
      control.focus()
    })
    invert.setAttribute('aria-label','Switch between a positive and negative amount')
    invert.setAttribute('aria-controls',name)
    entry.append(control,invert)
    item.append(label,entry)
  } else item.append(label,control)
  if (field.hint) {
    const hint = el('small',null,field.hint)
    hint.id = name+'-hint'
    item.append(hint)
    control.setAttribute('aria-describedby',hint.id)
  }
  return {item,control}
}
// Store only model-selected numbers and a tone index. Keep free text, dates,
// documents and case details out of Amr’s result comparisons.
function labMemory(view,app) {
  const name = 'human-ai:amr:lab:v1:'+view+':'+app.id
  const tones = ['hold','watch','good']
  const labels = ['hold','review needed','ready for review']
  let {last, previous} = load(name) || {}
  return {
    clear() {
      last=previous=null
      localStorage.removeItem(name)
    },
    record(outcome, sample) {
      if (sample || !outcome.comparison) return ''
      const keys = Object.keys(outcome.comparison)
      const values = [tones.indexOf(outcome.tone),...Object.values(outcome.comparison)]
      const valid = row => Array.isArray(row) && row.length===values.length &&
        row.every(Number.isFinite) && labels[row[0]]
      if (!valid(values)) return ''
      if (!valid(last) || values.some((v,i)=>v!==last[i])) {
        previous=valid(last) ? last : null
        last=values
        try { localStorage.setItem(name,JSON.stringify({last,previous})) } catch { /* In-memory comparison only. */ }
      }
      if (!valid(previous)) return ''
      const changes = []
      if (last[0]!==previous[0]) changes.push('The recommendation changed from '+labels[previous[0]]+' to '+labels[last[0]]+'.')
      keys.forEach((label,i)=>{
        const show = n=>n.toLocaleString('en-US',{maximumFractionDigits:2})
        const before=show(previous[i+1]), after=show(last[i+1])
        if (before!==after) changes.push(label+' changed from '+before+' to '+after+'.')
      })
      return changes.length ? 'Since your previous result in this browser, '+changes.slice(0,2).join(' ').replace(/^./, c=>c.toLowerCase()) : ''
    }
  }
}

function fieldPrompt(f,g) {
  const label = f.label+(/[.?!]$/.test(f.label)?' ':'. ')
  if (f.type==='number') {
    const fmt = n=>n.toLocaleString('en-US')
    const limits = (f.step===1?'Enter a whole number':'Enter a number with up to two decimals')+
      ' from '+fmt(f.min)+' to '+fmt(f.max)+(f.unit?' '+f.unit:'')+'.'
    return label+limits+' '+(f.hint || g.hint)
  }
  if (f.type==='checkbox') return label+'Check this only if you can verify it. '+(f.hint || g.hint)
  return label+(f.hint || g.hint)
}

// Work on a copy only. A hypothetical is never a draft, pin or history entry.
function labScenario(view,app,values,result) {
  if (!result?.comparison) return ''
  const vary = (key,amount) => {
    const f = app.groups.flatMap(g=>g.fields).find(f=>f.id===key)
    const next = values[key]+amount > f.max ? values[key]-amount : values[key]+amount
    return [key,Math.round(next*100)/100]
  }
  function adjustment() {
    switch (view+'/'+app.id) {
      case 'radar/reach': return vary('minutes',Math.max(1,Math.floor(values.minutes/2)))
      case 'radar/queue': return values.lost ? ['lost',0] :
        values.minutes ? ['lost',Math.ceil(values.minutes/4)] : vary('arrivals',1)
      case 'radar/release': return vary('stress',Math.max(.01,Math.round(values.stress*50)/100))
      case 'radar/exit':
      case 'forge/exit': return vary('transition',7)
      case 'radar/value':
      case 'forge/memo': return vary('extra',1)
      case 'forge/agreement': return ['stop',values.stop==='tested'?'failed':'tested']
      case 'forge/rota': return vary('arrivals',1)
      case 'forge/evidence': return values.critical ? ['critical',values.critical-1] :
        values.returns===values.runs ? ['returns',values.returns-1] : ['critical',1]
    }
  }
  const [key,value] = adjustment() || []
  if (!key) return ''
  const field = app.groups.flatMap(g=>g.fields).find(f=>f.id===key)
  const trial = app.evaluate({...values,[key]:value})
  if (!trial.comparison) return ''
  const fmt = n=>n.toLocaleString('en-US',{maximumFractionDigits:2})
  const display = n=>{
    if (field.options) return '“'+field.options[n]+'”'
    if (field.unit==='%') return fmt(n)+'%'
    const unit = n===1 ? field.unit.replace(/s(?=\/|$)/,'') : field.unit
    return fmt(n)+' '+unit
  }
  const changed = Object.keys(result.comparison).filter(k=>fmt(trial.comparison[k])!==fmt(result.comparison[k]))
  const effect = changed.length ? changed.slice(0,2).map(k=>k+' would move from '+fmt(result.comparison[k])+' to '+fmt(trial.comparison[k])+'.').join(' ') :
    'The key measures would stay the same. '+trial.next
  const verdict = result.title===trial.title ? 'The result would stay “'+trial.title+'”.' : 'The result would become “'+trial.title+'”.'
  return 'What if “'+field.label+'” changed from '+display(values[key])+' to '+display(value)+'? '+verdict+' '+effect
}

function studio(root,view,app,index) {
  const isRadar = view === 'radar'
  const pairedView = isRadar ? 'forge' : 'radar'
  // Each model loads independently. A slow partner cannot block this worksheet.
  const partner = (isRadar ? import('./forge.js') : import('./radar.js'))
    .then(models=>models[pairedView][index]).catch(()=>null)
  const collection = isRadar ? 'Radar' : 'Forge'
  const title = app.name
  document.title = title+' · '+collection+' · Leading Human–AI Teams'
  const draftKey = key(view,app)
  const transferKey = 'human-ai:carry:'+app.id
  const fields = app.groups.flatMap(g=>g.fields)
  const controls = new Map()
  const saved = load(draftKey)
  const memory = labMemory(view,app)
  const take = !isRadar && new URLSearchParams(location.search).get('import') === '1'
  const handoff = take && load(transferKey,true)
  if (take) {
    try { sessionStorage.removeItem(transferKey) } catch {}
    history.replaceState(history.state,'',labUrl(view,app))
  }
  let step=0, dirty=!!handoff, sample=false, result, resultState, baseline, change='', focus='', scenario=''
  const model = {chapter:app.chapter,name:title,description:app.description,advice:null}
  const head = el('header','lab-title')
  const top = el('div','lab-top')
  top.append(go('← All '+collection,labUrl(view)),go('Read chapter '+app.chapter+' ↗','?chapter='+app.chapter))
  head.append(top,el('p','kicker',collection+' / '+themes[index]),el('h1',null,title),el('p',null,app.description))
  const form = el('form','lab-sheet')
  form.autocomplete = 'off'
  form.noValidate = true
  const status = el('p','lab-status')
  status.setAttribute('role','status')
  const actions = el('div','lab-actions')
  const stage = el('div','lab-stage')
  const track = el('nav','lab-steps')
  track.setAttribute('aria-label','Worksheet steps')
  const bottom = el('div','lab-bottom')
  const error = el('p','lab-error')
  error.setAttribute('role','alert')
  error.id = 'lab-error'
  let invalid
  function clearError() {
    if (!invalid) return
    invalid.removeAttribute('aria-invalid')
    const hint = invalid.getAttribute('aria-describedby')?.split(' ').filter(id=>id!==error.id).join(' ')
    if (hint) invalid.setAttribute('aria-describedby',hint)
    else invalid.removeAttribute('aria-describedby')
    error.textContent=''
    invalid=null
  }
  const output = el('section','lab-output')
  output.tabIndex = -1
  output.hidden = true
  const summary = el('aside','lab-summary')
  const listing = el('div','lab-work')
  const fieldsets = app.groups.map((g,i)=>{
    const panel = el('fieldset')
    const legend = el('legend',null,g.title)
    legend.tabIndex = -1
    panel.append(legend,el('p','lab-helper',g.hint))
    for (const f of g.fields) {
      const {item,control} = fieldControl(f)
      controls.set(f.id,control)
      control.onfocus = () => {
        focus = fieldPrompt(f,g)
        notify('field')
      }
      panel.append(item)
    }
    track.append(action(''+(i+1),()=>move(i),'lab-step'))
    track.lastChild.setAttribute('aria-label','Step '+(i+1)+' of '+app.groups.length+' · '+g.title)
    return panel
  })
  const stepLabel = el('small')
  stage.append(track,stepLabel)
  const back = action('← Back',()=>move(step-1),'secondary')
  const submit = el('button','primary')
  submit.type = 'submit'
  bottom.append(back,submit)
  form.append(stage,...fieldsets,error,bottom)
  listing.append(form,summary)
  const privacy = el('small','lab-helper lab-local','Amr compares the last two different results in this browser. Examples are skipped. Clear removes saved results and drafts for this app.')
  root.append(head,actions,status,listing,output,privacy)
  const buttons = [...track.children]
  const value = f => {
    const input = controls.get(f.id)
    if (f.type==='checkbox') return input.checked
    if (f.type==='number') return input.value === '' ? undefined : input.valueAsNumber
    return input.value.trim()
  }
  const data = () => Object.fromEntries(fields.map(f=>[f.id,value(f)]))
  const complete = f => {
    const c = controls.get(f.id)
    if (!c.validity.valid) return false
    if (f.type==='checkbox') return true
    if (f.optional && !c.value.trim()) return true
    return f.type==='number' ? Number.isFinite(c.valueAsNumber) : !!c.value.trim()
  }
  const ok = group => group.fields.every(complete)
  const isSample = () => fields.every(f=>f.type==='checkbox' ? value(f)===!!app.sample[f.id] : String(value(f)??'')===String(app.sample[f.id]??''))
  function notify(kind) {
    const part = app.groups[step]
    const missing = part.fields.find(f=>!complete(f))
    const direction = missing ? 'Complete “'+missing.label+'” to continue.'
      : step+1<app.groups.length ? 'Continue to '+app.groups[step+1].title.toLowerCase()+'.'
      : app.groups.every(ok) ? (isRadar?'Choose Show diagnosis to see your result.':'Choose Build document to see your draft.')
      : 'Return to the first open step and complete the missing fields.'
    const metrics = result?.metrics.slice(0,3).map(m=>m.label+' '+m.value).join(' · ')
    const help = result ? [result.title,result.explanation,metrics].filter(Boolean).join('\n') :
      (focus || part.title+'. '+part.hint)
    const detail = {chapter:app.chapter,kind,hasResult:!!result,scenario,focus:focus || part.hint,explanation:(sample?'Example · ':'')+help,
      next:result?.next || direction,change:result ? change : '',
      pose:result ? ({good:'approve',hold:'caution',watch:'think'})[result.tone] : invalid?'caution':kind==='field'?'think':'write'}
    model.advice = detail
    window.dispatchEvent(new CustomEvent('human-ai:tool',{detail}))
  }
  function overview() {
    summary.replaceChildren(el('p','kicker',sample?'Example scenario':'Your scenario'))
    summary.append(el('h2',null,isRadar?'Test conditions':'Your document'))
    app.groups.forEach((group,i)=>{
      const jump = action('',()=>move(i))
      jump.append(el('span',null,group.title),el('b',null,ok(group)?'Ready':i===step?'Current':'Open'))
      summary.append(jump)
      buttons[i].classList.toggle('filled',ok(group))
    })
    const use = action(isRadar?'Show diagnosis →':'Build document →',run,'secondary lab-now')
    use.disabled = !app.groups.every(ok)
    summary.append(use)
  }
  function move(i,scroll=true) {
    step=i
    result = resultState = null
    scenario = ''
    change = ''
    output.replaceChildren()
    focus = ''
    output.hidden=true
    listing.hidden=false
    clearError()
    fieldsets.forEach((fs,j)=>{
      fs.hidden = i!==j
      if (j===i) buttons[j].setAttribute('aria-current','step')
      else buttons[j].removeAttribute('aria-current')
    })
    stepLabel.textContent = 'Step '+(i+1)+' of '+fieldsets.length
    back.hidden = !i
    submit.textContent = i<fieldsets.length-1 ? 'Continue →' : isRadar?'Show diagnosis →':'Build document →'
    overview()
    notify(scroll?'edit':'ready')
    if (scroll) {
      form.scrollIntoView({block:'start'})
      fieldsets[i].querySelector('legend').focus({preventScroll:true})
    }
  }
  function fill(values) {
    for (const f of fields) {
      const c=controls.get(f.id)
      if (f.type==='checkbox') c.checked=values[f.id]===true
      else c.value=values[f.id] ?? ''
      c.removeAttribute('aria-invalid')
    }
    sample = isSample()
  }
  function validate(i) {
    const f = app.groups[i].fields.find(f=>!complete(f))
    if (!f) return true
    if (i!==step) move(i)
    clearError()
    const c=controls.get(f.id)
    invalid=c
    const field = c.closest('.lab-field')
    const input = field.querySelector('.lab-signed') || c
    input.after(error)
    c.setAttribute('aria-invalid','true')
    c.setAttribute('aria-describedby',[error.id,c.getAttribute('aria-describedby')].filter(Boolean).join(' '))
    error.textContent = c.validationMessage || 'Enter a value to continue.'
    if (document.activeElement===c) {
      focus=fieldPrompt(f,app.groups[i])
      notify('field')
    } else c.focus({preventScroll:true})
    // Leave space above the keyboard for the label, input and its error together.
    field.scrollIntoView({block:'start',behavior:'instant'})
    return false
  }
  function save() {
    try {
      localStorage.setItem(draftKey,JSON.stringify(data()))
      dirty=false
      restore.remove()
      status.textContent='Draft saved in this browser. Anyone with access to this profile can reopen it.'
      notify('save')
    } catch { status.textContent='Saving is blocked. Download the completed record to keep a copy.' }
  }
  function confirmReplace() {
    return !dirty || window.confirm('Replace your unsaved entries?')
  }
  function clear() {
    if (!window.confirm('Clear your inputs, saved draft, pinned result and comparison history for this app?')) return
    let cleared=true
    try { memory.clear(); localStorage.removeItem(draftKey) } catch { cleared=false }
    fill({})
    restore.remove()
    baseline=null
    dirty=false
    status.textContent=cleared?'Worksheet cleared.':'Entries cleared here. The browser blocked removal of saved data.'
    move(0)
    notify('clear')
  }
  const example = action('Try example',()=>{
    if (!confirmReplace()) return
    fill(app.sample)
    dirty=true
    status.textContent='Illustrative example. Edit any field to test your own scenario.'
    move(0,false)
    run()
  })
  actions.append(example, action('Save draft',save), action('Clear',clear))
  const restore = action('Restore saved draft',()=>{
    if (!confirmReplace()) return
    const latest = load(draftKey)
    if (!latest) {
      status.textContent='No saved draft is available in this browser.'
      return
    }
    fill(latest)
    dirty=false
    baseline=null
    move(0,false)
    restore.remove()
    status.textContent='Saved draft restored.'
  })
  if (saved && handoff) actions.append(restore)
  function report() {
    const rows = result.sections.flatMap(s=>['',s.title,...s.lines.map(line=>'• '+line)])
    const inputs = app.groups.flatMap(g=>['',g.title,...g.fields.map(f=>{
      const v=resultState[f.id]
      return f.label+' — '+(f.type==='checkbox'?(v?'Yes':'No'):f.options?.[v]??v??'')+(f.unit?' '+f.unit:'')
    })])
    return [title, sample?'Illustrative example':'Working draft',result.title,result.explanation,'',...result.metrics.map(m=>m.label+' — '+m.value),
      baseline ? change : '',...rows,'','Next step',result.next,'','Inputs',...inputs].join('\n')
  }
  function download() {
    const url=URL.createObjectURL(new Blob([report()],{type:'text/plain;charset=utf-8'}))
    const a=go('Download',url)
    a.download='human-ai-'+view+'-'+app.id+'.txt'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(url),10000)
  }
  function compare() {
    if (!baseline) return ''
    const changed = result.metrics.map((metric,i)=>{
      const old=baseline.metrics[i]
      return old && old.label===metric.label && old.value!==metric.value ?
        metric.label+' moved from '+old.value+' to '+metric.value+'.' : ''
    }).filter(Boolean)
    if (result.title!==baseline.title) changed.unshift('Previously “'+baseline.title+'”. Now “'+result.title+'”.')
    return changed.join(' ') || 'The headline and key measures match your pinned result.'
  }
  function run() {
    for (let i=0;i<fieldsets.length;i++) if (!validate(i)) return
    resultState=data()
    result=app.evaluate(resultState)
    scenario=labScenario(view,app,resultState,result)
    const recent=memory.record(result,sample)
    change=baseline ? compare() : recent
    listing.hidden=true
    output.hidden=false
    const body=el('div','lab-paper')
    const top=el('div','lab-outcome')
    top.dataset.tone=result.tone
    top.append(el('p','kicker',(sample?'Example · ':'')+(isRadar?'Radar diagnosis':'Forge draft')),
      el('h2',null,result.title),el('p',null,result.explanation))
    const metrics=el('dl','lab-metrics')
    for (const m of result.metrics) {
      const metric = el('div')
      metric.append(el('dt',null,m.label), el('dd',null,m.value))
      if (m.detail) metric.lastElementChild.append(el('small',null,m.detail))
      metrics.append(metric)
    }
    const ask=action('Ask Amr about this result',()=>notify('ask'),'lab-guide')
    ask.dataset.labAsk=''
    ask.setAttribute('aria-controls','mentor-chat')
    ask.setAttribute('aria-haspopup','dialog')
    const edits=el('div','lab-actions')
    edits.append(action('Edit inputs',()=>move(0)),action(baseline?'Replace baseline':'Pin for comparison',()=>{
      baseline = result
      change = ''
      delta.textContent='Baseline pinned for this visit. Change an input and run again to compare.'
      delta.classList.remove('lab-local')
      delta.hidden=false
      edits.lastChild.textContent='Replace baseline'
      notify('save')
    }))
    const delta=el('p',baseline?'lab-delta':'lab-delta lab-local',change)
    delta.hidden=!change
    body.append(top,metrics,edits,delta,ask)
    if (result.chart?.points.length) body.append(plot(result.chart))
    for (const section of result.sections) {
      const block=el('section','lab-lines')
      const list=el('ul')
      for (const line of section.lines) list.append(el('li',null,line))
      block.append(el('h3',null,section.title),list)
      body.append(block)
    }
    const side=el('aside','lab-next')
    side.append(el('h2',null,'Next step'),el('p',null,result.next))
    const feedback=el('p','lab-feedback')
    feedback.setAttribute('role','status')
    function transfer(pair) {
      try {
        const carried = pair.fromRadar(resultState)
        sessionStorage.setItem('human-ai:carry:'+pair.id,JSON.stringify({values:carried,source:title,sample}))
        location.assign(labUrl('forge',pair)+'&import=1')
      } catch { feedback.textContent='Your browser blocked the transfer. Download the record first.' }
    }
    const slot = el('div','lab-partner')
    side.append(slot)
    partner.then(pair=>{
      if (!slot.isConnected) return
      if (!pair) {
        slot.append(go('Browse '+(isRadar?'Forge':'Radar')+' →',labUrl(pairedView),'secondary'))
      } else if (isRadar) {
        slot.append(action('Use in Forge →',()=>transfer(pair),'primary'),el('small',null,'Carry matching fields to '+pair.name+' in this tab.'))
      } else {
        slot.append(go('Open '+pair.name+' →',labUrl(pairedView,pair),'secondary'))
      }
    })
    const buttons=el('div','lab-actions')
    const manual=el('textarea')
    manual.readOnly=true; manual.hidden=true
    manual.setAttribute('aria-label','Record to copy')
    buttons.append(action('Copy',async()=>{
      const snapshot=report()
      try {
        await navigator.clipboard.writeText(snapshot)
        if (!manual.isConnected) return
        feedback.textContent='Record copied.'
        notify('copy')
      } catch {
        if (!manual.isConnected) return
        manual.hidden=false
        manual.value=snapshot
        manual.focus()
        manual.select()
        feedback.textContent='Select and copy the record.'
      }
    }),action('Download',download),action('Print',()=>window.print()))
    side.append(buttons,feedback,manual,action('Edit inputs',()=>move(0),'secondary'))
    output.replaceChildren(body,side)
    notify('result')
    output.focus({preventScroll:true})
    output.scrollIntoView({block:'start'})
  }
  form.oninput=e=>{
    if (e.target===invalid) {
      if (complete(fields.find(f=>f.id===invalid.name))) clearError()
      else error.textContent=invalid.validationMessage || 'Enter a value to continue.'
    }
    const edited = app.groups[step].fields.find(f=>f.id===e.target.name)
    if (edited) focus=fieldPrompt(edited,app.groups[step])
    dirty=true
    sample=isSample()
    status.textContent=sample?'Example scenario':'Unsaved changes'
    overview()
    notify('edit')
  }
  form.onsubmit=e=>{
    e.preventDefault()
    if (!validate(step)) return
    if (step<fieldsets.length-1) move(step+1)
    else run()
  }
  fill(handoff?.values || saved || {})
  status.textContent = handoff ? 'Matched fields from Radar. '+(handoff.sample?'These are example values. ':'')+'Check that these details still apply, then complete the remaining fields. Your saved draft stays unchanged until you save.' :
    saved ? 'Draft restored from this browser.' : 'Entries stay on this device. Save a draft to return later.'
  move(0,false)
  return model
}
export function mountLabs(root,view,slug,apps) {
  const index = apps.findIndex(app=>app.id===slug)
  root.dataset.collection=view
  if (index===-1) { directory(root,view,apps); return null }
  return studio(root,view,apps[index],index)
}
