import type { Entry } from './api.ts';
import type { ToolId } from './catalog.ts';
import { addDays, daysBetween, weekday, weekStart } from './days.ts';

/**
 * Planned activities belong to the tool `active`; both diaries show them. They read the same
 * records through the core (`linked` in the tool's answer), so this module is the one place that
 * knows their shape, for the owning tool and for the readers.
 *
 * A repeating activity is stored as its rule plus exceptions (cancelled and changed dates); its
 * dates are expanded when they are listed. A date is identified by its `key`, the day the rule
 * gives it, even when it was moved; answers (`reviews`) and exceptions refer to that key.
 */
export const ACTIVITY_TOOL: ToolId = 'active';
export const ACTIVITY_KIND = 'activity';

export const REPEATS = ['none', 'daily', 'weekly', 'custom'] as const;
export type Repeat = (typeof REPEATS)[number];

/**
 * How "individuell" repeats: every n days, every n weeks on chosen weekdays, or on single chosen
 * dates. Activities from before the rule was asked have no `custom` and repeat on `dates`.
 */
export const CUSTOM_KINDS = ['days', 'weeks', 'dates'] as const;
export type CustomKind = (typeof CUSTOM_KINDS)[number];

/** ISO weekdays, 1 = Monday … 7 = Sunday. */
export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** A series without an end given by the client ends after this many weeks. */
export const DEFAULT_SERIES_WEEKS = 12;

/** How challenging the client expects the activity to be, 1 ("sehr leicht") to 5 ("sehr herausfordernd"). */
export const LEVELS = [1, 2, 3, 4, 5] as const;
export type Level = (typeof LEVELS)[number];

/** The answer to "did it take place?" for one past date; no answer means "offen". */
export const OUTCOMES = ['done', 'partly', 'not'] as const;
export type Outcome = (typeof OUTCOMES)[number];

export interface Review {
	/** The key of the date. */
	day: string;
	outcome: Outcome;
	note?: string;
}

/** One date of a series changed on its own: where and when it takes place and what it is. */
export interface DateChange {
	/** The key of the date. */
	day: string;
	date: string;
	time?: string;
	title: string;
	companion?: string;
	level?: Level;
}

export interface Activity {
	title: string;
	/** First (or only) day, `YYYY-MM-DD`; activities may have no date at all. */
	date?: string;
	/** `HH:MM` */
	time?: string;
	repeat: Repeat;
	/** With `custom`; missing means `dates`. */
	custom?: CustomKind;
	/** With `custom` `days` or `weeks`: every how many days or weeks. */
	every?: number;
	/** With `custom` `weeks`. */
	weekdays?: Weekday[];
	/** With `custom` `dates`: the further days besides `date`. */
	dates?: string[];
	/** Last day of a series, inclusive. */
	until?: string;
	/** Number of dates of a series, cancelled ones included (as `COUNT` in iCalendar). */
	count?: number;
	/** Keys of cancelled dates. */
	skipped?: string[];
	changes?: DateChange[];
	companion?: string;
	/** Missing on activities planned before the level was asked. */
	level?: Level;
	/** One per past date the client answered for, by key. */
	reviews?: Review[];
}

/** One date of an activity as it takes place. */
export interface ActivityDate {
	key: string;
	day: string;
	time?: string;
	title: string;
	companion?: string;
	level?: Level;
	changed: boolean;
}

export interface Occurrence {
	day: string;
	time?: string;
	/** The activity as it is on this date. */
	activity: Activity;
	id: string;
}

/** Generated keys stop here, so that an endless series stays cheap to expand. */
const MAX_KEYS = 5000;
/** Keys of a series without an end are generated this far beyond the asked period, for moved dates. */
const OPEN_END_MARGIN_DAYS = 366;

export const isoWeekday = (day: string): Weekday => (weekday(day) || 7) as Weekday;

export const customKindOf = (activity: Activity): CustomKind => activity.custom ?? 'dates';

export const isSeries = (activity: Activity): boolean => Boolean(activity.date) && activity.repeat !== 'none';

/** Whether the series repeats by a rule, so that it has an end and can be split. */
export const isRuleSeries = (activity: Activity): boolean =>
	isSeries(activity) && !(activity.repeat === 'custom' && customKindOf(activity) === 'dates');

/** The weekdays of a weekly series, the weekday of its first day when none are chosen. */
export const weekdaysOf = (activity: Activity): Weekday[] =>
	activity.weekdays?.length ? activity.weekdays : activity.date ? [isoWeekday(activity.date)] : [];

/** The default last day of a series that starts on `date`. */
export const defaultUntil = (date: string): string => addDays(date, DEFAULT_SERIES_WEEKS * 7 - 1);

