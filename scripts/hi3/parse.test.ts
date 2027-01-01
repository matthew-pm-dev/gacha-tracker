import { describe, expect, it } from 'vitest'
import {
  applyOfficial,
  applyOfficialEnds,
  artItems,
  artJob,
  debutPost,
  findGear,
  frenchSuit,
  gearFromItems,
  gearFromPost,
  learnChinese,
  mergeGear,
  nearestDate,
  officialBanners,
  officialEnds,
  parseArticle,
  parseChinaPost,
  parseItem,
  replacePatch,
  toBanners,
  type Banner,
  type Gear,
  type Names,
  type Post,
} from './parse.ts'

// A made-up patch, written like the articles.
const h = (t: string) => `<h3 class="x">${t}</h3><figure><img src="x.png"/></figure>`
const p = (...lines: string[]) => `<p><strong><a href="#">${lines.join('</a></strong><br>')}</p>`
const html = [
  p('La Version 9.2 Un titre devrait donc débuter le Jeudi 24 Décembre 2026 sur le Serveur Europe. Elle prendra fin le Jeudi 25 février 2027.'),
  h('Ravitaillement d&rsquo;armure de combat'),
  p('Anna (MECA &#8211; Chevalière d’essai)', 'Les 10 premières caisses bénéficieront de 50% de réduction !', 'De la mise à jour vers la Version 9.2 au V 05/02 à 12H00'),
  p('Berta – BIO, Inconnue', 'Du V 05/02 à 12H00 au J 25/02 à 04H00'),
  h('Ravitaillement d’équipement'),
  p('Arme Lame & Set de stigmates Un pour Anna (MECA – Chevalière d’essai)', 'Du V 01/01 à 12H00 au V 05/02 à 12H00'),
  p('Arme Clé Divine Neuve & Set de stigmates Deux pour Anna (MECA – Chevalière d’essai)', 'Du J 08/01 à 12H00 au V 05/02 à 12H00'),
  h('Ravitaillement d’anniversaire : Armure & Équipement'),
  p('Du L 04/01 à 12H00 au V 08/01 à 12H00', 'Anna'),
  h('Ravitaillement d’ascension'),
  p('Anna (MECA – Chevalière d’essai)', 'Du V 15/01 à 12H00 au J 25/02 à 04H00'),
  p('Arme Lame & Set de stigmates Un pour Anna (MECA – Chevalière d’essai)', 'Du V 15/01 à 12H00 au bientôt 25/02'),
  h('Ravitaillement d’Op. astral'),
  p('Youyun', 'De la mise à jour vers la Version 9.2 au V 05/02 à 12H00'),
  h('Ravitaillement de tenue'),
  p('Une tenue', 'Du V 01/01 à 12H00 au V 05/02 à 12H00'),
  h('Battle Pass'),
].join('\n')

const gear: Gear[] = [
  { suit: 'Test Knight: Dawn', version: '8.0', weapon: 'First Blade', stigmata: ['A (T)', 'A (M)', 'A (B)'], source: 'wiki' },
  { suit: 'Test Knight: Dawn', version: '9.2', weapon: 'New Key', stigmata: ['B (T)'], source: 'wiki' },
]

const banner = (type: string, start: string, end: string, name: string): Banner => [type, start, end, [name], [], '']

