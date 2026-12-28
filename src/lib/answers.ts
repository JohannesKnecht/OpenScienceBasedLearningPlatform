const NUMBERS = [
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty',
  'null eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn vierzehn fünfzehn sechzehn siebzehn achtzehn neunzehn zwanzig',

  'never once twice',
  'nie einmal zweimal dreimal viermal fünfmal sechsmal',
].map((line) => line.split(' '))

const UNITS = [
  'm metre metres meter meters metern',
  'cm centimetre centimetres centimeter centimeters zentimeter zentimetern',
  'mm millimetre millimetres millimeter millimeters millimetern',
  'km kilometre kilometres kilometer kilometers kilometern',
  'g gram grams gramm',
  'kg kilogram kilograms kilogramm kilo kilos',
  'mg milligram milligrams milligramm',
  'l litre litres liter liters litern',
  'ml millilitre millilitres milliliter milliliters millilitern',
  's sec second seconds sek sekunde sekunden',
  'ms millisecond milliseconds millisekunde millisekunden',
  'min minute minutes minuten',
  'h hour hours std stunde stunden',
  'day days tag tage tagen',
  'week weeks woche wochen',
  'month months monat monate monaten',
  'year years jahr jahre jahren',
  '% percent prozent',
  'cent cents ct',
  'euro € euros eur',
  'dollar $ dollars',
].map((line) => line.split(' '))
// Beside the number of an answer these are units as well. In a sentence, "a" is no ampere.
const SYMBOLS = [
  'v volt volts',
  'a ampere amperes amp amps',
  'ω ohm ohms',
  'w watt watts',
  'hz hertz',
  'n newton newtons',
  'j joule joules',
].map((line) => line.split(' '))
const SPEED = /^(?:mm|cm|m|km)\/(?:s|min|h)$/
const NUMBER = /^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/

