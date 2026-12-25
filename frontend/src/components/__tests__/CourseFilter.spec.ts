import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import CourseFilter from '../CourseFilter.vue'

const button = (matches: number, allOpen = false) => {
  const wrapper = mount(CourseFilter, {
    props: { modelValue: '', mode: 'lessons', matches, allOpen },
  })
  return wrapper.find('button')
}

describe('the filter above the topics of a course', () => {
  it('opens a short list with one button', () => {
    expect(button(40).text()).toBe('Expand all')
    expect(button(12, true).text()).toBe('Collapse all')
  })

  it('leaves out the button when nobody could read all topics at once', () => {
    // On a phone 240 open topics froze the page for 14 seconds.
    expect(button(240).exists()).toBe(false)
    expect(button(0).exists()).toBe(false)
  })
})
