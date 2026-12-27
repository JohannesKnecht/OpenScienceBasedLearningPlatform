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
const program = z.strictObject({ id, title, school: z.boolean().optional() })
const term = z.int().min(0).max(40)
// Optional illustrations are inert geometry. Only these elements and attributes can reach SVG.
const dimension = z.string().regex(/^-?\d{1,3}(?:\.\d{1,3})?$/)
const paint = z.string().regex(/^(?:none|#[a-fA-F0-9]{3}(?:[a-fA-F0-9]{3})?)$/)
const attributes = {
  fill: paint.optional(), stroke: paint.optional(),
  'stroke-width': dimension.optional(), 'stroke-dasharray': z.string().regex(/^\d{1,2} \d{1,2}$/).optional(),
  'fill-opacity': z.string().regex(/^0?\.\d{1,3}$/).optional(),
  'fill-rule': z.literal('evenodd').optional(), 'stroke-linecap': z.literal('butt').optional(),
  transform: z.string().max(120).regex(/^(?:(?:translate|rotate)\(-?\d{1,3}(?:\.\d{1,18})?(?: -?\d{1,3}(?:\.\d{1,18})?){0,2}\) ?){1,3}$/).optional(),
}
const center = { cx: dimension.optional(), cy: dimension.optional() }
const drawing = z.array(z.union([
  z.tuple([z.literal('path'), z.strictObject({ ...attributes, d: z.string().max(500).regex(/^[Mm][MLHVCSQTAZmlhvcsqtaz0-9 .,-]+$/) })]),
  z.tuple([z.literal('rect'), z.strictObject({ ...attributes, x: dimension.optional(), y: dimension.optional(),
    width: dimension, height: dimension, rx: dimension.optional(), ry: dimension.optional() })]),
  z.tuple([z.literal('circle'), z.strictObject({ ...attributes, ...center, r: dimension })]),
  z.tuple([z.literal('ellipse'), z.strictObject({ ...attributes, ...center, rx: dimension, ry: dimension })]),
])).min(1).max(32)

function readArt(value: unknown) {
  const result = new Map<string, z.infer<typeof drawing>>()
  const envelope = z.strictObject({ icons: z.unknown(), subjects: z.unknown() }).safeParse(value)
  if (!envelope.success) return result
  const { icons, subjects } = envelope.data
  const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
  if (!record(icons) || !record(subjects) || Object.keys(icons).length > 512 || Object.keys(subjects).length > 2400) return result
  const drawings = new Map<string, z.infer<typeof drawing>>()
  for (const [name, shape] of Object.entries(icons)) {
    if (!id.safeParse(name).success || !Array.isArray(shape) || shape.length > 32) continue
    const checked = drawing.safeParse(shape)
    if (checked.success) drawings.set(name, checked.data)
  }
  for (const [subject, name] of Object.entries(subjects)) {
    const graphic = typeof name === 'string' && drawings.get(name)
    if (graphic && id.safeParse(subject).success) result.set(subject, graphic)
  }
  return result
}

const index = z.strictObject({
  schemaVersion: version,
  art: z.unknown().optional(),
  courses: z.array(z.strictObject({
    id, title, program, semester: term,
    also: z.array(z.strictObject({ program, semester: term })).max(40).optional(),
    later: z.int().min(0).max(2000).optional(),
    english: z.boolean().optional(),
    foundations: z.array(id).max(60).optional(),
    lessons: z.array(summary).min(1).max(1000),
  })).max(1500),
})
const outline = z.strictObject({
  schemaVersion: version, course: id,
  lessons: z.array(z.strictObject({ id, title })).min(1).max(1000),
  later: z.array(z.strictObject({ id, title })).max(2000).optional(),
})
const line = z.string().trim().min(1).max(2400)
const pair = z.tuple([line, line])
const point = z.tuple([z.number().min(-100).max(100), z.number().min(-100).max(100)])
const figure = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('cells'), rows: z.array(z.tuple([label, z.array(label).min(1).max(20)])).min(1).max(10),
    below: z.array(z.string().max(170)).max(20).optional() }),
  z.strictObject({ kind: z.literal('draw'), points: z.record(z.string().regex(/^[A-Z]$/), point) }),
])
const screen = z.strictObject({
  text: line, ask: line.optional(), figure: figure.optional(), why: line.optional(),
  answers: z.array(label).min(1).max(20).optional(),
  choices: z.array(pair).min(2).max(10).optional(), pairs: z.array(pair).min(2).max(10).optional(),
  order: z.array(line).min(2).max(16).optional(), tap: label.optional(),
  replies: z.array(z.tuple([label, line, line])).max(10).optional(),
}).refine(value => {
  const count = [value.answers, value.choices, value.pairs, value.order, value.tap].filter(Boolean).length
  if (count !== Number(!!value.ask) || (value.ask && !value.choices && !value.why)) return false
  if (value.tap && !(value.figure?.kind === 'cells' && value.figure.rows.some(row => row[1].includes(value.tap!)))) return false
  return true
})
const test = z.strictObject({ prompt: line, answers: z.array(label).min(1).max(32), explanation: line })
const words = z.strictObject({
  text: z.array(line).min(1).max(24),
  check: test, reviews: z.array(test).min(1).max(16).optional(),
  cards: z.array(z.union([pair, z.tuple([line, line, z.array(line).max(10)])])).max(30),
  screens: z.array(screen).min(1).max(24).optional(),
  can: line.optional(),
  words: z.record(label, line).refine(v => Object.keys(v).length <= 50).optional(),
})
const detail = z.strictObject({ schemaVersion: version, course: id, id, de: words.optional(), en: words })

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

