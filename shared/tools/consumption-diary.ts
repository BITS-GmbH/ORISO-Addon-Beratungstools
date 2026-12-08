import type { Entry } from '../api.ts';
import { addDays, daysBetween, formatMinutes, formatPeriod } from '../days.ts';
import type { I18n, Messages } from '../i18n/index.ts';

export const TOPIC_IDS = ['alcohol', 'cannabis', 'gambling', 'media'] as const;
export type TopicId = (typeof TOPIC_IDS)[number];

/** A consumption area the client created: `c-` and a few lowercase letters or digits. */
export type CustomId = `c-${string}`;
/** A built-in topic or a custom area. */
export type AreaId = TopicId | CustomId;

/**
 * Kinds: the chosen areas with the custom ones (one keyed record), the yes/no answer per day and
 * area, the entries (phases) and the day's summary ("Resümee des Tages") per day.
 */
export const TOPICS_KIND = 'topics';
export const TOPICS_KEY = 'main';
export const SUMMARY_KIND = 'day-summary';
export const PHASE_KIND = 'phase';
export const DAY_NOTE_KIND = 'day-note';

export const MAX_TEXT_LENGTH = 2000;
export const MAX_ITEMS = 30;
export const MAX_PHASES = 3000;
export const MAX_COUNT = 99;
export const MAX_MINUTES = 24 * 60;
export const MAX_AMOUNT = 100000;
export const MAX_CUSTOM_AREAS = 20;
export const MAX_AREA_NAME = 60;
export const MAX_ACTIVITY_LENGTH = 200;
/** Longest period of the "Verlauf". */
export const MAX_HISTORY_DAYS = 366;

export const CUSTOM_ID_PATTERN = /^c-[a-z0-9]{4,24}$/;

export const SUBSTANCE_UNITS = ['g', 'mg', 'tablet', 'ml', 'piece', 'paper', 'euro', 'cigarette'] as const;
export type SubstanceUnit = (typeof SUBSTANCE_UNITS)[number];

export const summaryKey = (day: string, area: string): string => `${day}_${area}`;

export const isTopic = (value: string): value is TopicId => (TOPIC_IDS as readonly string[]).includes(value);
export const isCustomId = (value: string): value is CustomId => CUSTOM_ID_PATTERN.test(value);
export const isArea = (value: string): value is AreaId => isTopic(value) || isCustomId(value);

export const newCustomId = (): CustomId => `c-${Math.random().toString(36).slice(2, 10).padEnd(8, '0')}`;

export interface CustomArea {
	id: CustomId;
	type: 'substance' | 'behaviour';
	name: string;
	/** Substances only; chosen when the area is created. */
	unit?: SubstanceUnit;
	/** Deleted by the client: hidden, its entries are kept but not shown. */
	deleted?: boolean;
}

export interface Topics {
	topics: AreaId[];
	custom?: CustomArea[];
}

export interface DaySummary {
	topic: AreaId;
	consumed: boolean;
}

/** "Resümee des Tages", one per day for all areas. */
export interface DayNote {
	rating?: string;
	plan?: string;
}

export interface AlcoholItem {
	drink: DrinkId;
	size: string;
	count: number;
}

export interface CannabisItem {
	unit: 'joint' | 'bong' | 'other';
	count: number;
	text?: string;
}

/** Gambling, media and behaviour: what and for how long. */
export interface DurationItem {
	activity: string;
	minutes: number;
}

interface PhaseBase {
	start?: string;
	end?: string;
	context?: string;
	trigger?: string;
}

export type SubstancePhase = PhaseBase & { topic: CustomId; amount: number };
export type BehaviourPhase = PhaseBase & { topic: CustomId; items: DurationItem[] };

