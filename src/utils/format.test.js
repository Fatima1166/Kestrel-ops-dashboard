import { describe, expect, it } from 'vitest'
import { formatKpiCount, formatKpiCurrency } from './format.js'

describe('formatKpiCount', () => {
  it('leaves numbers under 1,000 exact', () => {
    expect(formatKpiCount(0)).toBe('0')
    expect(formatKpiCount(42)).toBe('42')
    expect(formatKpiCount(999)).toBe('999')
  })

  it('formats thousands, millions, and billions like Instagram', () => {
    expect(formatKpiCount(1000)).toBe('1K')
    expect(formatKpiCount(1250)).toBe('1.3K')
    expect(formatKpiCount(12000)).toBe('12K')
    expect(formatKpiCount(125400)).toBe('125K')
    expect(formatKpiCount(999600)).toBe('1M')
    expect(formatKpiCount(1500000)).toBe('1.5M')
    expect(formatKpiCount(999600000)).toBe('1B')
    expect(formatKpiCount(2400000000)).toBe('2.4B')
  })

  it('handles negative values cleanly', () => {
    expect(formatKpiCount(-1500)).toBe('-1.5K')
    expect(formatKpiCurrency(-45200)).toBe('-Rs 45.2K')
    expect(formatKpiCurrency(1480000)).toBe('Rs 1.5M')
  })
})
