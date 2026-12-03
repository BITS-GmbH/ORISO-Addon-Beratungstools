import {
	allDates,
	customKindOf,
	isPast,
	reviewOf,
	hasEnd,
	isRuleSeries,
	isSeries,
	nextDate,
	weekdaysOf,
	type Activity,
	type ActivityDate,
	type Outcome
} from '../activities.ts';
import { addDays, formatDay, formatDayLong, weekdayNames } from '../days.ts';
import type { I18n } from '../i18n/index.ts';

export const MAX_ACTIVITIES = 200;
export const MAX_TITLE_LENGTH = 200;
export const MAX_COMPANION_LENGTH = 200;
export const MAX_CUSTOM_DATES = 50;
/** "alle n Tage" and "alle n Wochen" go up to this n. */
export const MAX_EVERY = 52;
export const MAX_COUNT = 200;
/** A series ends at most this many days after its first day. */
export const MAX_SERIES_DAYS = 731;
export const MAX_EXCEPTIONS = 200;
/** Dates of a series without an end are listed this many days ahead. */
export const OPEN_END_DAYS = 90;
export const MAX_REVIEWS = 400;
export const MAX_REVIEW_NOTE_LENGTH = 2000;

/** The categories of suggestions; their titles and items are `active.suggestions.<id>` in the catalogue. */
export const SUGGESTION_CATEGORIES = ['sport', 'relaxation', 'inspiration', 'treats', 'creative'] as const;

export type SuggestionCategory = (typeof SUGGESTION_CATEGORIES)[number];

const dateAndTime = (day: string, time: string | undefined, { lang, m, t }: I18n) => {
	const label = formatDayLong(day, lang);
	return time ? t(m.active.dayAndTime, { day: label, time: t(m.days.time, { time }) }) : label;
};

/** A date of an activity, e.g. "Montag, 17.05.2021, 18:00 Uhr" in German. */
export const dateLabel = (date: Pick<ActivityDate, 'day' | 'time'>, i18n: I18n): string =>
	dateAndTime(date.day, date.time, i18n);

/** The next date, e.g. "Montag, 17.05.2021, 18:00 Uhr" in German. */
export const nextLabel = (activity: Activity, today: string, i18n: I18n): string => {
	if (!activity.date) {
		return i18n.m.active.noDate;
	}
	const next = nextDate(activity, today);
	return next ? dateLabel(next, i18n) : i18n.m.active.noFurtherDate;
};

const listOf = (items: string[], { locales }: I18n) =>
	new Intl.ListFormat(locales, { style: 'long', type: 'conjunction' }).format(items);

/** The repetition in words, e.g. "alle 2 Wochen am Montag und Donnerstag, bis 24.02.2027". */
export const ruleText = (activity: Activity, i18n: I18n): string => {
	const { lang, m, t } = i18n;
	const texts = m.active.rule;
	if (!isSeries(activity)) {
		return m.active.repeatOptions.none;
	}
	const names = weekdayNames(lang);
	const days = listOf(
		weekdaysOf(activity).map((day) => names[day - 1]?.[1] ?? ''),
		i18n
	);
	const kind = activity.repeat === 'custom' ? customKindOf(activity) : activity.repeat;
	const every = activity.every ?? 1;
	const rule =
		kind === 'dates'
			? texts.dates
			: kind === 'daily' || (kind === 'days' && every === 1)
				? texts.daily
				: kind === 'weekly' || (kind === 'weeks' && every === 1)
					? t(texts.weekly, { days })
					: kind === 'days'
						? t(texts.everyDays, { count: every })
						: t(texts.everyWeeks, { count: every, days });
	if (activity.until) {
		return t(texts.until, { rule, date: formatDay(activity.until, lang) });
	}
	if (activity.count) {
		return t(texts.count, { rule, count: activity.count });
	}
	return rule;
};

/** All dates of the activity with cancelled ones; a series without an end up to `OPEN_END_DAYS` ahead. */
export const listedDates = (activity: Activity, today: string): ReturnType<typeof allDates> =>
	allDates(activity, addDays(today, OPEN_END_DAYS));

export type DateStatus = Outcome | 'open' | 'planned' | 'skipped';

/** A date's state: cancelled, still to come, or past with the client's answer ("offen" without one). */
export const dateStatus = (
	activity: Activity,
	date: ActivityDate & { skipped?: boolean },
	today: string,
	now: string
): DateStatus =>
	date.skipped
		? 'skipped'
		: isPast(date, today, now)
			? (reviewOf(activity, date.key)?.outcome ?? 'open')
			: 'planned';

export const dateStatusText = (status: DateStatus, { m }: I18n): string =>
	status === 'skipped'
		? m.active.skippedStatus
		: status === 'planned'
			? m.active.plannedStatus
			: m.active.outcomes[status];

