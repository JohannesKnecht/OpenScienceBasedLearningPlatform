import { shallowReactive } from 'vue'
import { z } from 'zod'
import type { Assessment, CurriculumDocument, Lesson, Track } from '../runtime/model'
import type { Flashcard } from './flashcardEngine'
import { language, t } from './language'

const root = '/OSBLP-Content/'
const id = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,79}$/).refine(v => !(v in Object.prototype) && v !== 'module')
const label = z.string().trim().min(1).max(170)
const title = z.strictObject({ de: label, en: label })
const version = z.literal(1)
const summary = z.strictObject({
  id, title: title.optional(), requires: z.array(id).max(24), minutes: z.int().min(1).max(90),
  cards: z.int().min(0).max(30), locked: z.boolean().optional(),
})
const index = z.strictObject({
  schemaVersion: version,
  courses: z.array(z.strictObject({
    id, title, program: z.strictObject({ id, title }), semester: z.int().min(1).max(40),
    lessons: z.array(summary).min(1).max(1000),
  })).max(1500),
})
const outline = z.strictObject({
  schemaVersion: version, course: id,
  lessons: z.array(z.strictObject({ id, title })).min(1).max(1000),
})
const line = z.string().trim().min(1).max(2400)
const words = z.strictObject({
  text: z.array(line).min(1).max(24),
  check: z.strictObject({ prompt: line, answers: z.array(label).min(1).max(32), explanation: line }),
  cards: z.array(z.tuple([line, line])).max(30),
})
const detail = z.strictObject({ schemaVersion: version, course: id, id, de: words, en: words })

async function read(path: string, limit: number): Promise<unknown> {
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), 8000)
  try {
    const response = await fetch(root + path, {
      signal: stop.signal, mode: 'same-origin', redirect: 'error', referrerPolicy: 'no-referrer',
      credentials: 'omit', cache: 'no-store',
    })
    if (response.status !== 200 || !response.body ||
        !/^application\/json(?:;|$)/i.test(response.headers.get('content-type') ?? '') ||
        Number(response.headers.get('content-length')) > limit) throw Error()
    const reader = response.body.getReader()
    const decoder = new TextDecoder('utf-8', { fatal: true })
    let raw = ''
    while (true) {
      const { value, done } = await reader.read()
      if (done) return JSON.parse(raw + decoder.decode())
      limit -= value.byteLength
      if (limit < 0) { await reader.cancel(); throw Error() }
      raw += decoder.decode(value, { stream: true })
    }
  } finally {
    clearTimeout(timer)
  }
}

function build(input: unknown) {
  const parsed = index.parse(input)
  const curriculum: CurriculumDocument = {
    metadata: { projectName: 'Open Science Based Learning Platform', defaultLocale: language },
    schemaVersion: '1', courses: [], tracks: [], lessons: [], modules: [], skills: [],
    assessments: [], reviews: [],
    xp: { events: { diagnosticComplete: 0, lessonComplete: 10, skillMastery: 5, reviewSuccess: 5 } },
  }
  const tracks = new Map<string, Track>()
  const plans = new Map<string, string[]>()
  const rows = new Map<string, { row: Lesson; check: Assessment; cards: Flashcard[] }>()
  const dependencies = new Map<string, string[]>()
  const cards: Flashcard[] = []
  for (const c of parsed.courses) {
    if (plans.has(c.id)) throw Error()
    const program = c.program
    const track: Track = tracks.get(program.id) ?? {
      id: program.id, title: program.title[language], tagline: '', description: '',
      tags: ['first-semester'], courseIds: [], semesters: {},
    }
    if (track.title !== program.title[language]) throw Error()
    track.courseIds.push(c.id)
    track.semesters![c.id] = c.semester
    tracks.set(program.id, track)
    const ids = c.lessons.map(v => v.id)
    plans.set(c.id, ids)
    const name = c.title[language]
    curriculum.courses.push({
      id: c.id, title: name, trackId: program.id, moduleIds: [c.id],
      entryAssessmentId: '', dailyXpGoal: 15, weeklyStudyDays: 5, tagline: '', description: '',
    })
    curriculum.modules.push({
      id: c.id, courseId: c.id, title: name, badge: '', summary: '', skillIds: ids, lessonIds: ids,
    })
    for (const [i, item] of c.lessons.entries()) {
      if (dependencies.has(item.id) || dependencies.size >= 30000 || cards.length + item.cards > 120000) throw Error()
      const previous = ids[i - 1]
      const needs = previous ? [...new Set([...item.requires, previous])] : item.requires
      if (item.locked && item.cards) throw Error()
      dependencies.set(item.id, needs)
      const heading = item.title?.[language] ?? t('Lesson {n}', { n: i + 1 })
      const skillIds = [item.id]
      const row: Lesson = {
        id: item.id, moduleId: c.id, title: heading, size: 1, estimatedMinutes: item.minutes,
        objective: '', summary: '', skillIds, prerequisiteSkillIds: needs,
        assessmentId: item.id, definitions: [], sections: [], workedExamples: [], metadata: { status: item.locked ? 'unpublished' : 'ready' },
      }
      const check: Assessment = {
        id: item.id, lessonId: item.id, type: 'lesson-check', title: heading,
        description: '', skillIds, items: [], passRule: { minCorrect: 1 },
        metadata: { difficulty: 1, calculatorAllowed: false },
      }
      const pending: Flashcard[] = Array.from({ length: item.cards }, (_, n) => ({
        id: 'card:' + item.id + ':' + (n + 1), kind: 'definition',
        front: '', back: '', prerequisites: skillIds,
      }))
      cards.push(...pending)
      rows.set(c.id + ':' + item.id, { row, check, cards: pending })
      curriculum.lessons.push(row)
      curriculum.assessments.push(check)
      curriculum.skills.push({
        id: item.id, title: heading, description: '', prerequisiteSkillIds: needs,
        lessonIds: skillIds, masteryAssessmentIds: skillIds, reviewIds: [],
        metadata: { domain: c.id, difficulty: 1, tags: [] },
      })
    }
  }
  const levels = new Map<string, number>()
  function depth(key: string, trail = 0): number {
    const known = levels.get(key)
    const needs = dependencies.get(key)
    if (!needs || trail > 256 || known === -1) throw Error()
    if (known !== undefined) return known
    levels.set(key, -1)
    const value = 1 + Math.max(0, ...needs.map(k => depth(k, trail + 1)))
    if (value > 256) throw Error()
    levels.set(key, value)
    return value
  }
  for (const key of dependencies.keys()) depth(key)
  curriculum.tracks = [...tracks.values()]
  return { curriculum, plans, rows, cards }
}

