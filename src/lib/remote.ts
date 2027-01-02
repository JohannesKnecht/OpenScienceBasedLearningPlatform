import { shallowReactive } from 'vue'
import { z } from 'zod'
import type { Assessment, CurriculumDocument, Lesson, Track } from '../runtime/model'
import type { Flashcard } from './flashcardEngine'
import { language, t } from './language'
import type { Placement } from './placement'
import {
  catalogBytes, courseIndexBytes, graphBytes, indexRequestTimeoutMs, lessonBytes,
  maxCatalogCards, maxCatalogLessons, maxCourses, placementBytes,
} from './catalogLimits.ts'

const root = '/OSBLP-Content/'
const id = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,79}$/).refine(v => !(v in Object.prototype) && v !== 'module')
const label = z.string().trim().min(1).max(170)
  .refine(text => !/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ud800-\udfff\ufffd]|<[a-z!/?]|https?:\/\/|javascript:/iu.test(text))
// Check container size before allocating validation issues for its children.
const list = <T extends z.ZodType>(item: T, max: number, min = 0) =>
  z.custom<unknown[]>(value => Array.isArray(value) && value.length >= min && value.length <= max)
    .pipe(z.array(item))
const title = z.strictObject({ de: label, en: label })
const version = z.literal(1)
const summary = z.strictObject({
  id, title: title.optional(), requires: list(id, 24), minutes: z.int().min(1).max(90),
  cards: z.int().min(0).max(40), locked: z.boolean().optional(), english: z.literal(true).optional(),
})
const term = z.int().min(0).max(40)
const program = z.strictObject({
  id, title, school: z.boolean().optional(),
  bachelorSemesters: z.int().min(1).max(39).optional(),
  aliases: list(id, 12).optional(),
})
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

const artEnvelope = z.strictObject({
  icons: z.unknown(), subjects: z.unknown(),
  symbols: z.unknown().optional(), progressAliases: z.unknown().optional(),
})

function readArt(value: unknown) {
  const result = new Map<string, z.infer<typeof drawing>>()
  const envelope = artEnvelope.safeParse(value)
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
  placement: z.unknown().optional(),
  courses: list(z.unknown(), maxCourses),
})
const placementDescriptor = z.strictObject({
  schemaVersion: version, digest: z.string().regex(/^[0-9a-f]{64}$/),
})
const progressAliases = z.strictObject({
  schemaVersion: version,
  skills: list(z.tuple([id, id]), 1500),
})

function readLegacySkillIds(value: unknown, current: ReadonlyMap<string, number>) {
  const parsed = progressAliases.safeParse(value)
  if (!parsed.success) return undefined
  const skills = new Map(parsed.data.skills)
  if (skills.size !== parsed.data.skills.length ||
      parsed.data.skills.some(([from, to]) => current.has(from) || !current.has(to))) return undefined
  return skills as ReadonlyMap<string, string>
}

// A symbol is one short path. Areas, style, attributes and links cannot be supplied.
function pathData(path: string) {
  if (path.length > 256 || !/^[Mm][MmLlHhVvCcSsQqTtAaZz0-9 .-]+$/.test(path)) return false
  const arity: Record<string, number> = { M: 2, L: 2, V: 1, H: 1, C: 6, S: 4, Q: 4, T: 2, A: 7 }
  for (const part of path.split(/(?=[a-zA-Z])/)) {
    const command = part.charAt(0).toUpperCase()
    const args = part.slice(1).trim()
    if (command === 'Z') {
      if (args) return false
      continue
    }
    const size = arity[command]
    const values = args.replaceAll('-', ' -').trim().split(/ +/)
    if (!size || values.length % size || values.some(v =>
      !/^-?(?:[0-9]{1,3}|[0-9]{0,3}\.[0-9]{1,3})$/.test(v) || Math.abs(Number(v)) > 128)) return false
    if (command === 'A') {
      for (let i = 0; i < values.length; i += size) {
        if (Number(values[i]) <= 0 || Number(values[i + 1]) <= 0 ||
            !/^[01]$/.test(values[i + 3] ?? '') || !/^[01]$/.test(values[i + 4] ?? '')) return false
      }
    }
  }
  return true
}
const symbolSet = z.strictObject({
  schemaVersion: version,
  paths: list(z.string().refine(pathData), 512, 1),
  lessons: z.unknown(),
})
function readSymbols(value: unknown, current: ReadonlyMap<string, number>) {
  const result = new Map<string, string>()
  const parsed = symbolSet.safeParse(value)
  if (!parsed.success) return result
  const { paths, lessons } = parsed.data
  if (!lessons || typeof lessons !== 'object' || Object.getPrototypeOf(lessons) !== Object.prototype ||
      Object.keys(lessons).length > current.size) return result
  for (const [key, index] of Object.entries(lessons)) {
    if (!current.has(key) || typeof index !== 'number' || !Number.isInteger(index)) continue
    const d = paths[index]
    if (d) result.set(key, d)
  }
  return result
}

