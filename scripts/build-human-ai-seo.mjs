// Pre-render the same public reader for everyone. Use --preview=... for local
// inspection. Only the Vercel build may overwrite the source landing document.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../human-ai', import.meta.url))
const read = file => readFileSync(join(root, file), 'utf8')
const shell = read('index.html')
const metadata = JSON.parse(shell.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1])
const { url:library, name:book, author:person, image:cover, isPartOf:collection } = metadata
const { url:site, name:series } = collection
const { name:author } = person
const profile = shell.match(/<link rel="author" href="([^"]+)"/)[1]
const image = shell.match(/<meta property="og:image" content="([^"]+)"/)[1]
const pad = n => String(n).padStart(2, '0')
const escape = text => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const chapterURL = n => library + '?chapter=' + n

// The chapter names and summaries come from the same catalog the app searches.
const chapters = JSON.parse(read('book.js').match(/^const chapters = (\[[\s\S]*?^\])/m)[1])
assert.equal(chapters.length, 13)
const css = read('book.css')
// Reuse the offline reader's exercise and keep the chapter manuscript unchanged.
const reviewCase = shell.match(/<details class="review-case" id="review-case" hidden>[\s\S]*?<\/details>/)?.[0]
assert.ok(reviewCase, 'Missing Chapter 8 review exercise')

// A second route through the book for readers arriving at an individual chapter.
// Keep these editorial links outside the manuscript, downloads and progress tracker.
const topics = [
  ['AI agents in banking', 'What can an agent decide after it finishes an investigation?', 4],
  ['Banking workflow delays', 'How much skilled review time does the team have?', 8],
  ['Choosing work for AI', 'What should the brief tell an agent about the evidence it must return?', 5],
  ['Decision rights', 'How can a team stop an agent from exceeding its authority?', 6],
  ['Delegating work to AI agents', 'What evidence would let a reviewer accept the result?', 9],
  ['Agent permissions', 'If a boundary fails, what needs to stop and who can restart it?', 11],
  ['Banking handoffs', 'How can a faster investigation still leave a customer waiting?', 2],
  ['Human oversight of AI', 'How does the cost of human review change the value of a pilot?', 12],
  ['Reviewing AI evidence', 'Who can approve the next action if the usual owner is absent?', 4],
  ['Fairness and accountability', 'Who is accountable for approving the work after a handoff?', 4],
  ['AI incident response', 'Which permissions and checkpoints could have limited the impact?', 6],
  ['Measuring AI pilot outcomes', 'Would a rule or a person handle the same task more effectively?', 3],
  ['Leading an AI pilot', 'How will the team keep its review capacity realistic as the pilot grows?', 8]
]
assert.equal(topics.length, chapters.length)

function catalog() {
  const items = chapters.map(([name, intro], i) => `<li><a class="chapter-link" href="?chapter=${i+1}">
    <img class="plate" src="../assets/plates/b2-${pad(i+1)}.webp" srcset="../assets/plates/b2-${pad(i+1)}-small.webp 360w, ../assets/plates/b2-${pad(i+1)}.webp 840w" sizes="(max-width:600px) 120px, 200px" alt="" width="480" height="320" loading="lazy">
    <span class="index">${pad(i+1)}</span>
    <span><strong>${escape(name)}</strong><small>${escape(intro)}</small></span>
    <span class="go" aria-hidden="true">→</span></a></li>`)
  assert.match(shell, /<ol id="catalog"><\/ol>/)
  return shell.replace('<ol id="catalog"></ol>', `<ol id="catalog">${items.join('\n')}</ol>`)
    .replace('Enable JavaScript to use the reader, chapter tools and Academy.', 'Enable JavaScript for the introduction, additional sections, tools and Academy.')
}