export type Phase =
	| (PhaseBase & { topic: 'alcohol'; items: AlcoholItem[] })
	| (PhaseBase & { topic: 'cannabis'; items: CannabisItem[] })
	| (PhaseBase & { topic: 'gambling'; items: DurationItem[] })
	| (PhaseBase & { topic: 'media'; items: DurationItem[]; device?: string })
	| SubstancePhase
	| BehaviourPhase;

// Table 1 of the tool description: drinks, sizes and grams of alcohol. Sizes are stored as written
// here (German decimal comma); `sizeLabel` shows them for the language.
export const DRINKS = [
	{
		id: 'beer',
		percent: '4,8',
		sizes: [
			['0,2 l', 8],
			['0,33 l', 13],
			['0,5 l', 19],
			['1,0 l', 38]
		]
	},
	{
		id: 'wine',
		percent: '11',
		sizes: [
			['0,1 l', 9],
			['0,2 l', 18],
			['0,375 l', 34],
			['0,75 l', 68]
		]
	},
	{
		id: 'spirits',
		percent: '38',
		sizes: [
			['0,02 l / 2 cl', 6],
			['0,04 l / 4 cl', 12],
			['0,1 l', 30],
			['0,2 l', 60],
			['0,35 l', 105],
			['0,5 l', 150],
			['0,7 l', 210],
			['1,0 l', 300]
		]
	},
	{
		id: 'liqueur',
		percent: '20',
		sizes: [
			['0,02 l / 2 cl', 3],
			['0,04 l / 4 cl', 6],
			['0,1 l', 15],
			['0,2 l', 30],
			['0,35 l', 53],
			['0,5 l', 75],
			['0,7 l', 105],
			['1,0 l', 150]
		]
	},
	{
		id: 'beer-mix',
		percent: '2,5',
		sizes: [
			['0,33 l', 7],
			['0,5 l', 14]
		]
	},
	{ id: 'alcopop', percent: '5,6', sizes: [['0,275 l', 12]] }
] as const satisfies ReadonlyArray<{
	id: string;
	percent: string;
	sizes: ReadonlyArray<readonly [string, number]>;
}>;

export type DrinkId = (typeof DRINKS)[number]['id'];

export const DRINK_IDS = DRINKS.map((drink) => drink.id) as DrinkId[];

export const drinkOf = (id: string) => DRINKS.find((drink) => drink.id === id);

/** Grams of alcohol of one drink, or null for an unknown drink or size. */
export const gramsOf = (drink: string, size: string): number | null =>
	(drinkOf(drink)?.sizes as ReadonlyArray<readonly [string, number]> | undefined)?.find(
		([label]) => label === size
	)?.[1] ?? null;

/** A stored size such as "0,5 l" with the decimals of the language ("0.5 l" in English). */
export const sizeLabel = (size: string, { number }: I18n): string =>
	size.replace(/\d+(?:,\d+)?/g, (digits) =>
		number(Number(digits.replace(',', '.')), {
			minimumFractionDigits: digits.split(',')[1]?.length ?? 0
		})
	);

export interface ChoiceGroup<Group extends string = string> {
	id: Group;
	options: string[];
}

// Table 2 of the tool description; labels in `consumptionDiary.gameGroups` and `.games`.
export const GAMES = [
	{
		id: 'local',
		options: [
			'slot-arcade',
			'slot-gastro',
			'casino-small',
			'casino-large',
			'sports',
			'horses',
			'lottery',
			'other-local'
		]
	},
	{
		id: 'online',
		options: [
			'online-slots',
			'online-casino',
			'online-poker',
			'online-sports',
			'online-horses',
			'online-lottery',
			'online-other'
		]
	}
] as const satisfies ReadonlyArray<ChoiceGroup<keyof Messages['consumptionDiary']['gameGroups']>>;