export async function connect() {
  let data: ReturnType<typeof build>
  let unavailable = false
  try {
    data = build(await read('courses.json', 3_000_000))
  } catch {
    unavailable = true
    data = build({ schemaVersion: 1, courses: [] })
  }
  const { curriculum, plans, rows, cards } = data
  const state = shallowReactive({ waiting: false, failed: false, loaded: 0, retryPath: '', readOnly: false, unavailable })
  const requests = new Map<string, Promise<void>>()
  let open = 0
  let allowed: (id: string) => boolean = () => false
  const canOpen = (key: string) => {
    const entry = rows.get(key)
    return !!entry && entry.row.metadata.status !== 'unpublished' && allowed(entry.row.id)
  }

  async function fetchOne(key: string) {
    const ids = plans.get(key)
    if (ids) {
      const result = outline.parse(await read('plans/' + key + '.json', 500_000))
      if (result.course !== key || result.lessons.length !== ids.length ||
          result.lessons.some((v, i) => v.id !== ids[i])) throw Error()
      for (const item of result.lessons) {
        const { row, check } = rows.get(key + ':' + item.id)!
        row.title = check.title = item.title[language]
      }
      return
    }
    const entry = rows.get(key)
    if (!entry || !canOpen(key)) throw Error()
    const { row, check } = entry
    const doc = detail.parse(await read('lessons/' + row.moduleId + '/' + row.id + '.json', 200_000))
    if (doc.id !== row.id || doc.course !== row.moduleId || !canOpen(key) ||
        doc.de.cards.length !== entry.cards.length || doc.en.cards.length !== entry.cards.length) throw Error()
    const page = doc[language]
    row.screens = page.text.map(text => ({ text }))
    row.sections = [{ id: row.id, title: row.title, body: page.text }]
    row.reviews = [{ task: page.check.prompt, answers: page.check.answers, solution: page.check.explanation }]
    check.items = [{
      id: row.id, skillId: row.id, type: 'text', placeholder: '', prompt: page.check.prompt,
      acceptedAnswers: page.check.answers, explanation: page.check.explanation,
    }]
    page.cards.forEach(([front, back], i) => Object.assign(entry.cards[i]!, { front, back }))
  }
  function ensure(key: string) {
    const existing = requests.get(key)
    if (existing) return existing
    const pending = fetchOne(key).then(() => { state.loaded++ }).catch(() => {
      requests.delete(key)
      throw Error()
    })
    requests.set(key, pending)
    return pending
  }
  async function load(keys: string[]) {
    const requested = [...new Set(keys)]
    if (requested.some(k => k.includes(':') ? !canOpen(k) : !plans.has(k))) return false
    state.failed = false
    state.waiting = true
    open++
    try {
      await Promise.all(requested.map(ensure))
      return true
    } catch {
      state.failed = true
      return false
    } finally {
      state.waiting = --open > 0
    }
  }
  return {
    curriculum, cards,
    loader: {
      state, load, canOpen,
      bind(check: typeof allowed) { allowed = check },
      retry() { location.reload() },
      leave() { state.failed = false },
    },
  }
}
export type ContentLoader = Awaited<ReturnType<typeof connect>>['loader']
