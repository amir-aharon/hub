import { describe, expect, it } from 'vitest'
import { addDays, formatDayStatus, formatEta, formatRate, int, kg, num, signed } from './format'

describe('num', () => {
  it('handles numbers, numeric strings and empties', () => {
    expect(num(1.5)).toBe(1.5)
    expect(num('82.40')).toBe(82.4)
    expect(num('-0.6')).toBe(-0.6)
    expect(num(null)).toBeNull()
    expect(num(undefined)).toBeNull()
    expect(num('')).toBeNull()
    expect(num('abc')).toBeNull()
  })
})

describe('formatRate', () => {
  it('shows losing and gaining with arrows', () => {
    expect(formatRate(-0.6)).toBe('↓0.6/wk')
    expect(formatRate(0.2)).toBe('↑0.2/wk')
  })
  it('asks for 7 weigh-ins when null', () => {
    expect(formatRate(null)).toBe('need 7 weigh-ins for a rate')
    expect(formatRate(undefined)).toBe('need 7 weigh-ins for a rate')
  })
  it('accepts numeric strings', () => {
    expect(formatRate('-0.6')).toBe('↓0.6/wk')
    expect(formatRate('0.24')).toBe('↑0.2/wk')
  })
})

describe('formatEta', () => {
  it('rounds weeks up', () => {
    expect(formatEta(10.2, -0.6, 76)).toBe('~11 wks to 76')
    expect(formatEta('10.2', '-0.6', '76')).toBe('~11 wks to 76')
    expect(formatEta(0.5, -0.6, 76)).toBe('~1 wk to 76')
  })
  it('says at goal at 0', () => {
    expect(formatEta(0, -0.6, 76)).toBe('at goal')
  })
  it('says not losing when there is a rate but no ETA', () => {
    expect(formatEta(null, 0.2, 76)).toBe('not losing')
  })
  it('returns null with neither rate nor ETA', () => {
    expect(formatEta(null, null, 76)).toBeNull()
  })
})

describe('formatDayStatus', () => {
  it('prefixes provisional statuses with "~ "', () => {
    expect(formatDayStatus('deficit', true)).toBe('deficit')
    expect(formatDayStatus('surplus', false)).toBe('~ surplus')
    expect(formatDayStatus('even', null)).toBe('~ even')
    expect(formatDayStatus(null, true)).toBe('–')
  })
})

describe('misc formatters', () => {
  it('formats kg/int/signed', () => {
    expect(kg(76)).toBe('76')
    expect(kg('82.43')).toBe('82.4')
    expect(kg(null)).toBe('–')
    expect(int('999.6')).toBe('1000')
    expect(signed(3)).toBe('+3')
    expect(signed(-1)).toBe('-1')
    expect(signed(0)).toBe('0')
  })
  it('adds days across month boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
})