// Labels in `consumptionDiary.mediaGroups` and `.media`.
export const MEDIA = [
	{
		id: 'games',
		options: ['action', 'shooter', 'rpg', 'strategy', 'sports-games', 'simulation', 'music-games', 'skill']
	},
	{ id: 'communication', options: ['chat', 'mail'] },
	{ id: 'social', options: ['social-watch', 'social-talk'] },
	{ id: 'surfing', options: ['research', 'shopping', 'magazines'] },
	{ id: 'more', options: ['streaming', 'porn', 'device', 'other-media'] }
] as const satisfies ReadonlyArray<ChoiceGroup<keyof Messages['consumptionDiary']['mediaGroups']>>;

export const GAME_IDS: string[] = GAMES.flatMap((group) => group.options);
export const MEDIA_IDS: string[] = MEDIA.flatMap((group) => group.options);

/** What an area records: the built-in topics have their own input, custom areas one of two. */
export type AreaKind = TopicId | 'substance' | 'behaviour';

export interface Area {
	id: AreaId;
	kind: AreaKind;
	/** The name a client gave a custom area; built-in topics take theirs from the catalogue. */
	name?: string;
	unit?: SubstanceUnit;
}

export const areaOf = (id: AreaId, custom: CustomArea[]): Area | undefined => {
	if (isTopic(id)) {
		return { id, kind: id };
	}
	const found = custom.find((area) => area.id === id);
	return found
		? {
				id,
				kind: found.type,
				name: found.name,
				...(found.type === 'substance' ? { unit: found.unit ?? 'piece' } : {})
			}
		: undefined;
};

/** Durations in minutes, counted per day for the "Verlauf". */
export const isDurationArea = (area: Area): boolean =>
	area.kind === 'gambling' || area.kind === 'media' || area.kind === 'behaviour';

export type AreaTexts = Messages['consumptionDiary']['topics']['alcohol'] & {
	contextHint?: string;
	triggerHint?: string;
};

/** The texts of an area: those of a built-in topic, or the templates for custom areas with its name. */
export const areaTexts = (area: Area, { m, t }: I18n): AreaTexts => {
	const texts = m.consumptionDiary;
	if (area.kind !== 'substance' && area.kind !== 'behaviour') {
		return texts.topics[area.kind];
	}
	const name = area.name ?? '';
	return Object.fromEntries(
		Object.entries(texts.custom[area.kind]).map(([key, value]) => [key, t(value, { name })])
	) as AreaTexts;
};

/** "1 Zigarette", "2,5 Gramm" */
export const amountLabel = (amount: number, unit: SubstanceUnit, { m, t }: I18n): string =>
	t(m.consumptionDiary.units[unit], { count: amount });

/** The label of a game or media activity; the id for an unknown one. */
export const activityLabel = (topic: 'gambling' | 'media', id: string, m: Messages): string => {
	const labels: Record<string, string> =
		topic === 'gambling' ? m.consumptionDiary.games : m.consumptionDiary.media;
	return labels[id] ?? id;
};

type Item = AlcoholItem | CannabisItem | DurationItem;

/** "5x 0,5 l Bier", "2x Joint", "Spielhalle, 1 Std. 30 Min." */
export const itemLabel = (kind: AreaKind, item: Item, i18n: I18n): string => {
	const { m, t, lang } = i18n;
	const texts = m.consumptionDiary;
	if (kind === 'alcohol') {
		const { drink, size, count } = item as AlcoholItem;
		const drinks: Record<string, string> = texts.drinks;
		return t(texts.items.alcohol, { count, size: sizeLabel(size, i18n), drink: drinks[drink] ?? drink });
	}
	if (kind === 'cannabis') {
		const { unit, count, text = '' } = item as CannabisItem;
		if (unit === 'other') {
			return (
				count > 1 ? t(texts.items.otherKindCount, { count, text }) : t(texts.items.otherKind, { text })
			).trim();
		}
		return t(texts.items.cannabis, { count, unit: texts.cannabisUnits[unit] });
	}
	const { activity, minutes } = item as DurationItem;
	return t(texts.items.duration, {
		activity: kind === 'gambling' || kind === 'media' ? activityLabel(kind, activity, m) : activity,
		duration: formatMinutes(minutes, lang)
	});
};

