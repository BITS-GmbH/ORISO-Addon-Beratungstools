import { z } from 'zod';
import type { Activity, Weekday } from '../../../../shared/activities.ts';
import {
	ACTIVITY_KIND,
	activitiesOf,
	CUSTOM_KINDS,
	datesBetween,
	defaultUntil,
	isSeries,
	isoWeekday,
	lastPastDate,
	LEVELS,
	OUTCOMES,
	REPEATS,
	reviewOf,
	WEEKDAYS
} from '../../../../shared/activities.ts';
import { addDays, formatDayLong, isDay, localTime, localToday } from '../../../../shared/days.ts';
import { localized, type I18n } from '../../../../shared/i18n/index.ts';
import {
	continuesBeyondList,
	dateDescription,
	dateStatus,
	dateStatusText,
	listedDates,
	MAX_ACTIVITIES,
	MAX_COMPANION_LENGTH,
	MAX_COUNT,
	MAX_CUSTOM_DATES,
	MAX_EVERY,
	MAX_EXCEPTIONS,
	MAX_REVIEW_NOTE_LENGTH,
	MAX_REVIEWS,
	MAX_SERIES_DAYS,
	MAX_TITLE_LENGTH,
	nextLabel,
	ruleText
} from '../../../../shared/tools/active.ts';
import type { CalendarEntry, ServerTool } from '../types.ts';

const day = z.string().refine(isDay, 'invalid day');
const optionalDay = z
	.union([day, z.literal('')])
	.optional()
	.transform((value) => value || undefined);
const optionalTime = z
	.union([z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), z.literal('')])
	.optional()
	.transform((value) => value || undefined);
const optionalText = (max: number) =>
	z
		.string()
		.trim()
		.max(max)
		.optional()
		.transform((value) => value || undefined);
const title = z.string().trim().min(1).max(MAX_TITLE_LENGTH);
const level = z.literal(LEVELS).optional();

const reviewSchema = z.object({
	day,
	outcome: z.enum(OUTCOMES),
	note: optionalText(MAX_REVIEW_NOTE_LENGTH)
});

const changeSchema = z.object({
	day,
	date: day,
	time: optionalTime,
	title,
	companion: optionalText(MAX_COMPANION_LENGTH),
	level
});

const unique = <T>(items: T[] | undefined, keyOf: (item: T) => string): T[] =>
	[...new Map((items ?? []).map((item) => [keyOf(item), item])).values()].sort((a, b) =>
		keyOf(a).localeCompare(keyOf(b))
	);

/** The fields of the activity's repetition, without those its kind of repetition does not use. */
const repetitionOf = (activity: z.infer<typeof activityFields>): Partial<Activity> => {
	const { repeat, date } = activity;
	if (repeat === 'none' || !date) {
		return {};
	}
	const kind = repeat === 'custom' ? (activity.custom ?? 'dates') : null;
	const exceptions = {
		...(activity.skipped?.length ? { skipped: unique(activity.skipped, (d) => d) } : {}),
		...(activity.changes?.length ? { changes: unique(activity.changes, (c) => c.day) } : {})
	};
	if (kind === 'dates') {
		const further = [...new Set(activity.dates ?? [])].filter((d) => d !== date).sort();
		return { custom: 'dates', ...(further.length ? { dates: further } : {}), ...exceptions };
	}
	const end = activity.until ? { until: activity.until } : activity.count ? { count: activity.count } : {};
	if (kind === 'days') {
		return { custom: 'days', every: activity.every ?? 1, ...end, ...exceptions };
	}
	if (kind === 'weeks') {
		const weekdays = [...new Set(activity.weekdays ?? [])].sort() as Weekday[];
		return {
			custom: 'weeks',
			every: activity.every ?? 1,
			weekdays: weekdays.length ? weekdays : [isoWeekday(date)],
			...end,
			...exceptions
		};
	}
	return { ...end, ...exceptions };
};

const activityFields = z.object({
	title,
	date: optionalDay,
	time: optionalTime,
	repeat: z.enum(REPEATS).default('none'),
	custom: z.enum(CUSTOM_KINDS).optional(),
	every: z.number().int().min(1).max(MAX_EVERY).optional(),
	weekdays: z.array(z.literal(WEEKDAYS)).max(WEEKDAYS.length).optional(),
	dates: z.array(day).max(MAX_CUSTOM_DATES).optional(),
	until: optionalDay,
	count: z.number().int().min(1).max(MAX_COUNT).optional(),
	skipped: z.array(day).max(MAX_EXCEPTIONS).optional(),
	changes: z.array(changeSchema).max(MAX_EXCEPTIONS).optional(),
	companion: optionalText(MAX_COMPANION_LENGTH),
	level,
	reviews: z.array(reviewSchema).max(MAX_REVIEWS).optional()
});

