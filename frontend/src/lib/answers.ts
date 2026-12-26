/** Compare what the learner typed with the accepted answers. Only the matter counts, not the way to write it. */
const NUMBERS = [
  'zero one two three four five six seven eight nine ten eleven twelve',
  'null eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf',
].map((line) => line.split(' '))
const NUMBER = /^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/

function plain(text: string) {
  return text
    .trim()
    .toLowerCase()
    .replace(/[−–]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^([+-]) /, '$1')
    .replace(/^(?:an?|the|der|die|das|den|ein|eine|einen) (?=\p{L}{2})/u, '')
    .replace(/(?<=[\p{L}\d])[.!]$/u, '')
}

/**
 * Compare finite decimals without parsing code, dropping units or rounding long integers. Only a question that asks how many
 * makes “none” a number.
 */
function normal(text: string, question = '') {
  const value = plain(text)
  const word = NUMBERS.map((row) => row.indexOf(value)).find((n) => n >= 0)
  if (word !== undefined) return String(word)
  if (/^(none|no|keine[rs]?|keins)$/.test(value) && /\b(how many|wie viele)\b/i.test(question))
    return '0'
  if (!NUMBER.test(value)) return value
  const [whole, fraction] = value.replace(/^[+-]/, '').split(/[.,]/)
  const integer = whole?.replace(/^0+/, '') || '0'
  const decimal = fraction?.replace(/0+$/, '')
  const sign = value.startsWith('-') && (integer !== '0' || decimal) ? '-' : ''
  return sign + integer + (decimal ? '.' + decimal : '')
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
  const [, number, unit] = /^([+-]?[\d.,]*\d) ?([^\d\s].*)$/u.exec(value) ?? []
  return number && unit && named(question, unit) ? number : undefined
}

/** `task` holds the words of the question. A reply may repeat a name or a unit from it. */
export function acceptsAnswer(
  { answers = [], task = '' }: { answers?: string[]; task?: string },
  input: string,
) {
  if (!input.trim()) return false
  const accepted = answers.map((answer) => normal(answer, task))
  if (accepted.includes(normal(input, task))) return true
  const number = bare(task, input)
  return number !== undefined && accepted.includes(normal(number))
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