const itemsOf = (phase: Phase): Item[] => ('items' in phase ? phase.items : []);

const sameKind = (item: Item): string =>
	'drink' in item
		? `drink:${item.drink}:${item.size}`
		: 'unit' in item
			? `unit:${item.unit}:${item.unit === 'other' ? (item.text ?? '').trim().toLowerCase() : ''}`
			: `activity:${item.activity}`;

/** Items of the same drink and size, unit or activity added up, in the order they first appear. */
export const mergedItems = (items: Item[]): Item[] => {
	const merged = new Map<string, Item>();
	for (const item of items) {
		const key = sameKind(item);
		const known = merged.get(key);
		merged.set(
			key,
			!known
				? item
				: 'minutes' in known
					? { ...known, minutes: known.minutes + (item as DurationItem).minutes }
					: { ...known, count: known.count + (item as AlcoholItem | CannabisItem).count }
		);
	}
	return [...merged.values()];
};

/** What one entry records, in a few words. */
export const phaseLabel = (phase: Phase, area: Area, i18n: I18n): string => {
	if ('amount' in phase) {
		return amountLabel(phase.amount, area.unit ?? 'piece', i18n);
	}
	return (
		mergedItems(itemsOf(phase))
			.map((item) => itemLabel(area.kind, item, i18n))
			.join(', ') || i18n.m.consumptionDiary.phase.noItems
	);
};

export const phaseGrams = (phase: Phase): number =>
	phase.topic === 'alcohol'
		? phase.items.reduce((sum, item) => sum + (gramsOf(item.drink, item.size) ?? 0) * item.count, 0)
		: 0;

/** "19:00 bis 22:30 Uhr", "23:00 bis 01:00 Uhr (Folgetag)" when it ends before it starts, "19:00 Uhr" or nothing. */
export const timeRange = (phase: Phase, { m, t }: I18n): string => {
	const texts = m.consumptionDiary.phase;
	const { start, end } = phase;
	if (start && end) {
		return t(end < start ? texts.timeRangeOvernight : texts.timeRange, { start, end });
	}
	const time = start || end;
	return time ? t(texts.time, { time }) : '';
};

/**
 * The day's amount of an area as the "Verlauf" shows it: grams of alcohol, consumption units of
 * cannabis, the amount in the unit of a custom substance, minutes of gambling, media and behaviour.
 * Null when the entries carry no amount.
 */
export const dayAmount = (area: Area, phases: Phase[]): number | null => {
	if (phases.length === 0) {
		return null;
	}
	if (area.kind === 'alcohol') {
		return phases.reduce((sum, phase) => sum + phaseGrams(phase), 0);
	}
	if (area.kind === 'substance') {
		return phases.reduce((sum, phase) => sum + ('amount' in phase ? phase.amount : 0), 0);
	}
	const items = phases.flatMap(itemsOf);
	if (items.length === 0) {
		return null;
	}
	if (area.kind === 'cannabis') {
		return (items as CannabisItem[]).reduce((sum, item) => sum + item.count, 0);
	}
	return (items as DurationItem[]).reduce((sum, item) => sum + item.minutes, 0);
};