export const activitySchema = activityFields
	.refine((activity) => activity.date || (activity.repeat === 'none' && !activity.time), {
		message: 'a time or a repetition needs a date'
	})
	.refine((activity) => !(activity.until && activity.count), { message: 'an end date or a count, not both' })
	.refine(
		({ date, until }) => !date || !until || (until >= date && until <= addDays(date, MAX_SERIES_DAYS)),
		{ message: 'the end of a series lies after its start, within two years' }
	)
	.transform((activity): Activity => {
		const { title, date, time, repeat, companion, level, reviews } = activity;
		const answered = unique(reviews, (review) => review.day).reverse();
		return {
			title,
			repeat,
			...(date ? { date } : {}),
			...(time ? { time } : {}),
			...repetitionOf(activity),
			...(companion ? { companion } : {}),
			...(level ? { level } : {}),
			...(answered.length ? { reviews: answered } : {})
		};
	});

const offsetMinutes = (date: Date, timeZone: string) => {
	const parts: Record<string, number> = Object.fromEntries(
		new Intl.DateTimeFormat('en-US', {
			timeZone,
			hourCycle: 'h23',
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit'
		})
			.formatToParts(date)
			.map((part) => [part.type, Number(part.value)])
	);
	return (
		(Date.UTC(parts.year ?? 0, (parts.month ?? 1) - 1, parts.day, parts.hour, parts.minute) -
			date.getTime()) /
		60_000
	);
};

/** A local day and time in `timeZone` as an ISO instant. */
export const zonedIso = (dayText: string, time: string, timeZone: string): string => {
	const naive = Date.parse(`${dayText}T${time}:00Z`);
	const shifted = naive - offsetMinutes(new Date(naive), timeZone) * 60_000;
	return new Date(naive - offsetMinutes(new Date(shifted), timeZone) * 60_000).toISOString();
};

const noteLines = (note: string | undefined, { m, t }: I18n) =>
	note ? [t(m.active.reviewNoteLine, { note })] : [];

/** The answered dates, newest first, and the latest past date as "offen" while unanswered. */
const reviewLines = (activity: Activity, today: string, now: string, i18n: I18n): string[] => {
	const { lang, m, t } = i18n;
	const texts = m.active;
	const past = lastPastDate(activity, today, now);
	const open = past && !reviewOf(activity, past.key) ? [{ day: past.day, outcome: 'open' as const }] : [];
	return [...open, ...(activity.reviews ?? [])].flatMap((review) => [
		t(texts.reviewLine, { day: formatDayLong(review.day, lang), outcome: texts.outcomes[review.outcome] }),
		...noteLines('note' in review ? review.note : undefined, i18n)
	]);
};

/** Every date of a series with its state and the client's reflection. */
const seriesLines = (activity: Activity, today: string, now: string, i18n: I18n): string[] => {
	const { m, t } = i18n;
	const texts = m.active;
	return [
		texts.datesLine,
		...listedDates(activity, today).flatMap((date) => [
			t(texts.dateLine, {
				day: dateDescription(date, activity, i18n),
				status: dateStatusText(dateStatus(activity, date, today, now), i18n)
			}),
			...noteLines(date.skipped ? undefined : reviewOf(activity, date.key)?.note, i18n)
		]),
		...(continuesBeyondList(activity) ? [texts.datesMore] : [])
	];
};