describe('the French article', () => {
  it('reads the patch and its supplies across the new year; an end at 4:00 is the day before', () => {
    const a = parseArticle(html, '2026-12-24')
    expect([a.start, a.end]).toEqual(['2026-12-24', '2027-02-24'])
    expect(a.supplies.map((s) => [s.type, s.title.split(' ')[0], s.start, s.end, !!s.doubt])).toEqual([
      ['battlesuit', 'Anna', '2026-12-24', '2027-02-05', false],
      ['battlesuit', 'Berta', '2027-02-05', '2027-02-24', false],
      ['equipment', 'Arme', '2027-01-01', '2027-02-05', false],
      ['equipment', 'Arme', '2027-01-08', '2027-02-05', true], // the 8th is a Friday, not a Thursday
      ['ascension', 'Anna', '2027-01-15', '2027-02-24', false],
      ['astralop', 'Youyun', '2026-12-24', '2027-02-05', false],
    ])
    expect(a.skipped).toHaveLength(2)
    // A patch's first ones open after its maintenance, and the article doesn't say when that is.
    expect(a.supplies[0].times).toEqual(['', '2027-02-05T17:00:00Z'])
    expect(a.supplies[1].times[1]).toBe('2027-02-25T09:00:00Z')
    expect(a.skipped[0]).toContain('anniversaire')
    expect(a.skipped[1]).toContain("can't read the dates")
  })

  it('takes the start of a patch that isn’t out from the text, if it fits', () => {
    expect(parseArticle(html, { after: '2026-12-01', before: '2027-01-20' }).start).toBe('2026-12-24')
    expect(() => parseArticle(html, { after: '2027-01-01', before: '2027-02-20' })).toThrow("doesn't say when")
    expect(() => parseArticle('<p>Bonjour</p>', '2026-12-24')).toThrow('No supplies')
  })

  it('turns them into banners and lists the ones it can’t place', () => {
    const { banners, skipped } = toBanners(parseArticle(html, '2026-12-24').supplies, '9.2', {
      names: { 'Test Knight: Dawn': { fr: ["Chevalière d'essai"] } },
      titles: [],
      battlesuits: ['Test Knight: Dawn'],
      astralops: ['Vita', 'Bailu Youyun'],
      gear,
    })
    expect(banners.map((b) => [b[0], b[3][0], b[4].length])).toEqual([
      ['battlesuit', 'Test Knight: Dawn', 0],
      ['equipment', 'First Blade', 3],
      ['equipment', 'New Key', 1],
      ['ascension', 'Test Knight: Dawn', 0],
      ['astralop', 'Bailu Youyun', 0],
    ])
    expect(skipped).toHaveLength(1)
    expect(skipped[0]).toContain('unknown battlesuit')
  })
})

describe('names in other languages', () => {
  const titles = [
    { en: "Test Knight: Dawn's Outfit Coming Soon", fr: "Tenue pour Chevalière d'essai", zh: '「裙子」' },
    { en: 'New S-Rank Battlesuit "Test Knight: Dawn" Debuts!', fr: "La nouvelle armure de combat Chevalière d'essai pour Anna fait ses débuts !", zh: '全新S级角色安娜「试验「黎明」」登场' },
    { en: 'New AstralOp Vita coming soon!', fr: '', zh: '全新协同者「薇塔」即将登场' },
  ]
  it('come from HoYo’s own titles and are remembered', () => {
    const names: Names = {}
    expect(frenchSuit('Anna (MECA – Chevalière d’essai)', names, titles, ['Test Knight: Dawn'])).toBe('Test Knight: Dawn')
    expect(frenchSuit('Anna (MECA – Autre)', names, titles, ['Test Knight: Dawn'])).toBeUndefined()
    learnChinese(titles, names, ['Test Knight: Dawn'], ['Vita'])
    learnChinese(titles, names, ['Test Knight: Dawn'], ['Vita'])
    expect(names).toEqual({ 'Test Knight: Dawn': { fr: ['Chevalière d’essai'], zh: ['试验「黎明」'] }, Vita: { zh: ['薇塔'] } })
  })
})

