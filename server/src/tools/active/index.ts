import { z } from 'zod';
import type { Activity } from '../../../../shared/activities.ts';
import {
	ACTIVITY_KIND,
	activitiesOf,
	lastPastDay,
	LEVELS,
	OUTCOMES,
	REPEATS,
	reviewOf
} from '../../../../shared/activities.ts';
import { addDays, formatDayLong, isDay, localTime, localToday } from '../../../../shared/days.ts';
import { localized, type I18n } from '../../../../shared/i18n/index.ts';
import {
	MAX_ACTIVITIES,
	MAX_COMPANION_LENGTH,
	MAX_CUSTOM_DATES,
	MAX_REVIEW_NOTE_LENGTH,
	MAX_REVIEWS,
	MAX_TITLE_LENGTH,
	nextLabel,
	upcomingDays
} from '../../../../shared/tools/active.ts';
import type { CalendarEntry, ServerTool } from '../types.ts';

const day = z.string().refine(isDay, 'invalid day');
const optionalText = (max: number) =>
	z
		.string()
		.trim()
		.max(max)
		.optional()
		.transform((value) => value || undefined);

const reviewSchema = z.object({
	day,
	outcome: z.enum(OUTCOMES),
	note: optionalText(MAX_REVIEW_NOTE_LENGTH)
});

export const activitySchema = z
	.object({
		title: z.string().trim().min(1).max(MAX_TITLE_LENGTH),
		date: z
			.union([day, z.literal('')])
			.optional()
			.transform((value) => value || undefined),
		time: z
			.union([z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), z.literal('')])
			.optional()
			.transform((value) => value || undefined),
		repeat: z.enum(REPEATS).default('none'),
		dates: z.array(day).max(MAX_CUSTOM_DATES).optional(),
		companion: optionalText(MAX_COMPANION_LENGTH),
		level: z.literal(LEVELS).optional(),
		reviews: z.array(reviewSchema).max(MAX_REVIEWS).optional()
	})
	.refine((activity) => activity.date || (activity.repeat === 'none' && !activity.time), {
		message: 'a time or a repetition needs a date'
	})
	.transform(({ dates, reviews, ...rest }): Activity => {
		const activity = rest as Activity;
		const further =
			activity.repeat === 'custom' ? [...new Set(dates ?? [])].filter((d) => d !== activity.date).sort() : [];
		const answered = [...new Map((reviews ?? []).map((review) => [review.day, review])).values()].sort(
			(a, b) => b.day.localeCompare(a.day)
		);
		return {
			...activity,
			...(further.length ? { dates: further } : {}),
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

/** The answered dates, newest first, and the latest past date as "offen" while unanswered. */
const reviewLines = (activity: Activity, today: string, now: string, { lang, m, t }: I18n): string[] => {
	const texts = m.active;
	const pastDay = lastPastDay(activity, today, now);
	const open = pastDay && !reviewOf(activity, pastDay) ? [{ day: pastDay, outcome: 'open' as const }] : [];
	return [...open, ...(activity.reviews ?? [])].flatMap((review) => [
		t(texts.reviewLine, { day: formatDayLong(review.day, lang), outcome: texts.outcomes[review.outcome] }),
		...('note' in review && review.note ? [t(texts.reviewNoteLine, { note: review.note })] : [])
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
		const { lang, m, t } = i18n;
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
				t(texts.repeatLine, { repeat: texts.repeatOptions[data.repeat] }),
				...(data.repeat === 'custom' && data.dates?.length
					? [
							t(texts.furtherDatesLine, {
								dates: data.dates.map((day) => formatDayLong(day, lang)).join('; ')
							})
						]
					: []),
				t(texts.companionLine, { companion: data.companion ?? texts.noCompanion }),
				...(data.level ? [t(texts.levelLine, { level: data.level })] : []),
				...reviewLines(data, today, now, i18n)
			];
			pdf.paragraph(details.join('\n'));
		}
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
		const from = addDays(todayIn(now, timeZone), -CALENDAR_PAST_DAYS);
		const result: CalendarEntry[] = [];
		for (const entry of activitiesOf(entries)) {
			const { data } = entry;
			for (const occurrence of upcomingDays(data, from, CALENDAR_PAST_DAYS + CALENDAR_FUTURE_DAYS)) {
				result.push({
					id: `active-${entry.id}-${occurrence}`,
					kind: 'reminder',
					title: localized(() => data.title),
					...(data.time
						? { start: zonedIso(occurrence, data.time, timeZone), allDay: false }
						: { start: `${occurrence}T00:00:00.000Z`, allDay: true })
				});
			}
		}
		return result;
	}
};