const courseSchema = z.strictObject({
  id, title, program, semester: term,
  also: list(z.strictObject({ program, semester: term }), 40).optional(),
  later: z.int().min(0).max(2000).optional(),
  english: z.boolean().optional(),
  foundations: list(id, 60).optional(),
  lessons: list(summary, 1000, 1),
})
const outline = z.strictObject({
  schemaVersion: version, course: id,
  lessons: list(z.strictObject({ id, title }), 1000, 1),
  later: list(z.strictObject({ id, title }), 2000).optional(),
})
const previewText = z.strictObject({
  goal: z.string().max(400).refine(text => text === text.trim() &&
    !/[\p{Cc}\p{Cf}\p{Cs}<>\u2028\u2029\ufffd]|https?:\/\/|javascript:/iu.test(text)),
  questions: z.int().min(0).max(55),
})
const previewSchema = z.strictObject({
  schemaVersion: version, course: id,
  lessons: list(z.strictObject({ id, en: previewText, de: previewText.optional() }), 1000, 1),
})
export type LessonPreview = Readonly<z.infer<typeof previewText> & { english: boolean }>
const previewCacheSize = 6

async function read(path: string, limit: number, digest?: string, patience = 8000): Promise<unknown> {
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), patience)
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
    // Keep exact bytes only when the catalogue pins a file to a digest.
    const bytes = digest ? new Uint8Array(limit) : undefined
    let length = 0
    let raw = ''
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      if (length + value.byteLength > limit) throw Error()
      if (bytes) bytes.set(value, length)
      else raw += decoder.decode(value, { stream: true })
      length += value.byteLength
    }
    if (bytes) {
      const file = bytes.subarray(0, length)
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', file))
      if (Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('') !== digest) throw Error()
      return JSON.parse(decoder.decode(file))
    }
    return JSON.parse(raw + decoder.decode())
  } catch (error) {
    // Stop reading immediately on rejected headers or invalid streaming UTF-8.
    stop.abort()
    throw error
  } finally {
    clearTimeout(timer)
  }
}

// The map contains headings and links only. It cannot change lesson availability.
export const readGraph = () => read('graph.json', graphBytes, undefined, indexRequestTimeoutMs)