/** The day's sum for one area, as counsellors see it in the week grid. */
export const daySum = (area: Area, phases: Phase[], i18n: I18n): string => {
	const { m, t, number, lang } = i18n;
	const sums = m.consumptionDiary.sums;
	const amount = dayAmount(area, phases);
	if (amount === null) {
		return t(sums.phases, { count: phases.length });
	}
	if (area.kind === 'alcohol') {
		const drinks = phases.flatMap(itemsOf).reduce((sum, item) => sum + (item as AlcoholItem).count, 0);
		return t(sums.alcohol, {
			drinks: t(sums.drinks, { count: drinks }),
			grams: number(amount, { useGrouping: false })
		});
	}
	if (area.kind === 'substance') {
		return amountLabel(amount, area.unit ?? 'piece', i18n);
	}
	if (area.kind === 'cannabis') {
		const items = phases.flatMap(itemsOf) as CannabisItem[];
		const count = (unit: CannabisItem['unit']) =>
			items.filter((item) => item.unit === unit).reduce((sum, item) => sum + item.count, 0);
		return [
			count('joint') && t(sums.joints, { count: count('joint') }),
			count('bong') && t(sums.bongs, { count: count('bong') }),
			count('other') && t(sums.otherKind, { count: count('other') })
		]
			.filter(Boolean)
			.join(', ');
	}
	return formatMinutes(amount, lang);
};

/** The client's diary, grouped for the views and the exports. */
export interface DiaryData {
	/** The areas the client keeps (empty before the first start), built-in ones first. */
	chosen: AreaId[];
	/** Chosen areas and built-in topics with entries, for counsellors, the "Verlauf" and the export. */
	topics: AreaId[];
	/** All custom areas, deleted ones included (their entries stay hidden). */
	custom: CustomArea[];
	summaries: Map<string, Entry<DaySummary>>;
	phases: Array<Entry<Phase>>;
	notes: Map<string, Entry<DayNote>>;
}

const shown = (id: string, custom: CustomArea[]): id is AreaId =>
	isTopic(id) || custom.some((area) => area.id === id && !area.deleted);

/** The areas of the "Verlauf": the ones the client keeps; older diaries without a choice show all with entries. */
export const historyAreas = (diary: DiaryData): AreaId[] =>
	diary.chosen.length > 0 ? diary.chosen : diary.topics;

export const diaryOf = (entries: Entry[]): DiaryData => {
	const record = entries.find((e) => e.kind === TOPICS_KIND)?.data as Topics | undefined;
	const custom = Array.isArray(record?.custom) ? record.custom : [];
	const chosenIds: string[] = Array.isArray(record?.topics) ? record.topics : [];
	const summaries = new Map(
		entries
			.filter(
				(e): e is Entry<DaySummary> =>
					e.kind === SUMMARY_KIND && Boolean(e.day) && shown(String((e.data as DaySummary)?.topic), custom)
			)
			.map((e) => [summaryKey(e.day as string, e.data.topic), e])
	);
	const phases = entries
		.filter(
			(e): e is Entry<Phase> =>
				e.kind === PHASE_KIND && Boolean(e.day) && shown(String((e.data as Phase)?.topic), custom)
		)
		.sort((a, b) =>
			`${a.day}${a.data.start ?? a.data.end ?? ''}${a.createdAt}`.localeCompare(
				`${b.day}${b.data.start ?? b.data.end ?? ''}${b.createdAt}`
			)
		);
	const notes = new Map(
		entries
			.filter((e): e is Entry<DayNote> => e.kind === DAY_NOTE_KIND && Boolean(e.day))
			.map((e) => [e.day as string, e])
	);
	const order: AreaId[] = [...TOPIC_IDS, ...custom.filter((area) => !area.deleted).map((area) => area.id)];
	const used = new Set<string>([
		...chosenIds,
		...[...summaries.values()].map((e) => e.data.topic),
		...phases.map((e) => e.data.topic)
	]);
	return {
		chosen: order.filter((id) => chosenIds.includes(id)),
		topics: order.filter((id) => used.has(id)),
		custom,
		summaries,
		phases,
		notes
	};
};

export const areaIn = (diary: DiaryData, id: AreaId): Area =>
	areaOf(id, diary.custom) ?? { id, kind: 'behaviour' };

export const phasesOn = (diary: DiaryData, day: string, area: AreaId): Array<Entry<Phase>> =>
	diary.phases.filter((e) => e.day === day && e.data.topic === area);