/** The days the rule gives, from the first on, up to `horizon` when the series has no end. */
const ruleKeys = (activity: Activity, horizon: string): string[] => {
	const { date } = activity;
	if (activity.repeat === 'custom' && customKindOf(activity) === 'dates') {
		return [...new Set([date, ...(activity.dates ?? [])].filter((d): d is string => Boolean(d)))].sort();
	}
	if (!date) {
		return [];
	}
	if (activity.repeat === 'none') {
		return [date];
	}
	const last = activity.until ?? (activity.count ? undefined : horizon);
	const limit = Math.min(activity.count ?? MAX_KEYS, MAX_KEYS);
	const within = (day: string) => !last || day <= last;
	const keys: string[] = [];
	if (activity.repeat === 'custom' && customKindOf(activity) === 'weeks') {
		const every = activity.every ?? 1;
		const days = new Set(weekdaysOf(activity));
		const firstWeek = weekStart(date);
		for (let day = date; within(day) && keys.length < limit; day = addDays(day, 1)) {
			const week = daysBetween(firstWeek, weekStart(day)) / 7;
			if (week % every === 0 && days.has(isoWeekday(day))) {
				keys.push(day);
			}
			if (daysBetween(date, day) > MAX_KEYS * 7) {
				break;
			}
		}
		return keys;
	}
	const step = activity.repeat === 'daily' ? 1 : activity.repeat === 'weekly' ? 7 : (activity.every ?? 1);
	for (let day = date; within(day) && keys.length < limit; day = addDays(day, step)) {
		keys.push(day);
	}
	return keys;
};

const asDate = (activity: Activity, key: string): ActivityDate => {
	const change = activity.changes?.find((c) => c.day === key);
	if (change) {
		return {
			key,
			day: change.date,
			time: change.time,
			title: change.title,
			companion: change.companion,
			level: change.level,
			changed: true
		};
	}
	return {
		key,
		day: key,
		time: activity.time,
		title: activity.title,
		companion: activity.companion,
		level: activity.level,
		changed: false
	};
};

const byDayAndTime = (a: { day: string; time?: string }, b: { day: string; time?: string }) =>
	(a.day + (a.time ?? '')).localeCompare(b.day + (b.time ?? ''));

/** The keys of the series, cancelled ones included, up to `horizon` when it has no end. */
export const seriesKeys = (activity: Activity, horizon: string): string[] => ruleKeys(activity, horizon);

/** The dates of the activity that take place in `[from, to]`, by day and time. */
export const datesBetween = (activity: Activity, from: string, to: string): ActivityDate[] => {
	const skipped = new Set(activity.skipped ?? []);
	return ruleKeys(activity, addDays(to, OPEN_END_MARGIN_DAYS))
		.filter((key) => !skipped.has(key))
		.map((key) => asDate(activity, key))
		.filter(({ day }) => day >= from && day <= to)
		.sort(byDayAndTime);
};

/** Whether the series ends by itself (an end date, a number of dates or single chosen dates). */
export const hasEnd = (activity: Activity): boolean =>
	!isRuleSeries(activity) || Boolean(activity.until || activity.count);

/**
 * All dates of the activity with the cancelled ones (`skipped: true`), by day; a series without an
 * end up to `openEnd`.
 */
export const allDates = (activity: Activity, openEnd: string): Array<ActivityDate & { skipped: boolean }> => {
	const skipped = new Set(activity.skipped ?? []);
	return ruleKeys(activity, openEnd)
		.map((key) => ({ ...asDate(activity, key), skipped: skipped.has(key) }))
		.sort(byDayAndTime);
};

/** The days in `[from, to]` on which the activity takes place. */
export const occurrenceDays = (activity: Activity, from: string, to: string): string[] =>
	datesBetween(activity, from, to).map(({ day }) => day);

/** The next date (from `today` on) the activity takes place, or null. */
export const nextDate = (activity: Activity, today: string): ActivityDate | null => {
	if (!activity.date) {
		return null;
	}
	if (!isSeries(activity)) {
		return datesBetween(activity, today, '9999-01-01')[0] ?? null;
	}
	const from = activity.date > today ? activity.date : today;
	for (const span of [31, 366, 3660]) {
		const found = datesBetween(activity, today, addDays(from, span))[0];
		if (found) {
			return found;
		}
	}
	return null;
};

/** The next day (from `today` on) the activity takes place, or null. */
export const nextOccurrence = (activity: Activity, today: string): string | null =>
	nextDate(activity, today)?.day ?? null;

export const activitiesOf = (entries: Entry[] | undefined): Array<Entry<Activity>> =>
	(entries ?? []).filter((e): e is Entry<Activity> => e.kind === ACTIVITY_KIND);

