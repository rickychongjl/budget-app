import { describe, expect, test } from 'vitest'
import { CATEGORY_ICONS } from '../../ui/categoryIcons'
import { STARTERS, startersFor } from '../categories/starters'
import { availableSteps, historyFor, resolveStep, stepCaption } from './steps'

const fresh = { needsProfile: true, profileSaved: false, hasDraft: false }

describe('onboarding steps', () => {
  test('a new account is asked about itself first, and only the start is open until the draft exists', () => {
    expect(availableSteps(fresh)).toEqual(['about', 'start'])
    expect(resolveStep(null, fresh)).toBe('about')
    expect(resolveStep('categories', fresh)).toBe('about')
    expect(resolveStep('start', fresh)).toBe('start')
  })

  test('with a draft, a visit opens on the categories, with the start behind it', () => {
    const draft = { needsProfile: false, profileSaved: false, hasDraft: true }
    expect(resolveStep(null, draft)).toBe('categories')
    expect(resolveStep('about', draft)).toBe('categories')
    expect(resolveStep('confirm', draft)).toBe('confirm')
    expect(historyFor('categories')).toEqual(['start', 'categories'])
    expect(historyFor('about')).toEqual(['about'])
  })

  test('only the three numbered steps are counted', () => {
    expect(stepCaption('about')).toBe('Before you start')
    expect(stepCaption('start')).toBe('Step 1 of 3')
    expect(stepCaption('confirm')).toBe('Step 3 of 3')
  })
})

describe('starter categories', () => {
  test('leaves out the ones the cycle already has, ignoring case', () => {
    expect(startersFor([' groceries ', 'Rent']).map((starter) => starter.name)).not.toContain('Groceries')
    expect(startersFor([])).toHaveLength(STARTERS.length)
  })

  test('every icon is one the picker offers', () => {
    for (const starter of STARTERS) expect(CATEGORY_ICONS[starter.icon]).toBeDefined()
  })
})