function meta(n, name, intro) {
  const url = chapterURL(n)
  const [topic] = topics[n-1]
  const heading = [name, ...(name.length <= 26 ? [book] : []), author].join(' · ')
  const description = `${intro} Read chapter ${n} of ${book} by ${author} for free.`
  const summary = escape(description)
  const title = escape(heading)
  const data = {
    '@context':'https://schema.org',
    '@graph':[
      {
        ...metadata.hasPart[n - 1],
        author:person, description, inLanguage:'en', isAccessibleForFree:true,
        mainEntityOfPage:{'@id':url+'#page'}, image:cover,
        about:{'@type':'Thing', name:topic},
        isPartOf:{
          '@type':'Book', '@id':metadata['@id'], url:library, name:book, position:metadata.position,
          author:{'@id':person['@id']}, isPartOf:collection
        },
        encoding:['epub','pdf'].map(ext => ({
          '@type':'MediaObject',
          encodingFormat:ext === 'pdf' ? 'application/pdf' : 'application/epub+zip',
          contentUrl:library+'chapters/'+pad(n)+'.'+ext
        }))
      },
      {
        '@type':'BreadcrumbList', '@id':url+'#breadcrumbs',
        itemListElement:[ [series, site], [book, library], [name, url] ].map(([name, item], i) =>
          ({'@type':'ListItem', position:i+1, name, item}))
      },
      {
        '@type':'WebPage', '@id':url+'#page', url, name:heading, description, inLanguage:'en',
        mainEntity:{'@id':metadata.hasPart[n - 1]['@id']}, author:{'@id':person['@id']},
        isPartOf:{'@type':'WebSite', '@id':site+'#website', url:site, name:series},
        breadcrumb:{'@id':url+'#breadcrumbs'}
      }
    ]
  }
  return `<title>${title}</title>
  <meta name="description" content="${summary}">
  <link rel="canonical" href="${url}">
  <meta property="og:type" content="article">
  <meta property="article:author" content="${profile}">
  <meta property="og:site_name" content="${series}">
  <meta property="og:locale" content="en_US">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${summary}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${image}">
  <meta property="og:image:type" content="image/jpeg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${book} by ${author}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${title}">
  <meta name="twitter:description" content="${summary}">
  <meta name="twitter:image" content="${image}">
  <meta name="twitter:image:alt" content="${book} by ${author}">
  <script type="application/ld+json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>`
}