/** Past dates with their state and the next planned one; one row without a date. */
const documentationRows = (activity: Activity, today: string, now: string, i18n: I18n): string[][] => {
	const { m, t } = i18n;
	const texts = m.active;
	const level = activity.level
		? t(texts.counsellor.levelValue, { level: activity.level })
		: texts.counsellor.noLevel;
	const details = [
		activity.title,
		...(isSeries(activity) ? [t(texts.repeatLine, { repeat: ruleText(activity, i18n) })] : []),
		...(activity.companion ? [t(texts.companionLine, { companion: activity.companion })] : [])
	].join('\n');
	if (!activity.date) {
		return [[details, texts.noDate, level, '']];
	}
	const dates = listedDates(activity, today).map((date) => ({
		date,
		status: dateStatus(activity, date, today, now)
	}));
	const firstPlanned = dates.findIndex(({ status }) => status === 'planned');
	return dates
		.filter(({ status }, index) => status !== 'planned' || index === firstPlanned)
		.map(({ date, status }, index) => [
			index === 0 ? details : activity.title,
			dateDescription(date, activity, i18n),
			level,
			[
				dateStatusText(status, i18n),
				...noteLines(date.skipped ? undefined : reviewOf(activity, date.key)?.note, i18n)
			].join('\n')
		]);
};

const CALENDAR_PAST_DAYS = 7;
const CALENDAR_FUTURE_DAYS = 90;

const todayIn = (now: Date, timeZone: string) =>
	new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
		now
	);

export const active: ServerTool = {
	id: 'active',
	kinds: {
		[ACTIVITY_KIND]: { schema: activitySchema, max: MAX_ACTIVITIES }
	},
	options: {
		intro: {
			type: 'string',
			title: 'Einleitung',
			description: 'Ersetzt den Text unter „Wobei hilft Ihnen die Übung?“. Leer lassen für den Standardtext.',
			maxLength: 2000,
			format: 'textarea',
			default: ''
		}
	},
	exportPdf(pdf, { entries, i18n }) {
		const { m, t } = i18n;
		const texts = m.active;
		const activities = activitiesOf(entries);
		if (activities.length === 0) {
			pdf.paragraph(texts.empty, { muted: true });
			return;
		}
		const today = localToday();
		const now = localTime();
		pdf.heading(texts.listTitle);
		for (const { data } of activities) {
			pdf.subheading(data.title);
			const details = [
				t(texts.nextLine, { next: nextLabel(data, today, i18n) }),
				t(texts.repeatLine, { repeat: ruleText(data, i18n) }),
				t(texts.companionLine, { companion: data.companion ?? texts.noCompanion }),
				...(data.level ? [t(texts.levelLine, { level: data.level })] : []),
				...(isSeries(data) ? seriesLines(data, today, now, i18n) : reviewLines(data, today, now, i18n))
			];
			pdf.paragraph(details.join('\n'));
		}
	},
	exportDocumentation(writer, { entries, i18n }) {
		const { m } = i18n;
		const activities = activitiesOf(entries);
		if (activities.length === 0) {
			writer.paragraph(m.active.empty, { muted: true });
			return;
		}
		const today = localToday();
		const now = localTime();
		writer.table(
			[
				{ label: m.documentation.activity, width: 3 },
				{ label: m.documentation.date, width: 2 },
				{ label: m.active.counsellor.level, width: 1 },
				{ label: m.documentation.status, width: 2 }
			],
			activities.flatMap(({ data }) => documentationRows(data, today, now, i18n))
		);
	},
	demo: ({ m }) => {
		const today = new Date().toISOString().slice(0, 10);
		return [
			{
				kind: ACTIVITY_KIND,
				data: {
					title: m.active.demo.walk,
					date: addDays(today, 1),
					time: '18:00',
					repeat: 'weekly',
					until: defaultUntil(addDays(today, 1)),
					companion: 'Marie',
					level: 2
				}
			},
			{
				kind: ACTIVITY_KIND,
				data: {
					title: m.active.demo.cinema,
					date: addDays(today, 3),
					time: '20:00',
					repeat: 'none',
					companion: 'Peter, Marie',
					level: 1
				}
			},
			{ kind: ACTIVITY_KIND, data: { title: m.active.demo.book, repeat: 'none' } }
		];
	},
	calendar({ entries, now, timeZone }) {
		const today = todayIn(now, timeZone);
		const result: CalendarEntry[] = [];
		for (const entry of activitiesOf(entries)) {
			const dates = datesBetween(
				entry.data,
				addDays(today, -CALENDAR_PAST_DAYS),
				addDays(today, CALENDAR_FUTURE_DAYS)
			);
			for (const date of dates) {
				result.push({
					id: `active-${entry.id}-${date.key}`,
					kind: 'reminder',
					title: localized(() => date.title),
					...(date.time
						? { start: zonedIso(date.day, date.time, timeZone), allDay: false }
						: { start: `${date.day}T00:00:00.000Z`, allDay: true })
				});
			}
		}
		return result;
	}
};