/** Yes, no, or not answered: the answer, or yes when entries exist without one. */
export const consumedOn = (diary: DiaryData, day: string, area: AreaId): boolean | null =>
	diary.summaries.get(summaryKey(day, area))?.data.consumed ??
	(phasesOn(diary, day, area).length > 0 ? true : null);

/** Days with an answer, an entry or a summary, sorted. */
export const daysOf = (diary: DiaryData): string[] =>
	[
		...new Set([
			...[...diary.summaries.values()].map((e) => e.day),
			...diary.phases.map((e) => e.day),
			...[...diary.notes.values()].filter((e) => e.data.rating || e.data.plan).map((e) => e.day)
		])
	]
		.filter((day): day is string => Boolean(day))
		.sort();

export type DayState = 'consumed' | 'none' | 'empty';

export interface HistoryDay {
	day: string;
	state: DayState;
	/** The amount on a day with consumption; null without amount, 0 on a day without consumption. */
	value: number | null;
}

/** One value per day of the period for the "Verlauf"; days without an answer stay empty, not zero. */
export const historyOf = (diary: DiaryData, id: AreaId, from: string, to: string): HistoryDay[] => {
	const area = areaIn(diary, id);
	const length = Math.min(Math.max(daysBetween(from, to) + 1, 0), MAX_HISTORY_DAYS);
	return Array.from({ length }, (_, index) => {
		const day = addDays(from, index);
		const consumed = consumedOn(diary, day, id);
		if (consumed === null) {
			return { day, state: 'empty', value: null };
		}
		if (!consumed) {
			return { day, state: 'none', value: 0 };
		}
		return {
			day,
			state: 'consumed',
			value: dayAmount(
				area,
				phasesOn(diary, day, id).map((e) => e.data)
			)
		};
	});
};

export interface HistoryCounts {
	consumed: number;
	none: number;
	empty: number;
	total: number;
}

export const countsOf = (days: HistoryDay[]): HistoryCounts => ({
	consumed: days.filter((d) => d.state === 'consumed').length,
	none: days.filter((d) => d.state === 'none').length,
	empty: days.filter((d) => d.state === 'empty').length,
	total: days.length
});

export interface HistorySummary {
	/** Change of the total amount against the period of the same length before, in percent; null without a base. */
	amountChange: number | null;
	/** The total amount of the period and of the one before (grams, units, minutes or the substance's unit). */
	amount: number;
	previousAmount: number;
	/** The period of the same length before, the base of every comparison. */
	previous: { from: string; to: string };
	/** Whether any day of the period before has an answer. */
	answeredBefore: boolean;
	noneDays: number;
	total: number;
	/** Consumption-free days compared with the period before; null when nothing was recorded then. */
	noneChange: number | null;
	/** Days without consumption in a row up to the end of the period; its last day may still be open. */
	currentStreak: number;
	longestStreak: number;
}

const totalOf = (days: HistoryDay[]): number =>
	days.reduce((sum, day) => sum + (day.state === 'consumed' ? (day.value ?? 0) : 0), 0);

const longestRun = (days: HistoryDay[]): number => {
	let longest = 0;
	let run = 0;
	for (const day of days) {
		run = day.state === 'none' ? run + 1 : 0;
		longest = Math.max(longest, run);
	}
	return longest;
};

