import { misspelled, wantedForm } from './answers'
import { t } from './language'

/** What to say to somebody who knows the answer but wrote it in a way that is not accepted. It counts as no miss. */
export function remark(answers: string[], input: string, task = '') {
  if (misspelled(answers, input)) return t('Almost. Look at the spelling.')
  const form = wantedForm({ answers, task }, input)
  if (!form) return
  const ways = {
    whole: t('as a whole number'),
    decimal: t('with a decimal point'),
    percent: t('with a percent sign'),
    fraction: t('as a fraction'),
    mixed: t('as a whole number with a fraction'),
    smaller: t('with smaller numbers'),
  }
  return t('The number is right. Write it {way}.', { way: ways[form] })
}
