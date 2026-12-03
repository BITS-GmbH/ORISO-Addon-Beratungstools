import {
	countFrom,
	customKindOf,
	defaultUntil,
	isoWeekday,
	weekdaysOf,
	type Activity,
	type ActivityDate,
	type CustomKind,
	type Level,
	type Repeat,
	type Weekday
} from '../../../../shared/activities.ts';
import { addDays, formatDay } from '../../../../shared/days.ts';
import type { I18n } from '../../../../shared/i18n/index.ts';
import { MAX_COUNT, MAX_EVERY, MAX_SERIES_DAYS } from '../../../../shared/tools/active.ts';

export type EndKind = 'until' | 'count';

export interface Draft {
	title: string;
	date: string;
	time: string;
	repeat: Repeat;
	custom: CustomKind;
	every: number | null;
	weekdays: Weekday[];
	dates: string[];
	end: EndKind;
	until: string;
	count: number | null;
	companion: string;
	level: Level | null;
}

export const EMPTY: Draft = {
	title: '',
	date: '',
	time: '',
	repeat: 'none',
	custom: 'weeks',
	every: 1,
	weekdays: [],
	dates: [],
	end: 'until',
	until: '',
	count: null,
	companion: '',
	level: null
};

/** The form for the activity, or for its date `date` with the series' end counted from there. */
export const draftOf = (activity: Activity, date?: ActivityDate): Draft => {
	const count = date ? countFrom(activity, date.key) : activity.count;
	return {
		title: date?.title ?? activity.title,
		date: date?.day ?? activity.date ?? '',
		time: (date ? date.time : activity.time) ?? '',
		repeat: activity.repeat,
		custom: activity.repeat === 'custom' ? customKindOf(activity) : 'weeks',
		every: activity.every ?? 1,
		weekdays: activity.repeat === 'custom' ? weekdaysOf(activity) : [],
		dates: activity.dates ?? [],
		end: count ? 'count' : 'until',
		until: activity.until ?? '',
		count: count ?? null,
		companion: (date ? date.companion : activity.companion) ?? '',
		level: (date ? date.level : activity.level) ?? null
	};
};

/** Whether the draft repeats by a rule, so that it has an end. */
export const hasRule = (draft: Draft): boolean =>
	draft.repeat !== 'none' && !(draft.repeat === 'custom' && draft.custom === 'dates');

/** The weekdays the draft repeats on, the weekday of its date while none is chosen. */
export const draftWeekdays = (draft: Draft): Weekday[] =>
	draft.weekdays.length ? draft.weekdays : draft.date ? [isoWeekday(draft.date)] : [];

/** What is wrong with the draft, or null. */
export const problemOf = (draft: Draft, { m, t, lang }: I18n): string | null => {
	const texts = m.active;
	if (!draft.title.trim()) {
		return texts.missingTitle;
	}
	if (!draft.date && (draft.time || draft.repeat !== 'none')) {
		return texts.missingDate;
	}
	if (hasRule(draft)) {
		if (draft.repeat === 'custom' && (!draft.every || draft.every < 1 || draft.every > MAX_EVERY)) {
			return t(texts.invalidEvery, { max: MAX_EVERY });
		}
		if (draft.end === 'count' && (!draft.count || draft.count < 1 || draft.count > MAX_COUNT)) {
			return t(texts.invalidCount, { max: MAX_COUNT });
		}
		const latest = addDays(draft.date, MAX_SERIES_DAYS);
		if (draft.end === 'until' && draft.until && (draft.until < draft.date || draft.until > latest)) {
			return t(texts.invalidUntil, { date: formatDay(latest, lang) });
		}
	}
	if (!draft.level) {
		return texts.missingLevel;
	}
	return null;
};

/** The activity the draft describes, without answers and exceptions. */
export const activityOf = (draft: Draft): Activity => {
	const rule = hasRule(draft);
	const custom = draft.repeat === 'custom';
	return {
		title: draft.title.trim(),
		repeat: draft.date ? draft.repeat : 'none',
		...(draft.date ? { date: draft.date } : {}),
		...(draft.date && draft.time ? { time: draft.time } : {}),
		...(custom ? { custom: draft.custom } : {}),
		...(custom && draft.custom !== 'dates' ? { every: draft.every ?? 1 } : {}),
		...(custom && draft.custom === 'weeks' ? { weekdays: draftWeekdays(draft) } : {}),
		...(custom && draft.custom === 'dates' && draft.dates.length ? { dates: draft.dates } : {}),
		...(rule && draft.end === 'count' && draft.count ? { count: draft.count } : {}),
		...(rule && draft.end === 'until' ? { until: draft.until || defaultUntil(draft.date) } : {}),
		...(draft.companion.trim() ? { companion: draft.companion.trim() } : {}),
		...(draft.level ? { level: draft.level } : {})
	};
};