describe('HoYo’s Chinese posts', () => {
  it('gives our dates, four weeks later, from the supply’s own line only', () => {
    const text = '「试验」跃升补给限时开启！\n>>开放时间\n12月18日12:00~1月28日04:00\n>>补给规则\n礼包 12月1日12:00~12月2日12:00'
    expect(parseChinaPost('【补给】跃升补给丨试验', text, '2026-12-16')).toEqual([{ type: 'ascension', zh: '试验', start: '2027-01-15', end: '2027-02-24' }])
    const picture = '「试验」的推荐搭配：神之键「钥」\n>>补给信息\n>>补给规则\n礼包\n12月1日12:00~12月2日12:00'
    expect(parseChinaPost('【补给】装备补给丨钥', picture, '2026-12-16')).toEqual([{ type: 'equipment', zh: '试验', divineKey: true }])
    expect(parseChinaPost('【补给】服装补给', text, '2026-12-16')).toEqual([])
    expect(parseChinaPost('【补给】庆典角色补给丨试验', text, '2026-12-16')).toEqual([])
  })

  it('reads AstralOps taking turns', () => {
    const text = '轮替时间如下：\n甲：9.2版本更新后~12月5日12:00\n乙：12月5日12:00~12月11日12:00\n>>补给规则'
    expect(parseChinaPost('【补给】协同者补给丨限时轮替开启', text, '2026-11-24')).toEqual([
      { type: 'astralop', zh: '甲', start: '9.2', end: '2027-01-02' },
      { type: 'astralop', zh: '乙', start: '2027-01-02', end: '2027-01-08' },
    ])
  })

  it('become banners of the patch they fall in; unknown names are listed', () => {
    const known = { names: { 'Test Knight: Dawn': { zh: ['试验'] } }, titles: [], battlesuits: [], astralops: [], gear }
    const posts = [
      { type: 'equipment', zh: '试验', divineKey: true as const, start: '9.2', end: '2027-01-08' },
      { type: 'battlesuit', zh: '试验', start: '9.1', end: '2026-11-08' },
      { type: 'battlesuit', zh: '谁', start: '2027-01-01', end: '2027-01-08' },
      { type: 'battlesuit', zh: '试验' },
    ]
    const r = officialBanners(posts, '9.2', { start: '2026-12-24', end: '2027-02-24' }, known)
    expect(r).toEqual({ banners: [{ type: 'equipment', name: 'New Key', start: '2026-12-24', end: '2027-01-08', minor: ['B (T)'] }], unknown: ['谁'] })
  })

  it('win over the article, and add what it left out', () => {
    const found = [banner('battlesuit', '2026-12-24', '2027-02-05', 'A'), banner('battlesuit', '2026-12-24', '2027-02-05', 'B')]
    const r = applyOfficial(found, [
      { type: 'battlesuit', name: 'A', start: '2026-12-24', end: '2027-01-08', minor: [] },
      { type: 'battlesuit', name: 'B', start: '2026-12-24', end: '2027-02-05', minor: [] },
      { type: 'astralop', name: 'C', start: '2027-01-08', end: '2027-01-15', minor: [] },
    ])
    expect(r.banners.map((b) => [b[3][0], b[2]])).toEqual([['A', '2027-01-08'], ['B', '2027-02-05'], ['C', '2027-01-15']])
    expect(r.changed).toHaveLength(2)
    expect(r.confirmed).toHaveLength(3)
  })

  it('are left out when most dates differ: then the four weeks are off', () => {
    const found = ['A', 'B', 'C'].map((n) => banner('battlesuit', '2026-12-24', '2027-02-05', n))
    const r = applyOfficial(found, ['A', 'B', 'C'].map((name) => ({ type: 'battlesuit', name, start: '2026-12-31', end: '2027-02-12', minor: [] })))
    expect(r.banners).toEqual(found)
    expect(r.changed).toHaveLength(1)
  })
})

describe('updating a patch', () => {
  it('keeps the first day of a running banner and never drops one that ran', () => {
    const old = [banner('battlesuit', '2026-12-24', '2027-01-08', 'A'), banner('battlesuit', '2026-12-25', '2027-01-08', 'Gone'), banner('battlesuit', '2027-01-08', '2027-01-15', 'Later')]
    const found = [banner('battlesuit', '2026-12-26', '2027-01-09', 'A'), banner('battlesuit', '2027-01-20', '2027-01-27', 'Later')]
    const { banners, notes } = replacePatch(old, found, '2027-01-01')
    expect(banners.map((b) => b.slice(1, 4))).toEqual([
      ['2026-12-24', '2027-01-09', ['A']],
      ['2027-01-20', '2027-01-27', ['Later']],
      ['2026-12-25', '2027-01-08', ['Gone']],
    ])
    expect(notes).toHaveLength(2)
  })
})

describe('a battlesuit’s equipment', () => {
  it('is its debut set, or its newest Divine Key out by then', () => {
    expect(findGear('Test Knight: Dawn', false, '9.2', gear)?.weapon).toBe('First Blade')
    expect(findGear('Test Knight: Dawn', true, '9.2', gear)?.weapon).toBe('New Key')
    expect(findGear('Test Knight: Dawn', true, '9.1', gear)?.weapon).toBe('First Blade')
    expect(findGear('Somebody', true, '9.2', gear)).toBeUndefined()
  })

  it('matches wiki weapon and stigmata pages by the battlesuit they name', () => {
    const page = (kind: string, rest: string) => `{{${kind} Entry\n|rarity = 4\n|version = 9.0\n|obtainSupply = yes\n${rest}`
    const weapon = parseItem('Key', page('Weapon', '|name = Key\n|s1_effect = When equipped by [[Test Knight: Dawn]], more DMG.'))!
    const set = parseItem('Sage', page('Stigmata', '|slotT = Sage (T)<!-- name -->\n|slotM = Sage (M)\n|slotB = Sage (B)\n|slotT_effect = [[Test Knight: Dawn]] equip bonus: more'))!
    expect(gearFromItems([weapon, set])).toEqual([
      { suit: 'Test Knight: Dawn', version: '9.0', weapon: 'Key', stigmata: ['Sage (T)', 'Sage (M)', 'Sage (B)'], source: 'wiki' },
    ])
    expect(parseItem('Other', 'Just a page')).toBeNull()
  })

  it('uses HoYo’s post until the wiki has it, and never overwrites names set by hand with it', () => {
    const post = `After the v9.3 update, the Divine Key "Some Key" and the "Some Song" stigma set will be available in Equipment Supply.\nWhen equipped by Test Knight: Dawn, it does things.`
    const g = gearFromPost(post, ['Other Suit', 'Test Knight: Dawn'])!
    expect(g).toMatchObject({ suit: 'Test Knight: Dawn', version: '9.3', weapon: 'Some Key', source: 'hoyolab' })
    expect(g.stigmata[0]).toBe('Some Song (T)')
    const byHand: Gear = { ...g, stigmata: ['Real Name (T)'], source: 'user' }
    expect(mergeGear([byHand], [g])).toEqual([byHand])
    const wiki: Gear = { ...g, stigmata: ['Wiki Name (T)'], source: 'wiki' }
    expect(mergeGear([byHand], [wiki])).toEqual([wiki])
  })
})