function build(input: unknown) {
  const parsed = index.parse(input)
  // An absent or invalid optional test must never disable the catalogue.
  const descriptor = placementDescriptor.safeParse(parsed.placement)
  const placementDigest = descriptor.success ? descriptor.data.digest : undefined
  const curriculum: CurriculumDocument = {
    metadata: { projectName: 'Open Science Based Learning Platform', defaultLocale: language },
    schemaVersion: '1', courses: [], tracks: [], lessons: [], modules: [], skills: [],
    assessments: [], reviews: [],
    xp: { events: { diagnosticComplete: 0, lessonComplete: 10, skillMastery: 5, reviewSuccess: 5 } },
  }
  const tracks = new Map<string, Track>()
  const plans = new Map<string, string[]>()
  const rows = new Map<string, { row: Lesson; check: Assessment; cards: Flashcard[]; englishOnly: boolean }>()
  const needsPlan = new Set<string>()
  const parentsLeft = new Map<string, number>()
  const successors = new Map<string, string[]>()
  const queue: string[] = []
  const cards: Flashcard[] = []
  const untranslated = new Set<string>()
  let lessonCount = 0
  for (const value of parsed.courses) {
    const c = courseSchema.parse(value)
    lessonCount += c.lessons.length + (c.later ?? 0)
    if (plans.has(c.id) || lessonCount > maxCatalogLessons) throw Error()
    if (c.later || c.lessons.some(item => !item.title)) needsPlan.add(c.id)
    if (language === 'de' && (c.english || (c.lessons.some(item => !item.locked) &&
        c.lessons.every(item => item.locked || item.english)))) untranslated.add(c.id)
    for (const { program: field, semester } of [c, ...(c.also ?? [])]) {
      const track: Track = tracks.get(field.id) ?? {
        id: field.id, title: field.title[language], tagline: '', description: '',
        tags: ['first-semester'], courseIds: [], ...(field.school ? { grades: {} } : { semesters: {} }),
        bachelorSemesters: field.bachelorSemesters, aliases: field.aliases,
      }
      if (track.title !== field.title[language] || !!track.grades !== !!field.school ||
          track.bachelorSemesters !== field.bachelorSemesters || (field.school && field.bachelorSemesters !== undefined) ||
          track.aliases?.join(',') !== field.aliases?.join(',') ||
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
      const needs = item.requires
      if (parentsLeft.has(item.id) || cards.length + item.cards > maxCatalogCards ||
          (item.locked && item.cards) || needs.includes(item.id) || new Set(needs).size !== needs.length) throw Error()
      parentsLeft.set(item.id, needs.length)
      if (!needs.length) queue.push(item.id)
      for (const parent of needs) {
        const children = successors.get(parent) ?? []
        children.push(item.id)
        successors.set(parent, children)
      }
      const key = c.id + ':' + item.id
      const englishOnly = !!(c.english || item.english)
      if (language === 'de' && !item.locked && englishOnly) untranslated.add(key)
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
        id: 'card:' + item.id + ':' + (n + 1), kind: 'definition', label: t('Flashcard'),
        front: '', back: '', prerequisites: skillIds,
      }))
      cards.push(...pending)
      rows.set(key, { row, check, cards: pending, englishOnly })
      curriculum.lessons.push(row)
      curriculum.assessments.push(check)
      curriculum.skills.push({
        id: item.id, title: heading, description: '', prerequisiteSkillIds: needs,
        lessonIds: skillIds, masteryAssessmentIds: skillIds, reviewIds: [],
        metadata: { domain: c.id, difficulty: 1, tags: [] },
      })
    }
  }
  // The queue grows as parents are visited, even for chains spanning many courses.
  for (const id of queue) {
    for (const child of successors.get(id) ?? []) {
      const remaining = parentsLeft.get(child)! - 1
      parentsLeft.set(child, remaining)
      if (!remaining) queue.push(child)
    }
  }
  // Missing parents and cycles both prevent a complete traversal.
  if (queue.length !== parentsLeft.size) throw Error()
  curriculum.tracks = [...tracks.values()]
  const byCourse = new Map(curriculum.courses.map(course => [course.id, course]))
  for (const course of curriculum.courses) {
    if (course.foundations?.some(cid => !byCourse.has(cid) || cid === course.id)) throw Error()
  }
  const visuals = artEnvelope.safeParse(parsed.art)
  const legacySkillIds = readLegacySkillIds(visuals.data?.progressAliases, parentsLeft)
  const symbols = readSymbols(visuals.data?.symbols, parentsLeft)
  return { curriculum, plans, needsPlan, rows, cards, untranslated, byCourse, art: readArt(parsed.art), symbols, placementDigest, legacySkillIds }
}