// The map contains headings and links only. It cannot change lesson availability.
export const readGraph = () => read('graph.json', 2_000_000)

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
  const untranslated = new Set<string>()
  for (const c of parsed.courses) {
    if (plans.has(c.id)) throw Error()
    if (language === 'de' && c.english) untranslated.add(c.id)
    for (const { program: field, semester } of [c, ...(c.also ?? [])]) {
      const track: Track = tracks.get(field.id) ?? {
        id: field.id, title: field.title[language], tagline: '', description: '',
        tags: ['first-semester'], courseIds: [], ...(field.school ? { grades: {} } : { semesters: {} }),
      }
      if (track.title !== field.title[language] || !!track.grades !== !!field.school ||
          track.courseIds.includes(c.id) || (!track.grades && !semester)) throw Error()
      track.courseIds.push(c.id)
      const terms = track.grades ?? track.semesters!
      terms[c.id] = semester
      tracks.set(field.id, track)
    }
    const ids = c.lessons.map(v => v.id)
    plans.set(c.id, ids)
    const name = c.title[language]
    curriculum.courses.push({
      id: c.id, title: name, trackId: c.program.id, moduleIds: [c.id],
      laterCount: c.later, foundations: c.foundations,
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
  const byCourse = new Map(curriculum.courses.map(course => [course.id, course]))
  for (const course of curriculum.courses) {
    if (course.foundations?.some(cid => !byCourse.has(cid) || cid === course.id)) throw Error()
  }
  return { curriculum, plans, rows, cards, untranslated, byCourse, art: readArt(parsed.art) }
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
  const { curriculum, plans, rows, cards, untranslated, byCourse } = data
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
      const course = byCourse.get(key)!
      const later = result.later ?? []
      if (later.length !== (course.laterCount ?? 0) ||
          new Set([...ids, ...later.map(item => item.id)]).size !== ids.length + later.length) throw Error()
      course.later = later.map(item => ({ id: item.id, title: item.title[language] }))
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
        (doc.de && doc.de.cards.length !== entry.cards.length) || doc.en.cards.length !== entry.cards.length ||
        (language === 'de' && !doc.de && !untranslated.has(row.moduleId))) throw Error()
    const page = doc[language] ?? doc.en
    row.screens = page.screens ?? page.text.map(text => ({ text }))
    row.can = page.can
    row.words = page.words
    row.sections = [{ id: row.id, title: row.title, body: page.text }]
    row.reviews = (page.reviews ?? [page.check]).map(review => ({
      task: review.prompt, answers: review.answers, solution: review.explanation,
    }))
    check.items = [{
      id: row.id, skillId: row.id, type: 'text', placeholder: '', prompt: page.check.prompt,
      acceptedAnswers: page.check.answers, explanation: page.check.explanation,
    }]
    page.cards.forEach(([front, back, wrong], i) => Object.assign(entry.cards[i]!, { front, back, wrong }))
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
    curriculum, cards, untranslated,
    loader: {
      state, load, canOpen,
      drawing: (subject: string) => data.art.get(subject),
      bind(check: typeof allowed) { allowed = check },
      retry() { location.reload() },
      leave() { state.failed = false },
    },
  }
}
export type ContentLoader = Awaited<ReturnType<typeof connect>>['loader']
