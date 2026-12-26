/** Compare what the learner typed with the accepted answers. Only the matter counts, not the way to write it. */
const NUMBERS = [
  'zero one two three four five six seven eight nine ten eleven twelve',
  'null eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf',
  // How often something happens is a number too.
  'never once twice',
  'nie einmal zweimal dreimal viermal fünfmal sechsmal',
].map((line) => line.split(' '))
const NUMBER = /^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/
/** Digits in groups of three, such as 10,000 or 1.365. With one sign between them it can be a decimal number too. */
const GROUPED = /^[+-]?[1-9]\d{0,2}([., '’])\d{3}(?:\1\d{3})*$/

function plain(text: string) {
  return (
    text
      .trim()
      .toLowerCase()
      .replace(/[−–]/g, '-')
      // Some keyboards offer ½ as one sign.
      .replace(/(\d)(?=[¼-¾⅐-⅞])/g, '$1 ')
      .replace(/[¼-¾⅐-⅞]/g, (sign) => sign.normalize('NFKC'))
      .replace(/(\d) ?[/⁄] ?(?=\d)/g, '$1/')
      .replace(/\s+/g, ' ')
      .replace(/^([+-]) /, '$1')
      .replace(/^(?:an?|the|der|die|das|den|ein|eine|einen) (?=\p{L}{2})/u, '')
      .replace(/(?<=[\p{L}\d])[.!]$/u, '')
  )
}

const joined = (groups: string) => groups.replace(/[^\d-]/g, '')

/**
 * Compare finite decimals without parsing code, dropping units or rounding long integers. Only a question that asks how many
 * makes “none” a number. `exact` keeps the zeros at the end, because a program that shows 3.0 does not show 3.
 */
function normal(text: string, question = '', exact = false) {
  const value = plain(text)
  const word = NUMBERS.map((row) => row.indexOf(value)).find((n) => n >= 0)
  if (word !== undefined) return String(word)
  if (/^(none|no|keine[rs]?|keins)$/.test(value) && /\b(how many|wie viele)\b/i.test(question))
    return '0'
  if (!NUMBER.test(value)) return value
  const [whole, fraction] = value.replace(/^[+-]/, '').split(/[.,]/)
  const integer = whole?.replace(/^0+/, '') || '0'
  const decimal = exact ? fraction : fraction?.replace(/0+$/, '')
  const sign = value.startsWith('-') && (integer !== '0' || decimal) ? '-' : ''
  return sign + integer + (decimal ? '.' + decimal : '')
}

/** The accepted answers, and what a reply has to be read as. The forms of one list explain each other. */
function meaning(answers: string[], task: string) {
  const forms = answers.map(plain)
  const has = (form: string) => forms.includes(form)
  // Two numbers such as `84,80` stand in the list as `84, 80` too.
  const single = forms.filter((form) => !has(form.replace(/,/g, ', ')) || !form.includes(','))
  // `10,000` is no 10. But beside `34` the form `34.000` only has more decimals.
  const large = (form: string) =>
    GROUPED.test(form) &&
    (has(joined(form)) ||
      /\d\D\d+\D/.test(form) ||
      (/\D000$/.test(form) && !has(form.slice(0, -4))))
  const decimals = single.filter((form) => NUMBER.test(form) && !large(form))
  const exact = decimals.length > 0 && decimals.every((form) => /[.,]\d*0$/.test(form))
  const values = single.map((form) => (large(form) ? joined(form) : normal(form, task, exact)))
  return (text: string, question = '') => {
    const value = plain(text)
    const groups = GROUPED.test(value)
    return (
      has(value) ||
      (groups && values.includes(joined(value))) ||
      (!(groups && value.endsWith(',000')) && values.includes(normal(value, question, exact)))
    )
  }
}

/** Whether the question itself uses this name or unit. A long word may have another ending. */
function named(question: string, name: string) {
  const words = question.toLowerCase().match(/[\p{L}\p{N}]+|[^\p{L}\p{N}\s]/gu) ?? []
  const parts = name.match(/[\p{L}\p{N}]+|[^\p{L}\p{N}\s]/gu) ?? []
  const same = (a: string, b: string) =>
    a === b || (Math.min(a.length, b.length) > 3 && (a.startsWith(b) || b.startsWith(a)))
  return parts.length > 0 && parts.every((part) => words.some((word) => same(word, part)))
}

/** The number in a reply such as `a = 0.5` or `20 pages`, if the question asks for this `a` or for pages. */
function bare(question: string, input: string) {
  const value = plain(input)
  const [, name, result] = /^([\p{L}][\p{L}\p{N}]*) ?= ?(.+)$/u.exec(value) ?? []
  if (name && result) return named(question, name) ? result : undefined
  const [, number, unit] = /^([+-]?[\d., /]*\d) ?([^\d\s.,/].*)$/u.exec(value) ?? []
  return number && unit && named(question, unit) ? number : undefined
}

/**
 * In a code such as 01100, the first zero occupies a position. Only the spellings
 * given by the author count. A single zero, a decimal and an ordinary count stay numbers.
 */
export function codeWidth(answers: string[]) {
  const digits = answers[0]?.trim().replace(/ /g, '')
  return digits && /^0\d+$/.test(digits) ? digits.length : 0
}

/** `task` holds the words of the question. A reply may repeat a name or a unit from it. */
export function acceptsAnswer(
  { answers = [], task = '' }: { answers?: string[]; task?: string },
  input: string,
) {
  if (!input.trim()) return false
  if (codeWidth(answers)) return answers.some((code) => input.trim() === code.trim())
  const accepts = meaning(answers, task)
  if (accepts(input, task)) return true
  const number = bare(task, input)
  return number !== undefined && accepts(number)
}

/** The value of a number, how it is written and into how many parts its whole is divided. */
function numberIn(text: string) {
  const [, sign, number, percent, whole, top, bottom] =
    /^([+-]?)(?:(\d+(?:[.,]\d+)?|[.,]\d+)( ?%)?|(?:(\d+) )?(\d+)\/(\d+))$/.exec(text) ?? []
  if (!number && !Number(bottom)) return
  const size = number
    ? Number(number.replace(',', '.')) / (percent ? 100 : 1)
    : Number(whole ?? 0) + Number(top) / Number(bottom)
  const digits = /[.,]/.test(number ?? '') ? 'decimal' : 'whole'
  const form = number ? (percent ? 'percent' : digits) : whole ? 'mixed' : 'fraction'
  return { value: sign === '-' ? -size : size, form, parts: Number(bottom ?? 1) } as const
}

/**
 * The form that the answer needs, if the learner typed the same number in another one. Somebody who writes 1/5 for 0.2 knows
 * the number. Where a program shows 3.0 or a division has to be written down, the form itself is the answer.
 */
export function wantedForm(
  { answers = [], task = '' }: { answers?: string[]; task?: string },
  input: string,
) {
  if (codeWidth(answers)) return
  const goal = numberIn(plain(answers[0] ?? ''))
  const given = numberIn(plain(input)) ?? numberIn(bare(task, input) ?? '')
  if (!goal || !given || Math.abs(goal.value - given.value) > 1e-12 * Math.abs(goal.value)) return
  if (/[.,]\d*0$/.test(plain(answers[0]!))) return
  if (goal.form !== given.form)
    return goal.form === 'fraction' && Number.isInteger(goal.value) ? undefined : goal.form
  return given.parts > goal.parts ? 'smaller' : undefined
}

/** Whether one letter is missing, wrong or too much in a word. The learner knows the answer then. */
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

/** Whether the answer of a card can be typed without a doubt about its form: a number, a sign or one word. */
export function canType(answer: string) {
  const plain = answer
    .trim()
    .replace(/^\$|\$$/g, '')
    .replace(/\.$/, '')
    .trim()
  return /^(?:[+−-]?\d+(?:[.,/]\d+)?|\p{L}{2,24}|[^\s\\]{1,2})$/u.test(plain) && plain
}