/** The date with what differs from the series: moved from another day, another title. */
export const dateDescription = (date: ActivityDate, activity: Activity, i18n: I18n): string => {
	const { lang, m, t } = i18n;
	const notes = [
		...(date.title !== activity.title ? [date.title] : []),
		...(date.day !== date.key ? [t(m.active.movedFrom, { day: formatDay(date.key, lang) })] : [])
	];
	return notes.length ? `${dateLabel(date, i18n)} (${notes.join(', ')})` : dateLabel(date, i18n);
};

/** Whether a series without an end has further dates than `listedDates` shows. */
export const continuesBeyondList = (activity: Activity): boolean =>
	isRuleSeries(activity) && !hasEnd(activity);

const icsDate = (day: string) => day.replaceAll('-', '');
const icsDateTime = (day: string, time: string) => `${icsDate(day)}T${time.replace(':', '')}00`;
const icsText = (value: string) =>
	value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Lines longer than 75 octets are folded, as RFC 5545 asks. */
const fold = (line: string): string => {
	const bytes = new TextEncoder().encode(line);
	if (bytes.length <= 75) {
		return line;
	}
	const parts: string[] = [];
	let current = '';
	let size = 0;
	for (const char of line) {
		const length = new TextEncoder().encode(char).length;
		if (size + length > (parts.length ? 74 : 75)) {
			parts.push(current);
			current = '';
			size = 0;
		}
		current += char;
		size += length;
	}
	parts.push(current);
	return parts.join('\r\n ');
};

const ICS_WEEKDAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

/** The `RRULE` of a series that repeats by a rule; the dates of `start` are in its value type. */
const icsRule = (activity: Activity, until: (day: string) => string): string => {
	const kind = activity.repeat === 'custom' ? customKindOf(activity) : activity.repeat;
	const every = activity.every ?? 1;
	const parts =
		kind === 'daily'
			? ['FREQ=DAILY']
			: kind === 'weekly'
				? ['FREQ=WEEKLY']
				: kind === 'days'
					? ['FREQ=DAILY', `INTERVAL=${every}`]
					: [
							'FREQ=WEEKLY',
							`INTERVAL=${every}`,
							`BYDAY=${weekdaysOf(activity)
								.map((day) => ICS_WEEKDAYS[day - 1])
								.join(',')}`,
							'WKST=MO'
						];
	if (activity.until) {
		parts.push(`UNTIL=${until(activity.until)}`);
	} else if (activity.count) {
		parts.push(`COUNT=${activity.count}`);
	}
	return `RRULE:${parts.join(';')}`;
};

/**
 * The dated activities as an iCalendar file for the client's own calendar, its fixed texts in the
 * language of `i18n`. Times are local ("floating"), as the client entered them; activities without
 * a time are all-day events. A series is one event with its rule (`RRULE`, or `RDATE` for single
 * chosen dates); its cancelled and changed dates are excluded (`EXDATE`), and each changed date is
 * an event of its own.
 */
export const toIcs = (
	activities: Array<{ id: string; data: Activity }>,
	now: Date,
	{ lang, m, t }: I18n
): string => {
	const stamp = `${now.toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;
	const lines = [
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		`PRODID:-//ORISO//Beratungstools Aktiv sein//${lang.toUpperCase()}`,
		'CALSCALE:GREGORIAN'
	];
	const event = (
		uid: string,
		day: string,
		{ title, time, companion }: { title: string; time?: string; companion?: string },
		series: string[] = []
	) => {
		lines.push('BEGIN:VEVENT', `UID:${uid}@beratungstools`, `DTSTAMP:${stamp}`);
		lines.push(time ? `DTSTART:${icsDateTime(day, time)}` : `DTSTART;VALUE=DATE:${icsDate(day)}`);
		lines.push(time ? 'DURATION:PT1H' : 'DURATION:P1D');
		lines.push(`SUMMARY:${icsText(title)}`);
		if (companion) {
			lines.push(`DESCRIPTION:${icsText(t(m.active.companionLine, { companion }))}`);
		}
		lines.push(...series, 'END:VEVENT');
	};
	for (const { id, data } of activities) {
		if (!data.date) {
			continue;
		}
		if (!isSeries(data)) {
			event(id, data.date, data);
			continue;
		}
		const start = (day: string) => (data.time ? icsDateTime(day, data.time) : icsDate(day));
		const valueType = data.time ? '' : ';VALUE=DATE';
		const [first, ...further] = allDates(data, data.date);
		if (!first) {
			continue;
		}
		const excluded = [...new Set([...(data.skipped ?? []), ...(data.changes ?? []).map((c) => c.day)])]
			.sort()
			.map(start);
		const series = [
			isRuleSeries(data)
				? icsRule(data, (day) => (data.time ? `${icsDate(day)}T235959` : icsDate(day)))
				: `RDATE${valueType}:${further.map((date) => start(date.key)).join(',')}`,
			...(excluded.length ? [`EXDATE${valueType}:${excluded.join(',')}`] : [])
		].filter((line) => !line.endsWith(':'));
		event(id, first.key, data, series);
		for (const change of data.changes ?? []) {
			event(`${id}-${change.day}`, change.date, change);
		}
	}
	lines.push('END:VCALENDAR');
	return `${lines.map(fold).join('\r\n')}\r\n`;
};
