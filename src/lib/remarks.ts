import { codeWidth, misspelled, otherUnit, wantedForm } from './answers'
import { t } from './language'

export function remark(answers: string[], input: string, task = '') {
  if (misspelled(answers, input)) return t('Almost. Look at the spelling.')
  if (otherUnit(answers, input, task))
    return t('The number is right. Look at what you wrote next to it.')
  const form = wantedForm({ answers, task }, input)
  if (!form) return
  const ways = {
    whole: t('as a whole number'),
    decimal: t('with a decimal point'),
    percent: t('with a percent sign'),
    fraction: t('as a fraction'),
    mixed: t('as a whole number with a fraction'),
    digits: t('in digits'),
    smaller: t('with smaller numbers'),
  }
  return t('The number is right. Write it {way}.', { way: ways[form] })
}

export function widthHint(answers: string[], input: string) {
  const n = codeWidth(answers)
  const digits = input.trim().replace(/ /g, '')
  if (n && /^\d+$/.test(digits) && digits.length !== n)
    return t('Keep all {n} digits. A zero at the start takes a place too.', { n })
}
