import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import FlashcardsView from '../FlashcardsView.vue'
import { flashcards, readFlashcardSchedule } from '../../lib/flashcards'

describe('FlashcardsView', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('hides the answer until reveal, rates and persists across page opens', async () => {
    const first = flashcards[0]!
    const wrapper = mount(FlashcardsView)
    expect(wrapper.text()).toContain(first.front)
    expect(wrapper.text()).not.toContain(first.back)
    expect(wrapper.find('.rating-buttons').exists()).toBe(false)
    await wrapper.get('.reveal-button').trigger('click')
    expect(wrapper.text()).toContain(first.back)
    await wrapper.get('.rating-buttons .primary').trigger('click')
    expect(wrapper.text()).not.toContain(first.front)
    expect(readFlashcardSchedule()[first.id]?.streak).toBe(1)
    wrapper.unmount()
    const reopened = mount(FlashcardsView)
    expect(reopened.text()).not.toContain(first.front)
    reopened.unmount()
  })

  it('filters the deck and clears a revealed answer when the kind changes', async () => {
    const wrapper = mount(FlashcardsView)
    await wrapper.get('.reveal-button').trigger('click')
    const theorem = wrapper
      .findAll('.card-filters button')
      .find((button) => button.text() === 'Theorem')!
    await theorem.trigger('click')
    expect(theorem.attributes('aria-pressed')).toBe('true')
    expect(wrapper.text()).toContain('3 ready')
    expect(wrapper.text()).toContain(flashcards.find((card) => card.kind === 'theorem')!.front)
    expect(wrapper.find('.card-back').exists()).toBe(false)
    wrapper.unmount()
  })
})
