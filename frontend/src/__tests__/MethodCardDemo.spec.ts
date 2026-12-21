import { mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import MethodCardDemo from '../components/MethodCardDemo.vue'
import { ratingLabels } from '../lib/flashcardEngine'

it('advances four simulated reviews, then resets without writing to learning storage', async () => {
  const write = vi.spyOn(Storage.prototype, 'setItem')
  const view = mount(MethodCardDemo)
  const delays: string[] = []
  try {
    expect(view.find('.card-back').exists()).toBe(false)
    for (const [index, rating] of ['good', 'easy', 'hard', 'again'].entries()) {
      await view.get('.reveal-button').trigger('click')
      expect(view.get('.card-back').text()).toContain('The value just before the change.')
      const buttons = view.findAll('.rating-buttons button')
      const button = buttons.find((b) => b.text().toLowerCase().startsWith(rating))!
      const delay = button.get('span').text()
      delays.push(delay)
      await button.trigger('click')
      expect(view.get('.outcome').text()).toContain('Next review in ' + delay)
      expect(view.findAll('li')).toHaveLength(index + 1)
      expect(view.find('.card-back').exists()).toBe(false)
    }
    expect(delays[0]).toBe(ratingLabels({}, 'method-example', Date.now()).good)
    expect(view.find('.reveal-button').exists()).toBe(false)
    await view.get('.caption button').trigger('click')
    expect(view.find('.outcome').exists()).toBe(false)
    expect(view.find('.reveal-button').exists()).toBe(true)
    expect(write).not.toHaveBeenCalled()
  } finally {
    view.unmount()
    write.mockRestore()
  }
})