const activityOn = (activity: Activity, date: ActivityDate): Activity => ({
	...activity,
	title: date.title,
	time: date.time,
	companion: date.companion,
	level: date.level
});

/** All occurrences of the activities in `[from, to]`, by day and time. */
export const occurrencesBetween = (entries: Entry[] | undefined, from: string, to: string): Occurrence[] =>
	activitiesOf(entries)
		.flatMap((entry) =>
			datesBetween(entry.data, from, to).map((date) => ({
				day: date.day,
				time: date.time,
				activity: activityOn(entry.data, date),
				id: `${entry.id}:${date.key}`
			}))
		)
		.sort(byDayAndTime);

/** Whether the date has passed: an earlier day, or today once its time is reached. */
export const isPast = (date: ActivityDate, today: string, now: string): boolean =>
	date.day < today || (date.day === today && Boolean(date.time && date.time <= now));

/**
 * The latest date of the activity that has passed: an earlier day, or today once its time is
 * reached. Activities without a time count from the next day, as they may still happen today.
 */
export const lastPastDate = (activity: Activity, today: string, now: string): ActivityDate | null =>
	datesBetween(activity, '0000-01-01', today)
		.filter((date) => isPast(date, today, now))
		.at(-1) ?? null;

/** The key of the latest date that has passed, see `lastPastDate`. */
export const lastPastDay = (activity: Activity, today: string, now: string): string | null =>
	lastPastDate(activity, today, now)?.key ?? null;

export const reviewOf = (activity: Activity, day: string): Review | undefined =>
	activity.reviews?.find((review) => review.day === day);

/** The reviews with `review` put in place of an earlier one for the same day, newest first. */
export const withReview = (activity: Activity, review: Review, max: number): Review[] =>
	[review, ...(activity.reviews ?? []).filter((r) => r.day !== review.day)]
		.sort((a, b) => b.day.localeCompare(a.day))
		.slice(0, max);

const withoutEmpty = (activity: Activity): Activity => {
	const result = { ...activity };
	for (const key of ['skipped', 'changes', 'reviews'] as const) {
		if (!result[key]?.length) {
			delete result[key];
		}
	}
	return result;
};

/** Only the date `key` cancelled. */
export const skipDate = (activity: Activity, key: string): Activity =>
	withoutEmpty({
		...activity,
		skipped: [...new Set([...(activity.skipped ?? []), key])].sort(),
		changes: activity.changes?.filter((c) => c.day !== key),
		reviews: activity.reviews?.filter((r) => r.day !== key)
	});

/** Only the date `key` changed; a change back to the series' own values removes the exception. */
export const changeDate = (activity: Activity, change: DateChange): Activity => {
	const same =
		change.date === change.day &&
		change.time === activity.time &&
		change.title === activity.title &&
		change.companion === activity.companion &&
		change.level === activity.level;
	return withoutEmpty({
		...activity,
		changes: [
			...(activity.changes ?? []).filter((c) => c.day !== change.day),
			...(same ? [] : [change])
		].sort((a, b) => a.day.localeCompare(b.day))
	});
};

/** The series ended before the date `key`, or null when nothing is left before it. */
export const endBefore = (activity: Activity, key: string): Activity | null => {
	const before = (day: string) => day < key;
	if (!activity.date || activity.date >= key) {
		return null;
	}
	const keys = ruleKeys(activity, key).filter(before);
	if (keys.length === 0) {
		return null;
	}
	const ended: Activity = {
		...activity,
		skipped: activity.skipped?.filter(before),
		changes: activity.changes?.filter((c) => before(c.day)),
		reviews: activity.reviews?.filter((r) => before(r.day))
	};
	if (customKindOf(activity) === 'dates' && activity.repeat === 'custom') {
		ended.dates = activity.dates?.filter(before);
	} else {
		delete ended.count;
		ended.until = addDays(key, -1);
	}
	return withoutEmpty(ended);
};

/** The number of dates a counted series has left from `key` on. */
export const countFrom = (activity: Activity, key: string): number | undefined =>
	activity.count === undefined
		? undefined
		: activity.count - ruleKeys(activity, key).filter((day) => day < key).length;

/**
 * `next` as the series from `key` on: the exceptions and answers of the old series from that date
 * on stay where its new rule still has their date.
 */
export const continueFrom = (activity: Activity, key: string, next: Activity): Activity => {
	const keys = new Set(ruleKeys(next, addDays(key, OPEN_END_MARGIN_DAYS * 10)));
	const keep = (day: string) => day >= key && keys.has(day);
	return withoutEmpty({
		...next,
		skipped: activity.skipped?.filter(keep),
		changes: activity.changes?.filter((c) => keep(c.day)),
		reviews: activity.reviews?.filter((r) => keep(r.day))
	});
};
