const MS_PER_DAY = 86_400_000;
const YMD_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseYmdParts(ymd: string): { year: number; month: number; day: number } {
  const match = YMD_REGEX.exec(ymd);
  if (!match) {
    throw new Error(`Data inválida (esperado YYYY-MM-DD): ${ymd}`);
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

/**
 * Extrai `YYYY-MM-DD` no fuso horário do usuário (evita virada precoce às 21h BRT).
 */
export function getLocalDateString(date: Date = new Date(), timeZone = 'America/Sao_Paulo'): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/**
 * Converte `YYYY-MM-DD` para UTC midnight — formato seguro para colunas `@db.Date` no Prisma.
 */
export function parseDateOnlyToUtc(ymd: string): Date {
  const { year, month, day } = parseYmdParts(ymd);
  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
}

export function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDaysYmd(ymd: string, days: number): string {
  const base = parseDateOnlyToUtc(ymd).getTime();
  return formatDateOnly(new Date(base + days * MS_PER_DAY));
}

/**
 * Calcula a chave semanal inteira ISO `YYYYWW` (Seg–Dom), estável na virada de ano.
 */
export function getIsoWeekNumber(ymd: string): number {
  const { year, month, day } = parseYmdParts(ymd);
  const utcMs = Date.UTC(year, month - 1, day);
  const dayNum = new Date(utcMs).getUTCDay() || 7; // Seg=1..Dom=7
  const thursday = new Date(utcMs + (4 - dayNum) * MS_PER_DAY);
  const isoYear = thursday.getUTCFullYear();
  const yearStartMs = Date.UTC(isoYear, 0, 1);
  const week = Math.ceil(((thursday.getTime() - yearStartMs) / MS_PER_DAY + 1) / 7);
  return isoYear * 100 + week;
}

export function getPreviousIsoWeekNumber(ymd: string): number {
  return getIsoWeekNumber(addDaysYmd(ymd, -7));
}

/**
 * Retorna os limites `[segunda, domingo]` de uma semana ISO `YYYYWW`.
 */
export function getIsoWeekBounds(weekNumber: number): { startYmd: string; endYmd: string } {
  const isoYear = Math.floor(weekNumber / 100);
  const week = weekNumber % 100;
  const jan4Ms = Date.UTC(isoYear, 0, 4);
  const jan4DayNum = new Date(jan4Ms).getUTCDay() || 7;
  const week1MondayMs = jan4Ms - (jan4DayNum - 1) * MS_PER_DAY;
  const startMs = week1MondayMs + (week - 1) * 7 * MS_PER_DAY;
  const endMs = startMs + 6 * MS_PER_DAY;

  return {
    startYmd: formatDateOnly(new Date(startMs)),
    endYmd: formatDateOnly(new Date(endMs)),
  };
}

export function formatHumanDatePtBr(ymd: string): string {
  const formatted = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(parseDateOnlyToUtc(ymd));
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function formatShortDatePtBr(ymd: string): string {
  const { month, day } = parseYmdParts(ymd);
  return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}`;
}

/**
 * Lista todas as chaves semanais ISO `YYYYWW` cobrindo `[startYmd, endYmd]`
 * avançando a segunda-feira em +7 dias (seguro em viradas de ano de 52/53 semanas).
 */
export function listIsoWeekNumbersBetween(startYmd: string, endYmd: string): number[] {
  const startWeek = getIsoWeekNumber(startYmd);
  if (endYmd < startYmd) {
    return [startWeek];
  }

  const endWeek = getIsoWeekNumber(endYmd);
  let cursorMondayYmd = getIsoWeekBounds(startWeek).startYmd;
  const endMondayYmd = getIsoWeekBounds(endWeek).startYmd;
  const weeks: number[] = [];

  while (cursorMondayYmd <= endMondayYmd) {
    weeks.push(getIsoWeekNumber(cursorMondayYmd));
    cursorMondayYmd = addDaysYmd(cursorMondayYmd, 7);
  }

  return weeks;
}

export interface WeekDaySlot {
  ymd: string;
  weekdayShort: string;
  weekdayName: string;
  shortDate: string;
  isToday: boolean;
  isFuture: boolean;
}

const WEEKDAY_SHORTS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'] as const;
const WEEKDAY_NAMES = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'] as const;

/**
 * Retorna os 7 dias (Seg–Dom) de uma semana ISO `YYYYWW`, marcando hoje e dias futuros.
 */
export function getWeekDays(weekNumber: number, todayYmd: string): WeekDaySlot[] {
  const { startYmd } = getIsoWeekBounds(weekNumber);
  return WEEKDAY_SHORTS.map((weekdayShort, idx) => {
    const ymd = addDaysYmd(startYmd, idx);
    return {
      ymd,
      weekdayShort,
      weekdayName: WEEKDAY_NAMES[idx],
      shortDate: formatShortDatePtBr(ymd),
      isToday: ymd === todayYmd,
      isFuture: ymd > todayYmd,
    };
  });
}

const YM_REGEX = /^(\d{4})-(\d{2})$/;

function parseMonthKeyParts(ym: string): { year: number; month: number } {
  const match = YM_REGEX.exec(ym);
  if (!match) {
    throw new Error(`Mês inválido (esperado YYYY-MM): ${ym}`);
  }
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    throw new Error(`Mês fora do intervalo 01–12: ${ym}`);
  }
  return { year: Number(match[1]), month };
}

/**
 * Extrai a chave mensal `YYYY-MM` a partir de `YYYY-MM-DD`.
 */
export function getMonthKey(ymd: string): string {
  const { year, month } = parseYmdParts(ymd);
  return `${year}-${String(month).padStart(2, '0')}`;
}

/**
 * Retorna os limites inclusivos `[primeiro dia, último dia]` de um mês `YYYY-MM`.
 */
export function getMonthBounds(ym: string): { startYmd: string; endYmd: string } {
  const { year, month } = parseMonthKeyParts(ym);
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 0));
  return {
    startYmd: formatDateOnly(start),
    endYmd: formatDateOnly(end),
  };
}

/**
 * Soma (ou subtrai) meses civis de uma chave `YYYY-MM`.
 */
export function addMonthsToMonthKey(ym: string, offset: number): string {
  const { year, month } = parseMonthKeyParts(ym);
  const date = new Date(Date.UTC(year, month - 1 + offset, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

/**
 * Lista todas as chaves mensais `YYYY-MM` cobrindo `[startYm, endYm]`.
 */
export function listMonthKeysBetween(startYm: string, endYm: string): string[] {
  parseMonthKeyParts(startYm);
  parseMonthKeyParts(endYm);
  if (endYm < startYm) {
    return [startYm];
  }

  const months: string[] = [];
  let cursor = startYm;
  while (cursor <= endYm) {
    months.push(cursor);
    cursor = addMonthsToMonthKey(cursor, 1);
  }
  return months;
}

const MONTH_SHORT_PT_BR = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
] as const;

export function formatMonthShortPtBr(ym: string): string {
  const { year, month } = parseMonthKeyParts(ym);
  return `${MONTH_SHORT_PT_BR[month - 1]}/${String(year).slice(-2)}`;
}