/** The figures above the chart of the "Verlauf". */
export const summaryOf = (diary: DiaryData, id: AreaId, from: string, to: string): HistorySummary => {
	const days = historyOf(diary, id, from, to);
	const length = days.length;
	const previous = { from: addDays(from, -length), to: addDays(from, -1) };
	const before = historyOf(diary, id, previous.from, previous.to);
	const answeredBefore = before.some((day) => day.state !== 'empty');
	const previousTotal = totalOf(before);
	const counts = countsOf(days);
	const lookBack = historyOf(diary, id, addDays(to, 1 - MAX_HISTORY_DAYS), to);
	let currentStreak = 0;
	let index = lookBack.length - 1;
	if (lookBack[index]?.state === 'empty') {
		index--;
	}
	for (; index >= 0 && lookBack[index]?.state === 'none'; index--) {
		currentStreak++;
	}
	const amount = totalOf(days);
	return {
		amountChange:
			answeredBefore && previousTotal > 0
				? Math.round(((amount - previousTotal) / previousTotal) * 100)
				: null,
		amount,
		previousAmount: previousTotal,
		previous,
		answeredBefore,
		noneDays: counts.none,
		total: counts.total,
		noneChange: answeredBefore ? counts.none - countsOf(before).none : null,
		currentStreak,
		longestStreak: longestRun(days)
	};
};

/** A total of the period with its unit, short: "120 g", "3 Konsumeinheiten", "2 Std. 30 Min.". */
export const totalLabel = (value: number, area: Area, i18n: I18n): string => {
	const texts = i18n.m.consumptionDiary.history;
	const rounded = Math.round(value * 10) / 10;
	if (area.kind === 'alcohol') {
		return i18n.t(texts.gramsShort, { grams: i18n.number(rounded) });
	}
	if (area.kind === 'cannabis') {
		return i18n.t(texts.units, { count: rounded });
	}
	if (area.kind === 'substance') {
		return amountLabel(rounded, area.unit ?? 'piece', i18n);
	}
	return formatMinutes(Math.round(value), i18n.lang);
};

export interface HistoryComparison {
	/** The change in percent, the totals before and now, or that the period before has no answers. */
	value: string;
	/** The totals before and now next to a percentage. */
	totals?: string;
	better: boolean;
}

/**
 * The amount or duration against the period before: in percent with the totals when there was an
 * amount before, as totals only when there was none, or that the days before have no answers.
 */
export const comparisonOf = (summary: HistorySummary, area: Area, i18n: I18n): HistoryComparison => {
	const texts = i18n.m.consumptionDiary.history;
	if (!summary.answeredBefore) {
		return { value: texts.noAnswersBefore, better: false };
	}
	const totals = i18n.t(texts.totals, {
		before: totalLabel(summary.previousAmount, area, i18n),
		now: totalLabel(summary.amount, area, i18n)
	});
	const change = summary.amountChange;
	if (change === null) {
		return { value: totals, better: false };
	}
	return {
		value: `${change > 0 ? '+' : change < 0 ? '−' : '±'}${i18n.number(Math.abs(change))} %`,
		totals,
		better: change < 0
	};
};

/** "Vergleich mit 25.11. bis 01.12." */
export const comparedWith = (summary: HistorySummary, { m, t, lang }: I18n): string =>
	t(m.consumptionDiary.history.compareWith, {
		period: formatPeriod(summary.previous.from, summary.previous.to, lang)
	});

/** Consumption-free days against the period before. */
export const freeChangeLabel = (summary: HistorySummary, { m, t }: I18n): string => {
	const texts = m.consumptionDiary.history;
	const change = summary.noneChange;
	return change === null
		? texts.noAnswersBefore
		: change > 0
			? t(texts.freeMore, { count: change })
			: change < 0
				? t(texts.freeFewer, { count: -change })
				: texts.freeSame;
};

export type HistoryScale = 'grams' | 'units' | 'minutes' | 'hours' | SubstanceUnit;

/** The unit of the y axis; durations switch to hours once a day reaches two hours. */
export const scaleOf = (area: Area, days: HistoryDay[]): HistoryScale => {
	if (area.kind === 'alcohol') {
		return 'grams';
	}
	if (area.kind === 'cannabis') {
		return 'units';
	}
	if (area.kind === 'substance') {
		return area.unit ?? 'piece';
	}
	return Math.max(0, ...days.map((d) => d.value ?? 0)) >= 120 ? 'hours' : 'minutes';
};

