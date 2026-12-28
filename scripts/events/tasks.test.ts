import { describe, expect, it } from 'vitest'
import type { TaskSeries } from '../../src/games/events/types.ts'
import { taskProblems, tasksInNotes, tasksOnWiki, weekOf } from './tasks.ts'

const START = '2030-03-06T11:00:00+08:00' // Tuesday evening on the server
const series: TaskSeries = { name: 'Secret Errand', start: '2030-01-23T11:00:00+08:00', page: 'Errands', parts: [{ name: 'Part I', from: '2030-01-21T04:00:00-05:00', tasks: 6 }] }

describe('tasks in the patch notes', () => {
  it('counts from the Monday of the week the patch opens', () => {
    expect(weekOf(START)).toBe('2030-03-04T04:00:00-05:00')
  })
  it('finds a new part of a known series, once', () => {
    const text = 'VI. System Update "Secret Errand" Update: "Secret Errand: Part II" Complete missions in "Secret Errand: Part II" to obtain rewards including a wind glider and a recipe. Other'
    const found = tasksInNotes([series], text, START)
    expect(found[0].parts[1]).toEqual({ name: 'Part II', from: '2030-03-04T04:00:00-05:00', tasks: 6, guess: true, reward: 'Wind glider and recipe' })
    expect(tasksInNotes(found, text, START)).toEqual(found)
  })
  it('knows a series by its short name too', () => {
    const long = { ...series, name: 'The Hall: Secret Errand', cardName: 'Secret Errand' }
    expect(tasksInNotes([long], 'Adds rewards for Secret Errand: Part II. Other', START)[0].parts).toHaveLength(2)
  })
  it('leaves the list alone when an old part is only mentioned', () => {
    expect(tasksInNotes([series], 'Fixes an issue in "Secret Errand: Part I" whereby', START)).toEqual([series])
  })
  it('finds a new series by its wording, and asks for a check', () => {
    const text = 'V. System Update New "Palace Requests" Added to the "Hiring Project" Each week, you can visit the clerk to accept new Palace Requests. Complete a certain number'
    const found = tasksInNotes([series], text, START)
    expect(found[1]).toMatchObject({ name: 'Palace Request', start: START, check: true, parts: [{ name: 'Part I', tasks: 6, guess: true }] })
    expect(tasksInNotes(found, text, START)).toHaveLength(2)
    expect(taskProblems(found)).toHaveLength(1)
  })
  it('takes the name in quotes when the sentence calls the tasks something else', () => {
    const text = 'can take part in "Hiring Project: Drills" to obtain rewards. ◇ Each week, you can accept new Training Quests from the captain, in which'
    expect(tasksInNotes([], text, START).map((s) => s.name)).toEqual(['Hiring Project: Drills'])
  })
})

describe("the wiki's table", () => {
  const guessed: TaskSeries = { ...series, parts: [...series.parts, { name: 'Part II', from: START, tasks: 6, guess: true }] }
  const page = (rows: number) => `==Drills==\n|[[Other]]\n=={{Icon|Secret Errand|30}} Secret Errand==\n===Quests===\n{|class="t"\n!colspan=2|Part I\n|-\n|[[A]]\n|{{Card List}}\n!colspan=2|Part II\n${'|-\n|[[B]]\n|{{Card List}}\n'.repeat(rows - 2)}${'|-\n|{{Tx}}\n|<!---->\n'.repeat(2)}|}\n===Achievements===`
  it('says how many tasks a part has, unknown ones included', () => {
    expect(tasksOnWiki(guessed, page(7)).parts[1]).toEqual({ name: 'Part II', from: START, tasks: 7 })
  })
  it('keeps the guess while the table is only started', () => {
    expect(tasksOnWiki(guessed, page(3))).toEqual(guessed)
    expect(tasksOnWiki(guessed, 'Nothing here')).toEqual(guessed)
  })
})
