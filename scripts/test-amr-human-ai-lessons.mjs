import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

async function browserModule(file) {
  const source = readFileSync(new URL('../human-ai/' + file, import.meta.url))
  return import('data:text/javascript;base64,' + source.toString('base64'))
}

const { lessons, lessonFor } = await browserModule('amr-lessons.js')
const { tools } = await browserModule('tools.js')
const chapters = new URL('../human-ai/chapters/', import.meta.url)
const files = readdirSync(chapters).filter(name => /^\d{2}\.html$/.test(name)).sort()

test('Every numbered chapter gets its own conversation and matching worksheet', () => {
  assert.equal(files.length, 13)
  assert.equal(lessons.length, files.length)
  assert.equal(lessons.length, tools.length)
  for (const field of ['welcome', 'takeaway', 'example', 'question', 'answer', 'tool']) {
    const texts = lessons.map(lesson => lesson[field])
    for (const line of texts) {
      assert.equal(typeof line, 'string')
      assert.ok(line.trim(), field)
    }
    assert.equal(new Set(texts).size, files.length, field)
  }
  for (const [i, lesson] of lessons.entries()) {
    assert.match(lesson.question, /\?$/)
    assert.ok(lesson.tool.includes(tools[i].name), files[i] + ' should recommend ' + tools[i].name)
    assert.deepEqual(lessonFor(i + 1), { ...lesson, hint: lesson.takeaway })
  }
})

test('Hints cover every content heading in the actual chapter HTML exactly once', () => {
  const seen = new Set()
  for (const [i, file] of files.entries()) {
    const html = readFileSync(new URL(file, chapters), 'utf8')
    const headings = [...html.matchAll(/<h2\b([^>]*)>([\s\S]*?)<\/h2>/gi)]
    const ids = headings.filter(([, , heading]) => !/chapter sources/i.test(heading))
      .map(([, attributes]) => attributes.match(/\bid=["']([^"']+)["']/)?.[1])
    const { hints } = lessons[i]
    assert.ok(ids.length > 0)
    assert.deepEqual(Object.keys(hints).sort(), ids.sort(), file)
    for (const id of ids) {
      assert.equal(typeof hints[id], 'string')
      assert.ok(hints[id].trim() && !seen.has(hints[id]), id)
      assert.equal(lessonFor(i + 1, id).hint, hints[id])
      assert.equal(lessonFor(file.slice(0, 2), '#' + id).hint, hints[id])
      seen.add(hints[id])
    }
  }
})

test('Missing, foreign and inherited keys fall back to the current chapter only', () => {
  for (const id of [null, '', 'ch01-s15', 'ch02-s1', 'constructor', '__proto__', 'toString']) {
    assert.equal(lessonFor(1, id).hint, lessons[0].takeaway)
  }
  for (const chapter of [undefined, 0, -1, 1.5, 'unknown', 14]) {
    assert.equal(lessonFor(chapter, 'ch01-s1'), null)
  }
})
