import { describe, expect, it } from 'vitest';
import {
  addMonthsToMonthKey,
  formatDateOnly,
  formatHumanDatePtBr,
  formatMonthShortPtBr,
  formatShortDatePtBr,
  getIsoWeekBounds,
  getIsoWeekNumber,
  getLocalDateString,
  getMonthBounds,
  getMonthKey,
  getPreviousIsoWeekNumber,
  getWeekDays,
  listIsoWeekNumbersBetween,
  listMonthKeysBetween,
  parseDateOnlyToUtc,
} from '@/lib/dates';

describe('dates (fuso horário e semanas ISO YYYYWW)', () => {
  it('mantém o dia local correto às 23:30 BRT (02:30Z do dia seguinte)', () => {
    const lateNightBrt = new Date('2026-12-29T02:30:00.000Z');
    const ymd = getLocalDateString(lateNightBrt, 'America/Sao_Paulo');
    expect(ymd).toBe('2026-12-28');

    const dbDate = parseDateOnlyToUtc(ymd);
    expect(dbDate.toISOString()).toBe('2026-12-28T00:00:00.000Z');
    expect(formatDateOnly(dbDate)).toBe('2026-12-28');
  });

  it('calcula semanas ISO corretamente na virada de ano (incluindo ano de 53 semanas)', () => {
    expect(getIsoWeekNumber('2025-12-28')).toBe(202552);
    expect(getIsoWeekNumber('2025-12-29')).toBe(202601);
    expect(getIsoWeekNumber('2026-12-28')).toBe(202653);
    expect(getIsoWeekNumber('2027-01-04')).toBe(202701);
    expect(getPreviousIsoWeekNumber('2027-01-04')).toBe(202653);
    expect(getPreviousIsoWeekNumber('2025-12-29')).toBe(202552);
  });

  it('calcula os limites Seg–Dom de uma semana ISO YYYYWW de forma consistente', () => {
    expect(getIsoWeekBounds(202653)).toEqual({
      startYmd: '2026-12-28',
      endYmd: '2027-01-03',
    });
    expect(getIsoWeekBounds(202701)).toEqual({
      startYmd: '2027-01-04',
      endYmd: '2027-01-10',
    });
    expect(getIsoWeekNumber(getIsoWeekBounds(202601).startYmd)).toBe(202601);
  });

  it('formata datas curtas e legíveis em pt-BR sem desvio de fuso', () => {
    expect(formatShortDatePtBr('2026-12-28')).toBe('28/12');
    expect(formatHumanDatePtBr('2026-12-28').toLowerCase()).toContain('28');
  });

  it('lista semanas ISO em viradas de ano de 53 semanas sem pular nem duplicar', () => {
    expect(listIsoWeekNumbersBetween('2026-12-21', '2027-01-10')).toEqual([
      202652,
      202653,
      202701,
    ]);
    expect(listIsoWeekNumbersBetween('2026-12-28', '2026-12-20')).toEqual([202653]);
  });

  it('gera os 7 dias Seg–Dom de uma semana marcando hoje e dias futuros', () => {
    const days = getWeekDays(202653, '2026-12-30');
    expect(days).toHaveLength(7);
    expect(days.map((d) => d.weekdayShort)).toEqual(['S', 'T', 'Q', 'Q', 'S', 'S', 'D']);
    expect(days[0]).toMatchObject({ ymd: '2026-12-28', isToday: false, isFuture: false });
    expect(days[2]).toMatchObject({ ymd: '2026-12-30', isToday: true, isFuture: false });
    expect(days[3]).toMatchObject({ ymd: '2026-12-31', isToday: false, isFuture: true });
    expect(days[6]).toMatchObject({ ymd: '2027-01-03', isToday: false, isFuture: true });
  });

  it('calcula chaves, limites e listas mensais corretamente (incluindo bissexto e virada de ano)', () => {
    expect(getMonthKey('2026-12-28')).toBe('2026-12');
    expect(getMonthBounds('2026-12')).toEqual({
      startYmd: '2026-12-01',
      endYmd: '2026-12-31',
    });
    expect(getMonthBounds('2024-02')).toEqual({
      startYmd: '2024-02-01',
      endYmd: '2024-02-29',
    });
    expect(addMonthsToMonthKey('2026-11', 3)).toBe('2027-02');
    expect(listMonthKeysBetween('2026-11', '2027-02')).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
      '2027-02',
    ]);
    expect(listMonthKeysBetween('2026-12', '2026-10')).toEqual(['2026-12']);
    expect(formatMonthShortPtBr('2026-12')).toBe('Dez/26');
    expect(formatMonthShortPtBr('2027-01')).toBe('Jan/27');
  });
});