function chapterPage(n, [name, intro]) {
  assert.equal(metadata.hasPart[n-1].name, name, 'Chapter title differs from the landing page')
  assert.equal(metadata.hasPart[n-1].url, chapterURL(n), 'Chapter URL differs from the landing page')
  const id = pad(n)
  const source = read('chapters/'+id+'.html')
  assert.match(source, /^<p class="lead">/)
  assert.doesNotMatch(source, /<(?:script|style|iframe|form|body|template|h1)\b/i)
  const outline = [...source.matchAll(/<h2 id="([a-z0-9-]+)">(.+?)<\/h2>/g)].map(([, key, label]) =>
    `<a href="#${key}">${label}</a>`)
  assert.ok(outline.length)
  const neighbor = (i, label) => {
    const entry = chapters[i-1]
    const plate = entry ? `<img class="plate" src="../assets/plates/b2-${pad(i)}-small.webp" alt="" width="480" height="320" loading="lazy">` : ''
    return `<a href="${entry ? './?chapter='+i : './'}">${plate}<span><small>${label}</small>${escape(entry?.[0] || book)}</span></a>`
  }
  // The reading sequence includes part introductions once the app starts.
  // Keep the direct chapter links independent of that enhanced navigation.
  const chapterLinks = chapters.map(([title], i) =>
    `<a href="./?chapter=${i+1}"${i+1 === n ? ' aria-current="page"' : ''}>${pad(i+1)} · ${escape(title)}</a>`)
  const [topic, question, related] = topics[n-1]
  assert.ok(chapters[related-1] && Math.abs(related - n) > 1, 'Do not repeat chapter navigation')
  const main = `<main id="content" tabindex="-1">
    <div id="detail">
      <div class="chapter-nav">
        <a id="contents" href="./">← All chapters</a>
        <select id="jump" aria-label="Switch chapter" hidden></select>
      </div>
      <nav class="modes" aria-label="Use this chapter">
        <a data-mode="read" href="./?chapter=${n}" aria-current="page">Read</a>
        <a data-mode="tools" href="./?chapter=${n}&amp;view=tools">Tool</a>
        <a data-mode="academy" href="./?chapter=${n}&amp;view=academy">Academy</a>
      </nav>
      <div class="chapter-plate art-field" id="chapter-plate"><canvas data-series-art="plate" data-relief="b2-${id}" aria-hidden="true"></canvas><noscript><img src="../assets/plates/b2-${id}.webp" alt="" width="840" height="560"></noscript></div>
      <header class="chapter-title" id="book-chapter-${id}">
        <p class="kicker" id="chapter-label">Book 02 / Chapter ${id}</p>
        <h1 id="chapter-heading">${escape(name)}</h1>
        <p class="chapter-credit">By <a href="../amr-elharony/" rel="author">${author}</a> in <a href="./">${book}</a></p>
        <p id="purpose"></p>
      </header>
      ${n === 8 ? reviewCase.replace(' hidden>', '>') : ''}
      <div id="chapter-body">
        <div class="read-actions">
          <div><a href="chapters/${id}.epub" download="Leading-Human-AI-Teams-chapter-${id}.epub" aria-label="Download chapter ${n} EPUB">EPUB ↓</a>
          <a href="chapters/${id}.pdf" download="Leading-Human-AI-Teams-chapter-${id}.pdf" aria-label="Download chapter ${n} PDF">PDF ↓</a></div>
        </div>
        <details class="outline"><summary>In this chapter</summary>${outline.join('')}</details>
        <article class="reading" aria-labelledby="chapter-heading" data-chapter="${n}">${source}</article>
      </div>
      <nav class="neighbors" aria-label="Continue through the book">
        ${neighbor(n-1, n===1 ? 'Contents' : '← Previous')}
        ${neighbor(n+1, n===chapters.length ? 'Contents' : 'Next →')}
      </nav>
      <details class="outline chapter-index">
        <summary>All ${chapters.length} chapters</summary>
        <nav aria-label="Book chapters">${chapterLinks.join('\n')}</nav>
      </details>
      <aside class="related-reading" aria-label="Related reading">
        <p class="kicker">${escape(topic)}</p>
        <p>${escape(question)}</p>
        <a href="./?chapter=${related}">Chapter ${related} · ${escape(chapters[related-1][0])} →</a>
      </aside>
    </div>
  </main>`
  // A complete reader can be used immediately, even if the enhancements fail.
  // Avoid loading the app's book-level metadata and hero on individual chapters.
  const html = shell
    .replace(/^\s*<(?:meta (?:name|property)="(?:description|og:[^"]+|twitter:[^"]+|book:[^"]+)"|link rel="canonical")[^>]*>/gm,'')
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '')
    .replace(/<title>.*?<\/title>/, () => meta(n, name, intro))
    .replace(/^\s*\/\/ The front page is complete.*\n/m, '')
    .replace(/document\.documentElement\.classList\.toggle\('opening'.*/, '')
    .replace('<link rel="stylesheet" href="./book.css">', `<script>window.seriesScene = {name:'b2-${pad(n)}', file:fetch('/assets/plates/b2-${pad(n)}-relief' + (matchMedia('(max-width: 600px)').matches ? '-small' : '') + '.webp?v=4')}</script>`)
    .replace('<noscript><style>.modes', () => `<style>${css}</style>\n  <noscript><style>.modes`)
    .replace('<body>', '<body data-view="read">')
    .replace(/<main id="content".*?<\/main>/s, () => main)
  assert.ok(html.includes(main) && html.includes(css) && html.includes(chapterURL(n)))
  return html
}

export function buildPages() {
  const pages = new Map([['index.html', catalog()]])
  for (const [i, item] of chapters.entries()) pages.set('chapter-'+(i+1)+'.html', chapterPage(i+1, item))
  return pages
}

if (resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  const pages = buildPages()
  const deploy = process.argv.includes('--deploy') && process.env.VERCEL === '1'
  const preview = process.argv.find(arg=>arg.startsWith('--preview='))?.slice(10)
  if (deploy || preview) {
    const dir = deploy ? root : resolve(preview, 'human-ai')
    if (!deploy) assert.notEqual(dir.toLowerCase(), root.toLowerCase(), 'Choose an isolated preview directory')
    mkdirSync(dir, {recursive:true})
    for (const [file, html] of pages) writeFileSync(join(dir, file), html)
    // Vercel resolves physical indexes before query-based rewrites. Its
    // final /human-ai/ rewrite serves reader.html for non-chapter requests.
    // Static mirrors and local previews continue to use index.html.
    if (deploy) renameSync(join(dir,'index.html'), join(dir,'reader.html'))
  }
  console.log('Book 2 catalog and %d complete chapters validated', pages.size-1)
}