/** A day's value in the scale of the axis. */
export const scaled = (value: number, scale: HistoryScale): number =>
	scale === 'hours' ? Math.round((value / 60) * 10) / 10 : value;

/** The name of the y axis' unit, e.g. "Gramm Alkohol" or "Zigaretten". */
export const scaleLabel = (scale: HistoryScale, { m }: I18n): string => {
	const texts = m.consumptionDiary.history.scales;
	return scale in texts
		? texts[scale as keyof typeof texts]
		: m.consumptionDiary.units[scale as SubstanceUnit].other.replace('{count}', '').trim();
};

/** A day's value with its unit, for tooltips and tables. */
export const valueLabel = (day: HistoryDay, area: Area, i18n: I18n): string => {
	const texts = i18n.m.consumptionDiary.history;
	if (day.state === 'empty') {
		return texts.stateEmpty;
	}
	if (day.state === 'none') {
		return texts.stateNone;
	}
	if (day.value === null) {
		return texts.stateUnknown;
	}
	if (area.kind === 'alcohol') {
		return i18n.t(texts.grams, { grams: day.value });
	}
	if (area.kind === 'cannabis') {
		return i18n.t(texts.units, { count: day.value });
	}
	if (area.kind === 'substance') {
		return amountLabel(day.value, area.unit ?? 'piece', i18n);
	}
	return formatMinutes(day.value, i18n.lang);
};

/** Round steps for the y axis: 0 and up to four steps above the largest value. */
export const axisTicks = (max: number): number[] => {
	if (max <= 0) {
		return [0, 1];
	}
	const rough = max / 4;
	const power = 10 ** Math.floor(Math.log10(rough));
	const step = [1, 2, 2.5, 5, 10].map((f) => f * power).find((s) => s >= rough) ?? 10 * power;
	const ticks = [0];
	while ((ticks[ticks.length - 1] ?? 0) < max) {
		ticks.push(Math.round((ticks.length * step + Number.EPSILON) * 1000) / 1000);
	}
	return ticks;
};

/** The colours of the areas in the "Verlauf", for light surfaces; built-in topics keep theirs. */
export const AREA_COLORS = ['#2a78d6', '#eb6834', '#6250d6', '#c98500', '#d55181', '#e34948'] as const;

/** The colour of an area: fixed for built-in topics, by creation order for custom areas. */
export const areaColor = (diary: DiaryData, id: AreaId): number => {
	const topic = (TOPIC_IDS as readonly string[]).indexOf(id);
	if (topic >= 0) {
		return topic;
	}
	const custom = diary.custom.findIndex((area) => area.id === id);
	return (TOPIC_IDS.length + Math.max(custom, 0)) % AREA_COLORS.length;
};

/** "Alle Bereiche" in the "Verlauf" and its PDF instead of one area. */
export const ALL_AREAS = 'all';

/** At most three of the ticks for a small chart: zero, the top, and the middle when it is one of them. */
export const compactTicks = (ticks: number[]): number[] => {
	const top = ticks[ticks.length - 1] ?? 1;
	return ticks.filter((tick) => tick === 0 || tick === top || tick === top / 2);
};

export type HistoryPeriod = 'week' | 'month' | 'custom';

/** The days of a period up to today: the last 7 or 30 days, or the chosen range (at most a year). */
export const periodRange = (
	period: HistoryPeriod,
	today: string,
	range: { from: string; to: string } = { from: '', to: '' }
): { from: string; to: string } => {
	if (period === 'custom' && range.from && range.to) {
		const to = range.to > today ? today : range.to;
		const from =
			daysBetween(range.from, to) >= MAX_HISTORY_DAYS ? addDays(to, 1 - MAX_HISTORY_DAYS) : range.from;
		return from <= to ? { from, to } : { from: to, to };
	}
	return { from: addDays(today, period === 'month' ? -29 : -6), to: today };
};
