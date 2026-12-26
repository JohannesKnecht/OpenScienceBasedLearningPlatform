import { describe, expect, it } from 'vitest'
import { acceptsAnswer, wantedForm } from '../answers'

const accepts = (input: string, answer: string, task = '') =>
  acceptsAnswer({ answers: [answer], task }, input)
const form = (input: string, answer: string, task = '') =>
  wantedForm({ answers: [answer], task }, input)

describe('the way to write a number', () => {
  it('keeps every position in a digit string with a leading zero', () => {
    const task = 'Enter exactly five binary digits.'
    expect(accepts(' 01100 ', '01100', task)).toBe(true)
    for (const input of ['1100', '001100', '+01100', '01100.', '1100.0', '1,100', '1100 digits'])
      expect(accepts(input, '01100', task)).toBe(false)
    expect(accepts('1', '01')).toBe(false)
    expect(accepts('one', '01')).toBe(false)
    expect(accepts('0', '0000')).toBe(false)
    expect(accepts('200', '0200', 'Enter four hexadecimal digits.')).toBe(false)
    expect(form('1100.0', '01100', task)).toBeUndefined()
    expect(accepts('0,05', '0.05')).toBe(true)
    expect(accepts('0012', '12', 'How many buses?')).toBe(true)
  })

  it('accepts a grouped code only when the author supplied that spelling', () => {
    const task = 'Enter the nine bits.'
    const answers = ['011000101', '011 000 101']
    expect(acceptsAnswer({ answers, task }, '011 000 101')).toBe(true)
    expect(acceptsAnswer({ answers, task }, '011000101')).toBe(true)
    expect(acceptsAnswer({ answers, task }, '11000101')).toBe(false)
    expect(accepts('011 000 101', answers[0]!, task)).toBe(false)
  })

  it('reads fractions with spaces, with a unit and as one sign', () => {
    const task = 'How many cm are left?'
    const same = ['3/4', '3 / 4', '3⁄4', '¾', ' ¾ ', '3/4 cm', '¾ cm']
    expect(same.filter((input) => !accepts(input, '3/4', task))).toEqual([])
    const mixed = ['2 1/2', '2½', '2 ½', '2 1 / 2']
    expect(mixed.filter((input) => !accepts(input, '2 1/2'))).toEqual([])
    expect(accepts('1/2', '2 1/2')).toBe(false)
    expect(accepts('3/4 kg', '3/4', task)).toBe(false)
  })

  it('knows the number behind another form and names the form that is needed', () => {
    expect(['1/5', '2/10', '20 %', '20%'].map((input) => form(input, '0.2'))).toEqual(
      Array(4).fill('decimal'),
    )
    expect(['0.75', '0,75', '75 %'].map((input) => form(input, '3/4'))).toEqual(
      Array(3).fill('fraction'),
    )
    expect(['3/2', '1.5'].map((input) => form(input, '1 1/2'))).toEqual(Array(2).fill('mixed'))
    expect(form('8/2', '4')).toBe('whole')
    expect(form('1/4', '25 %')).toBe('percent')
    expect(form('-1/2', '−0.5')).toBe('decimal')
    expect(form('x = 1/2', '0.5', 'What is $x$?')).toBe('decimal')
    expect(form('6/8', '3/4')).toBe('smaller')
  })

  it('says nothing about a wrong number or where the form itself is the answer', () => {
    expect(form('1/4', '0.2')).toBeUndefined()
    expect(form('-1/5', '0.2')).toBeUndefined()
    expect(form('0.33', '1/3')).toBeUndefined()
    expect(form('1/0', '0.2')).toBeUndefined()
    expect(form('fifth', '0.2')).toBeUndefined()
    // Three quarters had to become eighths.
    expect(form('3/4', '6/8')).toBeUndefined()
    // A program shows 3.0, and a division has to be written and not worked out.
    expect(form('3', '3.0')).toBeUndefined()
    expect(form('9', '18 / 2')).toBeUndefined()
  })
})
