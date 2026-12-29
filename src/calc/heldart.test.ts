import { describe, expect, it } from 'vitest'
import { fitArt } from './heldart'

const card = (height: number, width = 370) => ({ width, height })

describe('fitArt', () => {
  it('fits the card at first', () => {
    expect(fitArt(null, card(400))).toEqual({ fit: card(400), ease: false })
  })

  it('stays as it was when the card gets a little shorter, and when that is undone', () => {
    const { fit } = fitArt(card(400), card(370))
    expect(fit).toEqual(card(400))
    expect(fitArt(fit, card(400))).toEqual({ fit: card(400), ease: false })
  })

  it('grows with the card at once', () => {
    expect(fitArt(card(400), card(430))).toEqual({ fit: card(430), ease: false })
  })

  it('catches up smoothly when small steps add up to more than a quarter', () => {
    let fit = card(400)
    for (const h of [370, 340, 300]) fit = fitArt(fit, card(h)).fit
    expect(fit).toEqual(card(400))
    expect(fitArt(fit, card(299))).toEqual({ fit: card(299), ease: true })
  })

  it('fits again at once when the width changes', () => {
    expect(fitArt(card(400), card(380, 340))).toEqual({ fit: card(380, 340), ease: false })
    expect(fitArt(card(400), card(380, 369.5)).fit).toEqual(card(400))
  })
})
