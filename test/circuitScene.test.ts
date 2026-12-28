import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { plan, SIZE, WIDTH, type Label, type Plan } from '../src/lib/circuitScene.ts'
import { textWidth } from '../src/lib/labels.ts'
import type { Circuit, Part, Place } from '../src/runtime/model.ts'

type Box = [left: number, top: number, right: number, bottom: number]
const boxOf = ({ text, x, y, anchor }: Label): Box => {
  const wide = textWidth(text, SIZE)
  const left = x - { start: 0, middle: wide / 2, end: wide }[anchor]
  return [left, y - 9, left + wide, y + 2]
}
const meet = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]
const apart = (a: Box, b: Box) =>
  Math.hypot(Math.max(0, b[0] - a[2], a[0] - b[2]), Math.max(0, b[1] - a[3], a[1] - b[3]))

/** Everything that could make a name hard to read or let it point to the wrong part. */
function faults({ parts, points, height }: Plan) {
  const bodies = [
    ...parts.map(({ x, y, wide, high }): Box => [x - wide, y - high, x + wide, y + high]),
    ...points.map(({ x, y }): Box => [x - 7, y - 7, x + 7, y + 7]),
  ]
  const names = [
    ...parts.flatMap(({ labels }, own) => labels.map((label) => ({ label, own, line: labels }))),
    ...points.map(({ label }, i) => ({ label, own: parts.length + i, line: [label] })),
  ]
  return names.flatMap(({ label, own, line }, i) => {
    const box = boxOf(label)
    const near = bodies.map((body) => apart(box, body))
    return [
      ...(box[0] < 0 || box[1] < 0 || box[2] > WIDTH || box[3] > height ? [`${label.text} leaves the picture`] : []),
      ...names.slice(i + 1).filter((other) => other.line !== line && meet(box, boxOf(other.label)))
        .map((other) => `${label.text} meets ${other.label.text}`),
      ...(near.some((far, k) => k !== own && far <= near[own]!) ? [`${label.text} belongs to another part`] : []),
    ]
  })
}
const clean = (figure: Circuit) => assert.deepEqual(faults(plan(figure)), [])

const across = (y: number, from: number, to: number): [Place, Place] => [[from, y], [to, y]]
/** Upright parts between a wire above and a wire below. */
const ladder = (...names: string[]): Circuit => ({
  kind: 'circuit',
  parts: names.map((name, x): Part => [x === 1 ? 'battery' : 'motor', name, [x, 0], [x, 1]]),
  wires: [across(0, 0, names.length - 1), across(1, 0, names.length - 1)],
})

describe('Names in a circuit', () => {
  it('keep apart next to three upright parts', () => {
    clean(ladder('One', 'Two', 'Three'))
    clean(ladder('Small motor', 'Supply', 'Large motor'))
    clean(ladder('Kleiner Motor', 'Versorgung', 'Großer Motor'))
    clean(ladder('Hauptmotor', 'Quelle', 'Hilfsmotor'))
  })

  it('keep apart next to four and five upright parts', () => {
    clean(ladder('A', 'B', 'C', 'D'))
    clean(ladder('Fan', 'Cell', 'Pump', 'Mill'))
    clean(ladder('A', 'B', 'C', 'D', 'E'))
  })

  it('keep away from parts and names in the wires above and below', () => {
    const wide: Circuit = {
      kind: 'circuit',
      parts: [
        ['motor', 'Small motor', [0, 0], [0, 1]],
        ['switch', 'Key 1', [0, 1], [1, 1]],
        ['resistor', 'R 1', [0, 0], [1, 0]],
        ['battery', 'Supply', [1, 0], [1, 1]],
        ['resistor', 'R 2', [1, 1], [2, 1]],
        ['switch', 'Key 2', [1, 0], [2, 0]],
        ['motor', 'Large motor', [2, 0], [2, 1]],
      ],
    }
    clean(wide)
    clean({ ...wide, closed: ['Key 1', 'Key 2'] })
  })

  it('find a place next to marked points', () => {
    clean({
      kind: 'circuit',
      parts: [
        ['battery', 'Supply', [0, 0], [0, 1]],
        ['motor', 'Motor', [2, 1], [2, 0]],
      ],
      wires: [across(1, 0, 2), across(0, 0, 2)],
      points: [[[0, 1], 'P'], [[1, 1], 'Q'], [[2, 1], 'R'], [[2, 0], 'S']],
    })
  })

  it('stay outside the ring around a point', () => {
    const figure: Circuit = {
      kind: 'circuit',
      parts: [['battery', '', [0, 0], [0, 1]], ['motor', '', [1, 0], [1, 1]]],
      wires: [across(0, 0, 1), [[0, 1], [0, 2]], across(2, 0, 1), [[1, 2], [1, 1]]],
      points: [[[0, 2], 'P'], [[1, 1], 'Q'], [[1, 0], 'R']],
    }
    for (const probe of [undefined, ['V', 'P', 'Q'] as Circuit['probe']]) {
      const scene = plan({ ...figure, probe })
      assert.deepEqual(faults(scene), [])
      for (const { x, y, label } of scene.points) assert.ok(apart(boxOf(label), [x, y, x, y]) > 13, label.text)
    }
  })

  it('stand word below word only where one line has no room', () => {
    const lines = (figure: Circuit) => plan(figure).parts.map(({ labels }) => labels.map(({ text }) => text))
    assert.deepEqual(lines(ladder('Small motor', 'Supply')), [['Small motor'], ['Supply']])
    assert.deepEqual(lines(ladder('Small motor', 'Supply', 'Large motor')), [['Small', 'motor'], ['Supply'], ['Large', 'motor']])
  })

  it('stay in the usual place when there is room', () => {
    const { parts } = plan(ladder('Motor', 'Cell'))
    const [motor, cell] = parts as [Plan['parts'][0], Plan['parts'][0]]
    assert.deepEqual([motor.labels[0]!.anchor, cell.labels[0]!.anchor], ['end', 'start'])
    assert.ok(motor.labels[0]!.x < motor.x - motor.wide && cell.labels[0]!.x > cell.x + cell.wide)
    const flat = plan({ kind: 'circuit', parts: [['switch', 'Key', [0, 1], [1, 1]], ['motor', 'Motor', [0, 0], [1, 0]]] }).parts
    assert.ok(flat[0]!.labels[0]!.y < flat[0]!.y && flat[1]!.labels[0]!.y > flat[1]!.y)
  })

  it('leave room for the numbers of a picture with volts', () => {
    const figure: Circuit = { ...ladder('Motor 1', 'Cell', 'Motor 2'), show: ['levels'] }
    for (const { labels, x, wide } of plan(figure).parts.slice(1))
      for (const label of labels) assert.equal(label.x, x + wide + 9)
  })
})
