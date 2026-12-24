import { t } from '../lib/language'

/** Ideal unloaded source, kΩ, µF and seconds. No hardware connections. */
export function sensor(top: number, bottom: number, load: number, capacitance: number) {
  const lower = 1 / (1 / bottom + 1 / load)
  const current = 5 / (top + lower)
  const voltage = current * lower
  const resistance = 1 / (1 / top + 1 / lower)
  const tau = (resistance * capacitance) / 1000
  const t90 = tau * Math.log(10)
  const cutoff = 1 / (2 * Math.PI * tau)
  const trace = (time: number) => -voltage * Math.expm1(-time / tau)
  const gain = (hz: number) => voltage / 5 / Math.hypot(1, hz / cutoff)
  const checks = [
    {
      label: t('Steady output'),
      limit: '2.95–3.05 V',
      value: voltage.toFixed(3) + ' V',
      ok: voltage >= 2.95 && voltage <= 3.05,
    },
    {
      label: t('Supply current at DC'),
      limit: '≤ 0.35 mA',
      value: current.toFixed(3) + ' mA',
      ok: current <= 0.35,
    },
    {
      label: t('Time constant'),
      limit: '0.80–0.95 s',
      value: tau.toFixed(3) + ' s',
      ok: tau >= 0.8 && tau <= 0.95,
    },
    { label: t('Time to 90%'), limit: '≤ 2.20 s', value: t90.toFixed(3) + ' s', ok: t90 <= 2.2 },
    {
      label: t('Gain at 2 Hz'),
      limit: '≤ 0.06 V/V',
      value: gain(2).toFixed(4) + ' V/V',
      ok: gain(2) <= 0.06,
    },
  ]
  return { voltage, current, tau, t90, cutoff, trace, gain, checks }
}