export async function connect() {
  let data: ReturnType<typeof build>
  let unavailable = false
  try {
    data = build(await read('courses.json', catalogBytes, undefined, indexRequestTimeoutMs))
  } catch {
    unavailable = true
    data = build({ schemaVersion: 1, courses: [] })
  }
  const { curriculum, plans, needsPlan, rows, cards, untranslated, byCourse, placementDigest } = data
  const state = shallowReactive({ waiting: false, failed: false, loaded: 0, retryPath: '', readOnly: false, unavailable })
  const requests = new Map<string, Promise<void>>()
  const previewCache = new Map<string, ReadonlyMap<string, LessonPreview>>()
  let open = 0
  // Reading published material does not require opening the learner's profile.
  const canOpen = (key: string) => rows.get(key)?.row.metadata.status === 'ready'

  // The page of a course waits for the goals. Goals that came after the titles would push the
  // lessons down just when somebody taps one. A slow or failed file only leaves them out.
  async function loadPreviews(course: string): Promise<void> {
    const cached = previewCache.get(course)
    if (cached) {
      previewCache.delete(course)
      previewCache.set(course, cached)
      return
    }
    const published = plans.get(course)?.filter(lesson => canOpen(course + ':' + lesson))
    if (!published?.length) return
    // Informational data has an independent failure path and never loads lesson bodies.
    state.waiting = true
    open++
    try {
      const input = await read('previews/' + course + '.json', courseIndexBytes, undefined, 3000)
      const result = previewSchema.safeParse(input)
      if (!result.success || result.data.course !== course ||
          result.data.lessons.length !== published.length) return
      const entries = new Map<string, LessonPreview>()
      for (const [i, item] of result.data.lessons.entries()) {
        if (item.id !== published[i] || rows.get(course + ':' + item.id)?.englishOnly !== !item.de) return
        entries.set(item.id, { ...(item[language] ?? item.en), english: language === 'de' && !item.de })
      }
      previewCache.delete(course)
      previewCache.set(course, entries)
      if (previewCache.size > previewCacheSize) {
        const oldest = previewCache.keys().next()
        if (!oldest.done) previewCache.delete(oldest.value)
      }
    } catch {
      // The course stays usable without its goals.
    } finally {
      state.waiting = --open > 0
    }
  }

  let attempt = 0
  let accepts: ((ids: readonly string[]) => boolean) | undefined
  async function loadPlacement(): Promise<Placement> {
    if (!placementDigest) throw Error()
    const request = ++attempt
    accepts = undefined
    const [{ parsePlacement, acceptsPlacement }, input] = await Promise.all([
      import('./placement.ts'), read('placement.json', placementBytes, placementDigest),
    ])
    if (request !== attempt) throw Error()
    const published = new Set(curriculum.lessons.filter(row => row.metadata.status === 'ready').map(row => row.id))
    const test = parsePlacement(input, published, language)
    accepts = ids => acceptsPlacement(test, ids)
    return test
  }

  async function fetchOne(key: string) {
    const ids = plans.get(key)
    if (ids) {
      // A complete catalog already has the titles. Only older catalogs need an outline.
      if (!needsPlan.has(key)) return
      const result = outline.parse(await read('plans/' + key + '.json', courseIndexBytes))
      const course = byCourse.get(key)!
      // During a release the catalog and outline may still have different split points.
      const all = result.lessons.concat(result.later ?? [])
      if (result.course !== key || all.length !== ids.length + (course.laterCount ?? 0) ||
          ids.some((id, i) => all[i]?.id !== id) || new Set(all.map(item => item.id)).size !== all.length) throw Error()
      course.later = all.slice(ids.length).map(item => ({ id: item.id, title: item.title[language] }))
      for (const item of all.slice(0, ids.length)) {
        const { row, check } = rows.get(key + ':' + item.id)!
        row.title = check.title = item.title[language]
      }
      return
    }
    const entry = rows.get(key)
    if (!entry || !canOpen(key)) throw Error()
    const { row } = entry
    const [{ parseLesson, installLesson }, input] = await Promise.all([
      import('./lessonData.ts'),
      read('lessons/' + row.moduleId + '/' + row.id + '.json', lessonBytes),
    ])
    const doc = parseLesson(input)
    if (doc.id !== row.id || doc.course !== row.moduleId || !canOpen(key) ||
        (doc.de && doc.de.cards.length !== entry.cards.length) || doc.en.cards.length !== entry.cards.length ||
        (language === 'de' && !doc.de && !untranslated.has(key))) throw Error()
    installLesson(entry, doc[language] ?? doc.en)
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
      state, load, canOpen, loadPlacement, loadPreviews,
      previews: (course: string) => previewCache.get(course), legacySkillIds: data.legacySkillIds,
      get placementDigest() { return placementDigest },
      acceptsPlacement: (ids: readonly string[]) => accepts?.(ids) ?? false,
      symbol: (lesson: string) => data.symbols.get(lesson),
      drawing: (subject: string) => data.art.get(subject),
      retry() { location.reload() },
      leave() { state.failed = false },
    },
  }
}
export type ContentLoader = Awaited<ReturnType<typeof connect>>['loader']
