import type { Entry } from './api.ts';
import type { ToolId } from './catalog.ts';
import { addDays, daysBetween } from './days.ts';

/**
 * Planned activities belong to the tool `active`; both diaries show them. They read the same
 * records through the core (`linked` in the tool's answer), so this module is the one place that
 * knows their shape, for the owning tool and for the readers.
 */
export const ACTIVITY_TOOL: ToolId = 'active';
export const ACTIVITY_KIND = 'activity';

export const REPEATS = ['none', 'daily', 'weekly', 'custom'] as const;
export type Repeat = (typeof REPEATS)[number];

/** How challenging the client expects the activity to be, 1 ("sehr leicht") to 5 ("sehr herausfordernd"). */
export const LEVELS = [1, 2, 3, 4, 5] as const;
export type Level = (typeof LEVELS)[number];

/** The answer to "did it take place?" for one past date; no answer means "offen". */
export const OUTCOMES = ['done', 'partly', 'not'] as const;
export type Outcome = (typeof OUTCOMES)[number];

export interface Review {
	day: string;
	outcome: Outcome;
	note?: string;
}

export interface Activity {
	title: string;
	/** First (or only) day, `YYYY-MM-DD`; activities may have no date at all. */
	date?: string;
	/** `HH:MM` */
	time?: string;
	repeat: Repeat;
	/** With `custom`: the further days besides `date`. */
	dates?: string[];
	companion?: string;
	/** Missing on activities planned before the level was asked. */
	level?: Level;
	/** One per past date the client answered for, by day. */
	reviews?: Review[];
}

export interface Occurrence {
	day: string;
	time?: string;
	activity: Activity;
	id: string;
}

const customDays = (activity: Activity): string[] =>
	[...new Set([activity.date, ...(activity.dates ?? [])].filter((d): d is string => Boolean(d)))].sort();

/** The days in `[from, to]` on which the activity takes place. */
export const occurrenceDays = (activity: Activity, from: string, to: string): string[] => {
	const { date } = activity;
	if (activity.repeat === 'custom') {
		return customDays(activity).filter((day) => day >= from && day <= to);
	}
	if (!date || date > to) {
		return [];
	}
	if (activity.repeat === 'none') {
		return date >= from ? [date] : [];
	}
	const step = activity.repeat === 'daily' ? 1 : 7;
	const offset = Math.max(0, Math.ceil(daysBetween(date, from) / step)) * step;
	const days: string[] = [];
	for (let day = addDays(date, offset); day <= to; day = addDays(day, step)) {
		days.push(day);
	}
	return days;
};

/** The next day (from `today` on) the activity takes place, or null. */
export const nextOccurrence = (activity: Activity, today: string): string | null => {
	if (activity.repeat === 'custom') {
		return customDays(activity).find((day) => day >= today) ?? null;
	}
	return (
		occurrenceDays(activity, today, addDays(today, 7))[0] ??
		(activity.date && activity.date >= today ? activity.date : null)
	);
};

export const activitiesOf = (entries: Entry[] | undefined): Array<Entry<Activity>> =>
	(entries ?? []).filter((e): e is Entry<Activity> => e.kind === ACTIVITY_KIND);

/** All occurrences of the activities in `[from, to]`, by day and time. */
export const occurrencesBetween = (entries: Entry[] | undefined, from: string, to: string): Occurrence[] =>
	activitiesOf(entries)
		.flatMap((entry) =>
			occurrenceDays(entry.data, from, to).map((day) => ({
				day,
				time: entry.data.time,
				activity: entry.data,
				id: `${entry.id}:${day}`
			}))
		)
		.sort((a, b) => (a.day + (a.time ?? '')).localeCompare(b.day + (b.time ?? '')));

/**
 * The latest date of the activity that has passed: an earlier day, or today once its time is
 * reached. Activities without a time count from the next day, as they may still happen today.
 */
export const lastPastDay = (activity: Activity, today: string, now: string): string | null => {
	const first = activity.repeat === 'custom' ? customDays(activity)[0] : activity.date;
	if (!first || first > today) {
		return null;
	}
	const days = occurrenceDays(activity, first, today);
	const last = days.at(-1);
	if (last === today && !(activity.time && activity.time <= now)) {
		return days.at(-2) ?? null;
	}
	return last ?? null;
};

export const reviewOf = (activity: Activity, day: string): Review | undefined =>
	activity.reviews?.find((review) => review.day === day);

/** The reviews with `review` put in place of an earlier one for the same day, newest first. */
export const withReview = (activity: Activity, review: Review, max: number): Review[] =>
	[review, ...(activity.reviews ?? []).filter((r) => r.day !== review.day)]
		.sort((a, b) => b.day.localeCompare(a.day))
		.slice(0, max);
