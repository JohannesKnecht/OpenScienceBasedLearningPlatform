import type { Circuit, Place } from '../runtime/model'
import { at, wiresOf, type Setting } from './circuit'
import type { Plan } from './circuitScene'
import { t } from './language'

const shapes: Record<string, string> = {
  swing: 'a circle with a wave',
  coil: 'a line with four arches',
  heater: 'a wavy line',
  buzzer: 'a half circle',
  led: 'a triangle pointing to a line, with two arrows pointing outward',
  diode: 'a triangle pointing to a line',
  fuse: 'a rounded rectangle with a line inside',
  gap: 'a rectangle with a dashed outline',
  counter: 'a question mark on a display between two short lines',
  ammeter: 'a rectangular display with a question mark',
  voltmeter: 'a rectangular display with a question mark',
  conductor: 'a rounded rectangle',
  insulator: 'a rounded rectangle',
}

const schematic: Record<string, string> = {
  battery: 'two lines of unequal length',
  lamp: 'a circle with a cross',
  capacitor: 'two parallel lines of equal length',
  motor: 'a circle with the letter M',
  resistor: 'a narrow rectangle',
}

const physical: Record<string, string> = {
  battery: 'a block with a cap',
  lamp: 'a circle with a curled line inside',
  capacitor: 'two parallel plates',
  motor: 'a circle with three blades',
  resistor: 'a narrow rectangle with three bands',
}

// Describe the marks on the page without interpreting the symbols or solving the circuit.
export function describeCircuit(
  figure: Circuit,
  scene: Plan,
  setting: Pick<Required<Setting>, 'closed' | 'put' | 'tips'>,
  marked: (name: string) => boolean,
) {
  const { parts, points = [] } = figure
  const wires = wiresOf(figure)
  const ends = [...parts.flatMap(([, , a, b]) => [a, b]), ...wires.flat()]
  const places = [...ends, ...points.map(([place]) => place)]
  const left = Math.min(...places.map(([x]) => x))
  const top = Math.max(...places.map(([, y]) => y))
  const position = ([x, y]: Place) => t('column {column}, row {row}', { column: x - left + 1, row: top - y + 1 })
  const signs = figure.show?.includes('signs')
  const symbols = signs ? schematic : physical
  const descriptions = parts.map(([kind, name, from, to], i) => {
    const shape = kind === 'switch'
      ? setting.closed.includes(name) ? 'two contacts joined by a lever' : 'two contacts with the lever lifted'
      : symbols[kind] ?? shapes[kind] ?? 'a symbol'
    const label = scene.parts[i]!.labels.map(({ text }) => text).join(' ')
    const start = position(from)
    const end = position(to)
    const detail = t('Between {start} and {end}, {shape}.', { start, end, shape: t(shape) })
    const directions = []
    if (kind === 'battery') directions.push(t(signs
      ? 'The longer line and plus sign are toward {plus}. The shorter line and minus sign are toward {minus}.'
      : 'The cap and plus sign are toward {plus}. The minus sign is toward {minus}.', { plus: end, minus: start }))
    if (kind === 'diode' || kind === 'led')
      directions.push(t('The triangle points toward {position}.', { position: end }))
    if (kind === 'switch' && !setting.closed.includes(name))
      directions.push(t('The lever is hinged toward {position}.', { position: start }))
    const selected = name === figure.swap?.[0] ? figure.swap[1][setting.put]?.[0] : name
    const internal = (kind === 'conductor' || kind === 'insulator') && selected ? `${selected}.` : ''
    return [label && `${label}.`, detail, marked(name) && t('Outlined in the drawing.'), internal, ...directions].filter(Boolean).join(' ')
  })
  const junctions = new Map<string, { place: Place; ends: number }>()
  for (const place of ends) {
    const key = at(place)
    junctions.set(key, { place, ends: 1 + (junctions.get(key)?.ends ?? 0) })
  }
  return [
    ...descriptions,
    ...points.map(([place, name]) => [
      t('Point {name} at {position}.', { name, position: position(place) }),
      marked(name) && t('Outlined in the drawing.'),
    ].filter(Boolean).join(' ')),
    ...(figure.probe && scene.display ? [
      t('{name} shows a question mark.', { name: figure.probe[0] }),
      t('Red tip: {name}', { name: setting.tips[0] }) + '.',
      t('Black tip: {name}', { name: setting.tips[1] }) + '.',
    ] : []),
    ...wires.map(([from, to]) => t('Wire between {start} and {end}.', { start: position(from), end: position(to) })),
    ...[...junctions.values()].filter(({ ends }) => ends >= 3).map(({ place }) => t('Junction at {position}.', { position: position(place) })),
  ].join(' ')
}