describe('end dates from HoYo', () => {
  it('win over the calendar for supplies from the first day', () => {
    const text = 'After the v9.2 update and until 12:00, FEB 5, 2027, you are guaranteed to get the S-rank AstralOp Vita within 60 AstralOp Supply drops.'
    const ends = officialEnds(text, '9.2', '2026-12-24')
    expect(ends.map((e) => e.end)).toEqual(['2027-02-05'])
    const vita = (start: string, end: string): Banner => ['astralop', start, end, ['Vita'], [], '']
    const { banners, changed } = applyOfficialEnds([vita('2026-12-24', '2027-01-29'), vita('2027-02-10', '2027-02-20')], ends, '2026-12-24')
    expect(banners.map((b) => b[2])).toEqual(['2027-02-05', '2027-02-20'])
    expect(banners[0][7]).toEqual(['', '2027-02-05T17:00:00Z'])
    expect(changed).toHaveLength(1)
    expect(officialEnds(text, '9.1', '2026-10-22')).toEqual([])
  })

  it('picks the year nearest to the patch', () => {
    expect(nearestDate('FEB', 5, '2026-12-24')).toBe('2027-02-05')
    expect(nearestDate('Dec', 30, '2027-01-02')).toBe('2026-12-30')
  })
})

describe('banner art', () => {
  const image = (url: string, width = 800, height = 400) => ({ url, width, height })
  const post = (subject: string, date: string, images = [image('title'), image('alone'), image('fight'), image('gear')]): Post => ({ subject, date, images })

  it('needs one picture per item, however often it comes back', () => {
    const b = (type: string, name: string): Banner => [type, '2030-01-01', '2030-01-20', [name], [], '']
    expect(artItems([b('battlesuit', 'Test: Knight'), b('ascension', 'Test: Knight'), b('armament', 'Blade'), b('astralop', 'Vita')])).toEqual([
      { name: 'Test: Knight', kind: 'battlesuit' },
      { name: 'Blade', kind: 'weapon' },
      { name: 'Vita', kind: 'astralop' },
    ])
  })

  it("finds the debut post, not an outfit's or another item's", () => {
    const first = post('New S-rank Battlesuit "Test: Knight" debuts!', '2030-01-01')
    const posts = [
      post('S-rank battlesuit Test: Knight debuts again!', '2031-01-01'),
      first,
      post("Battlesuit Test: Knight's Outfit Coming Soon", '2029-12-01'),
      post('v1.0 Update Announcement', '2029-11-01'),
    ]
    expect(debutPost('Test: Knight', 'battlesuit', posts)).toBe(first)
    expect(debutPost('Test: Knight', 'astralop', posts)).toBeUndefined()
  })

  it('shows a weapon from its panel, or its wiki icon', () => {
    const blade = { name: 'Blade: One', kind: 'weapon' } as const
    expect(artJob(blade, post('x', '2030-01-01'))).toMatchObject({ file: 'blade-one', pictures: [{ url: 'gear', box: 'panel' }, { title: 'Blade One (5) (Icon).png' }] })
    expect(artJob(blade, undefined, ['Some: Song (T)']).pictures).toMatchObject([{ stigmata: ['Some Song (T)'] }])
  })

  it('leaves out pictures with another shape', () => {
    const knight = { name: 'Test: Knight', kind: 'battlesuit' } as const
    expect(artJob(knight, post('x', '2030-01-01')).pictures.map((p) => p.url ?? p.title)).toEqual(['alone', 'Test Knight.png'])
    expect(artJob(knight, post('x', '2030-01-01', [image('title'), image('collage', 800, 600)])).pictures.map((p) => p.url ?? p.title)).toEqual(['Test Knight.png'])
    expect(artJob({ name: 'Vita', kind: 'astralop' }, undefined).pictures.map((p) => p.title)).toEqual(['Vita (AstralOp).png', 'Vita.png'])
  })
})
