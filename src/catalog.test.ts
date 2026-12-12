import { describe, expect, it } from 'vitest'
import { fromCatalog, previewCatalog } from './catalog'
import { cases } from './boxes'

const master =
  'ID,Game / content,Platform,Source IDs,Format,Review needed,Original platform\n' +
  'G1,Orbit,Pocket,BOX-A,Physical,Yes,8 Bit\n' +
  'G2,Orbit,Pocket,BOX-A,Physical,Yes,16 Bit\n' +
  'G3,Cloud,PC (Steam),LICENSE,Digital license,No,\n' +
  'G4,Arc,Xbox,ACCOUNT,Account listed,No,'
const boxes =
  'ID,Box title,Platform,Quantity,Visible spine language,Review needed,Photographed platform\n' +
  'BOX-A,"Orbit, Encore",Pocket,2,Swedish,Yes,Pocket 2'
describe('linked CSV catalog', () => {
  it('joins both file orders, distinct versions and multiple copies without extra games', () => {
    for (const pair of [
      [master, boxes],
      [boxes, master],
    ]) {
      const imported = fromCatalog(pair[0], pair[1])
      expect(imported.games).toHaveLength(4)
      expect(imported.copies).toBe(2)
      expect(cases(imported.games).map((x) => x.games.length)).toEqual([2, 2])
      expect(imported.games[0].platform).toBe('Pocket 2')
      expect(imported.games[0].lists).toContain('Check edition')
      expect(imported.games[1].title).toBe('Orbit (16 Bit)')
      expect(imported.games[2].store).toBe('Steam')
      expect(imported.games[3].owned).toBe(false)
    }
  })
  it('rejects bad identifiers, unlinked boxes and invalid quantities before writing', () => {
    expect(() => fromCatalog(master.replace('G2', 'G1'), boxes)).toThrow()
    expect(() => fromCatalog(master, boxes.replace(',2,', ',-1,'))).toThrow()
    expect(() => fromCatalog(master, boxes.replace('BOX-A', 'BOX-B'))).toThrow()
    expect(() => fromCatalog(master, boxes + '\nBOX-B,Test,PC,1,English,No,')).toThrow()
  })
  it('keeps local edits and matching IDs when reimporting', () => {
    const initial = fromCatalog(master, boxes)
    const before = [{ ...initial.games[0], title: 'Edited', review: 'Excellent!' }]
    const merged = previewCatalog(before, initial.games)
    expect(merged.added).toBe(3)
    expect(merged.boxes).toBe(0)
    expect(merged.games[3].review).toBe('Excellent!')
    expect(previewCatalog(merged.games, initial.games).added).toBe(0)
  })
})