const GROUPED = /^[+-]?[1-9]\d{0,2}([., '’])\d{3}(?:\1\d{3})*$/

const DIGITS =
  /\b(?:type|write|how is|tippe|schreib\p{L}*|gib)\b[^.?!]*\b(?:in|mit) (?:digits|ziffern)(?!\p{L})/iu

const CALL = /^[\p{L}_][\p{L}\d_.]* ?\(/u

function plain(text: string) {
  return (
    text
      .trim()
      .toLowerCase()
      .replace(/[−–]/g, '-')

      .replace(/(\d)(?=[¼-¾⅐-⅞])/g, '$1 ')
      .replace(/[¼-¾⅐-⅞]/g, (sign) => sign.normalize('NFKC'))
      .replace(/(\d) ?[/⁄] ?(?=\d)/g, '$1/')
      .replace(/\s+/g, ' ')
      .replace(/^([+-]) /, '$1')
      .replace(/^(?:an?|the|der|die|das|den|ein|eine|einen) (?=\p{L}{2})/u, '')
      .replace(/^minus (?=[\p{L}\d.])/u, '-')
      .replace(/(?<=[\p{L}\d])[.!]$/u, '')
  )
}

const joined = (groups: string) => groups.replace(/[^\d-]/g, '')
const isGerman = () => globalThis.document?.documentElement.lang === 'de'

function thousands(value: string, task: string) {
  if (!GROUPED.test(value) || !value.includes(isGerman() ? '.' : ',')) return false
  const numbers = task.replace(/(\d)[., '’\u00a0\u202f](?=\d{3})/g, '$1').split(/\D+/)
  return value.endsWith('0') || numbers.includes(joined(value).replace('-', ''))
}

function normal(text: string, question = '', exact = false) {
  const value = plain(text)
  const word = NUMBERS.map((row) => row.indexOf(value.replace(/^-/, ''))).find((n) => n >= 0)
  if (word !== undefined && !DIGITS.test(question))
    return (word && value.startsWith('-') ? '-' : '') + word
  if (/^(none|no|keine[rs]?|keins)$/.test(value) && /\b(how many|wie viele)\b/i.test(question))
    return '0'
  if (!NUMBER.test(value)) return value
  const [whole, fraction] = value.replace(/^[+-]/, '').split(/[.,]/)
  const integer = whole?.replace(/^0+/, '') || '0'
  const decimal = exact ? fraction : fraction?.replace(/0+$/, '')
  const sign = value.startsWith('-') && (integer !== '0' || decimal) ? '-' : ''
  return sign + integer + (decimal ? '.' + decimal : '')
}

function meaning(answers: string[], task = '') {
  const forms = answers.map(plain)
  const has = (form: string) => forms.includes(form)

  const single = forms.filter((form) => !listAlias(form, forms))

  const large = (form: string) =>
    GROUPED.test(form) &&
    (has(joined(form)) ||
      /\d\D\d+\D/.test(form) ||
      (/\D000$/.test(form) && !has(form.slice(0, -4))))
  const decimals = single.filter((form) => NUMBER.test(form) && !large(form))
  const exact = decimals.length > 0 && decimals.every((form) => /[.,]\d*0$/.test(form))

  const values = single.map((form) =>
    large(form) ? joined(form) : form === 'no' ? form : normal(form, task, exact),
  )
  return (text: string, question = '') => {
    const value = plain(text)
    if (GROUPED.test(value) && values.includes(joined(value))) return true

    // Beside 1.2 or 1,200 the form 1.200 is a decimal, and a German reader means twelve hundred by it.
    if (thousands(value, task))
      return has(value) && !forms.some((form) => form !== value && normal(form) === normal(value))
    return has(value) || values.includes(normal(value, question, exact))
  }
}

function named(question: string, name: string) {
  const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+|[^\p{L}\p{N}\s]/gu) ?? []
  const asked = words(question.replace(/€/g, ' euro '))
  const parts = words(measure(name) === 'euro' ? 'euro' : name === '$' ? 'dollar' : name)
  const same = (a: string, b: string) =>
    a === b || (Math.min(a.length, b.length) > 3 && (a.startsWith(b) || b.startsWith(a)))
  return parts.length > 0 && parts.every((part) => asked.some((word) => same(word, part)))
}

function joinUnits(text: string) {
  return text
    .replace(/(?<=met(?:er|re)) ?(?:squares?|quadrat(?:en?)?)(?!\p{L})/gu, '²')
    .replace(/(?<=met(?:er|re)) ?(?:cubes?|würfeln?)(?!\p{L})/gu, '³')
    .replace(/(\p{L}+)(?: per | pro | ?\/ ?)(\p{L}+)/gu, (all, way: string, time: string) => {
      const speed = `${measure(way)}/${measure(time)}`
      return SPEED.test(speed) ? speed : all
    })
}

function measure(text: string): string | undefined {
  const unit = joinUnits(text)
  if (SPEED.test(unit)) return unit
  const [, square, cubic, name = '', power = square ? '2' : cubic ? '3' : ''] =
    /^(square |quadrat|q(?=c?m$))?(cubic |kubik)?(.+?)\.?(?:\^?([23]))?$/.exec(
      unit.replace('²', '2').replace('³', '3'),
    ) ?? []
  const row = UNITS.find((names) => names.includes(name))
  return row && row[0] + power
}

function amount(text: string) {
  const value = plain(text).replace(/^([€$]) ?(.+)$/, '$2 $1')
  const [, number, unit] = /^([+-]?[\d., /]*\d) ?([^\d\s.,/].*)$/u.exec(value) ?? []
  return number && unit ? { number, unit } : undefined
}

function askedUnits(question: string) {
  const text = joinUnits(question.toLowerCase().replace(/\\mathrm|[\\{}$^]/g, ''))
  const words = text.match(/[\p{L}\d²³]+(?:\/[\p{L}\d]+)?|[%€]/gu) ?? []
  return words.flatMap((word, i) => {
    const [next = '', then = ''] = words.slice(i + 1)

    if (next === 'second' || then === 'second') return []
    if (word === 'in')
      return /^\d/.test(then) ? [] : (measure(`${next} ${then}`) ?? measure(next) ?? [])
    if (!/^(?:how many|wie viele?)$/.test(`${word} ${next}`)) return []
    const [unit = '', more = ''] = words.slice(i + 2)
    const asked = measure(`${unit} ${more}`) ?? measure(unit) ?? measure(more)

    const rate = words.slice(i + 3).findIndex((at) => at === 'per' || at === 'pro')
    const speed = rate < 0 ? undefined : measure(`${asked}/${words[i + 4 + rate]}`)
    return [asked, speed].filter((name) => name !== undefined)
  })
}

function unitsOf(answers: string[], number: string, question: string) {
  const own = answers.flatMap((answer) => {
    const { number: value = '', unit = '' } = amount(answer) ?? {}
    return (normal(value) === normal(number) && measure(unit)) || []
  })
  const asked = askedUnits(question)
  return own.length ? [...own, ...asked.filter((unit) => SPEED.test(unit))] : asked
}

export function otherUnit(answers: string[], input: string, question = '') {
  const { number, unit = '' } = amount(input) ?? {}
  const given = measure(unit)
  if (!number || !given || !meaning(answers, question)(number)) return false
  const units = unitsOf(answers, number, question)
  return units.length > 0 && !units.includes(given)
}

function bare(question: string, input: string, answers: string[] = []) {
  const [, name, result] = /^([\p{L}][\p{L}\p{N}]*) ?= ?(.+)$/u.exec(plain(input)) ?? []
  if (name && result) return named(question, name) ? result : undefined
  const { number, unit = '' } = amount(input) ?? {}
  if (!number) return
  const [given, units] = [measure(unit), unitsOf(answers, number, question)]

  // The sign in "80 % of 50 people" asks for no percentage, and 0.5 % is no other way to write 0.5.
  const percent = /percent|prozent|what %/i.test(question) &&
    !/\b(?:as|als) (?:an? |eine? )?(?:decimal|dezimal|komma)/i.test(question)
  const fits = given && units.length ? units.includes(given)
    : given === '%' ? percent : named(question, unit)
  return fits ? number : undefined
}

export function codeWidth(answers: string[]) {
  const digits = answers[0]?.trim().replace(/ /g, '')
  return digits && /^0\d+$/.test(digits) ? digits.length : 0
}

// A second, spaced spelling distinguishes a list from a decimal comma.
function listAlias(form: string, forms: string[]) {
  if (!form.includes(',') || /,\s/.test(form)) return false
  const compact = form.replace(/\s+%$/, '%')
  return forms.some((other) =>
    /,\s/.test(other) && other.replace(/,\s+/g, ',').replace(/\s+%$/, '%') === compact,
  )
}

const numericText = (value: string) =>
  value.trim().toLowerCase().replace(/^[−–]/, '-').replace(/^([+-]) /, '$1')

// Normalize a written percentage without dropping its marker or guessing a unit.
function percentDigits(value: string) {
  const text = numericText(value)
  const match = /^([+-]?\d+(?:[.,]\d+)?)[ \u00a0\u202f]*(?:%|(?:percent|prozent)\.?)$/.exec(text)
  return match?.[1]
}

function groupedInPrompt(value: string, task: string) {
  if (!GROUPED.test(value) || !value.includes(isGerman() ? '.' : ',')) return false
  const numbers = task.replace(/(\d)[ '’\u00a0\u202f](?=\d{3}\b)/g, '$1').split(/\D+/)
  return numbers.includes(joined(value).replace('-', ''))
}

function samePercent(answers: string[], input: string, task: string) {
  const given = percentDigits(input)
  if (!given) return false
  const forms = answers.map(numericText)
  const keys = forms
    .filter((form) => !listAlias(form, forms))
    .map(percentDigits)
    .filter((key) => key !== undefined)
  if (keys.includes(given)) return true
  if (groupedInPrompt(given, task)) return false
  return keys.some((key) =>
    !(GROUPED.test(key) && keys.includes(joined(key))) &&
    key.replace(',', '.') === given.replace(',', '.'),
  )
}

// "29 Sekunden" says the same as "29 s". The number and the unit must both agree. A word without
// an entry in the lists above counts as a unit only if the answer puts a space before it.
function sameQuantity(answers: string[], input: string, task: string) {
  const unitOf = (unit: string) =>
    measure(unit) ?? SYMBOLS.find((names) => names.includes(unit))?.[0]
  const { number, unit = '' } = amount(input) ?? {}
  const given = unitOf(unit)
  if (!number || given === '%') return false
  const numbers = answers.map(amount).flatMap((own, i) => {
    if (!own) return []
    const same = given
      ? unitOf(own.unit) === given
      : own.unit === unit && /^[+\-−–]?[\d.,/ ]*\d [\p{L}°][^\s\d]*$/u.test(answers[i]!.trim())
    return same ? own.number : []
  })
  return meaning(numbers, task)(number)
}

// The screens of a lesson, the final check and the daily review all judge a typed answer here.
export function acceptsAnswer(
  { answers = [], task = '', literal }: { answers?: string[]; task?: string; literal?: boolean },
  input: string,
): boolean {
  if (!input.trim()) return false
  if (literal || codeWidth(answers)) {
    if (answers.some((code) => input.trim() === code.trim())) return true

    // Each zero of a code counts. Ordinary numbers beside a code keep their usual spellings.
    const others = answers.filter((answer) => !codeWidth([answer]))
    return !literal && others.length > 0 && !/^[+-]?0\d/.test(plain(input)) &&
      acceptsAnswer({ answers: others, task }, input)
  }
  const letters = (text: string) => text.replace(/[^\p{L}]/gu, '')
  if (CALL.test(answers[0] ?? '') && !answers.some((code) => letters(code) === letters(input)))
    return false
  const accepts = meaning(answers, task)
  const same = (text: string, question?: string) =>
    accepts(text, question) || samePercent(answers, text, task) || sameQuantity(answers, text, task)
  if (same(input, task)) return true
  const inner = bare(task, input, answers)
  return inner !== undefined && same(inner)
}

export const acceptsText = (answers: string[], input: string, task = '') =>
  acceptsAnswer({ answers, task }, input)

// Form hints are shown only for exactly equal values. Keep both sides as ratios.
function numberIn(text: string) {
  if (text.length > 256) return
  const [, sign, number, percent, whole, top, bottom] =
    /^([+-]?)(?:(\d+(?:[.,]\d+)?|[.,]\d+)( ?%)?|(?:(\d+) )?(\d+)\/(\d+))$/.exec(text) ?? []
  if (!number && !bottom) return
  const decimals = number?.split(/[.,]/)[1]?.length ?? 0
  const parts = BigInt(bottom ?? 1)
  if (!parts) return
  const numerator = number
    ? BigInt(number.replace(/[.,]/, ''))
    : BigInt(whole ?? 0) * parts + BigInt(top!)
  const denominator = number ? 10n ** BigInt(decimals + (percent ? 2 : 0)) : parts
  const form = number ? (percent ? 'percent' : decimals ? 'decimal' : 'whole') : whole ? 'mixed' : 'fraction'
  return { top: sign === '-' ? -numerator : numerator, denominator, form, parts } as const
}

export function wantedForm(
  { answers = [], task = '' }: { answers?: string[]; task?: string },
  input: string,
) {
  if (codeWidth(answers)) return
  if (DIGITS.test(task) && acceptsAnswer({ answers }, input)) return 'digits'
  const typed = bare(task, input) ?? plain(input)

  if (thousands(typed, task)) return
  const goal = numberIn(plain(answers[0] ?? ''))
  const given = numberIn(typed)
  if (!goal || !given || goal.top * given.denominator !== given.top * goal.denominator) return
  if (/[.,]\d*0$/.test(plain(answers[0]!))) return
  if (goal.form !== given.form)
    return goal.form === 'fraction' && goal.top % goal.denominator === 0n ? undefined : goal.form
  return given.parts > goal.parts ? 'smaller' : undefined
}

export function shownAnswer(answers: string[], task = '', literal = false) {
  const [first = ''] = answers
  if (!isGerman() || literal || !/^[-−+]?\d*\.\d+$/.test(first)) return first
  const comma = first.replace('.', ',')
  if (answers.includes(comma)) return comma
  const code = first.endsWith('.0') || /`|\bfloat\b|\bPython\b/.test(task)
  return code || answers.includes(joined(first)) ? first : comma
}

export function misspelled(answers: string[], input: string) {
  const given = plain(input)
  return answers.map(plain).some((word) => {
    if (word.length < 5 || !/^[\p{L} -]+$/u.test(word) || word === given) return false
    const [long, short] = [Math.max(word.length, given.length), Math.min(word.length, given.length)]
    let start = 0
    while (start < short && word[start] === given[start]) start++
    let end = 0
    while (end < short - start && word[word.length - 1 - end] === given[given.length - 1 - end])
      end++
    return long - start - end === 1
  })
}

export function canType(answer: string) {
  const plain = answer
    .trim()
    .replace(/^\$|\$$/g, '')
    .replace(/\.$/, '')
    .trim()
  return /^(?:[+−-]?\d+(?:[.,/]\d+)?|\p{L}{2,24}|[^\s\\]{1,2})$/u.test(plain) && plain
}
