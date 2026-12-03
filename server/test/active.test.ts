import { describe, expect, it } from 'vitest';
import { i18n } from '../../shared/i18n/index.ts';
import {
	changeDate,
	continueFrom,
	countFrom,
	datesBetween,
	defaultUntil,
	endBefore,
	lastPastDay,
	nextOccurrence,
	occurrenceDays,
	occurrencesBetween,
	skipDate,
	withReview,
	type Activity
} from '../../shared/activities.ts';
import { nextLabel, ruleText, SUGGESTION_CATEGORIES, toIcs } from '../../shared/tools/active.ts';
import { active, activitySchema, zonedIso } from '../src/tools/active/index.ts';
import { createWriter } from './pdfWriter.ts';

const entry = (id: string, data: unknown) => ({
	id,
	kind: 'activity',
	key: null,
	day: null,
	data,
	createdAt: '',
	updatedAt: ''
});

describe('active', () => {
	it('accepts activities with and without a date and drops empty fields', () => {
		expect(activitySchema.parse({ title: ' Joggen ', date: '', time: '', companion: ' ' })).toEqual({
			title: 'Joggen',
			repeat: 'none'
		});
		expect(
			activitySchema.parse({
				title: 'Kino',
				date: '2026-11-24',
				time: '20:00',
				repeat: 'custom',
				dates: ['2026-12-01', '2026-11-24', '2026-12-01'],
				companion: 'Peter'
			})
		).toEqual({
			title: 'Kino',
			date: '2026-11-24',
			time: '20:00',
			repeat: 'custom',
			custom: 'dates',
			dates: ['2026-12-01'],
			companion: 'Peter'
		});
		expect(
			activitySchema.parse({ title: 'Lesen', date: '2026-11-24', repeat: 'weekly', dates: ['2026-12-01'] })
		).toEqual({ title: 'Lesen', date: '2026-11-24', repeat: 'weekly' });
	});

	it('rejects a repetition or time without a date and invalid values', () => {
		expect(activitySchema.safeParse({ title: 'x', repeat: 'daily' }).success).toBe(false);
		expect(activitySchema.safeParse({ title: 'x', time: '10:00' }).success).toBe(false);
		expect(activitySchema.safeParse({ title: ' ' }).success).toBe(false);
		expect(activitySchema.safeParse({ title: 'x', date: '2026-02-30' }).success).toBe(false);
		expect(activitySchema.safeParse({ title: 'x', date: '2026-11-24', time: '24:00' }).success).toBe(false);
	});

	it('expands repetitions into the days of a period', () => {
		const weekly = { title: 'Sport', date: '2026-11-03', repeat: 'weekly' as const };
		expect(occurrenceDays(weekly, '2026-11-16', '2026-11-30')).toEqual(['2026-11-17', '2026-11-24']);
		expect(occurrenceDays({ ...weekly, repeat: 'daily' }, '2026-11-01', '2026-11-04')).toEqual([
			'2026-11-03',
			'2026-11-04'
		]);
		expect(occurrenceDays({ ...weekly, repeat: 'none' }, '2026-11-04', '2026-11-30')).toEqual([]);
		expect(
			occurrenceDays(
				{ ...weekly, repeat: 'custom', dates: ['2026-11-20', '2026-12-24'] },
				'2026-11-01',
				'2026-11-30'
			)
		).toEqual(['2026-11-03', '2026-11-20']);
		expect(occurrenceDays({ title: 'Lesen', repeat: 'none' }, '2026-11-01', '2026-11-30')).toEqual([]);
	});

	it('names the next date', () => {
		const weekly = { title: 'Sport', date: '2026-11-03', time: '18:00', repeat: 'weekly' as const };
		expect(nextOccurrence(weekly, '2026-11-20')).toBe('2026-11-24');
		const de = i18n('de');
		expect(nextLabel(weekly, '2026-11-20', de)).toBe('Dienstag, 24.11.2026, 18:00 Uhr');
		expect(nextLabel({ ...weekly, repeat: 'none' }, '2026-11-20', de)).toBe('kein weiterer Termin');
		expect(nextLabel({ ...weekly, date: '2027-01-05', repeat: 'none' }, '2026-11-20', de)).toBe(
			'Dienstag, 05.01.2027, 18:00 Uhr'
		);
		expect(nextLabel({ title: 'Lesen', repeat: 'none' }, '2026-11-20', de)).toBe('kein Termin');
		const en = i18n('en');
		expect(nextLabel(weekly, '2026-11-20', en)).toBe('Tuesday, 24/11/2026, 18:00');
		expect(nextLabel({ title: 'Lesen', repeat: 'none' }, '2026-11-20', en)).toBe('no date');
	});

	it('lists the occurrences of a week in order, for the diaries', () => {
		const entries = [
			entry('a', { title: 'Kino', date: '2026-11-19', time: '20:00', repeat: 'none' }),
			entry('b', { title: 'Laufen', date: '2026-11-10', time: '07:00', repeat: 'weekly' }),
			entry('c', { title: 'Lesen', repeat: 'none' })
		];
		expect(
			occurrencesBetween(entries, '2026-11-16', '2026-11-22').map((o) => [o.day, o.activity.title])
		).toEqual([
			['2026-11-17', 'Laufen'],
			['2026-11-19', 'Kino']
		]);
	});

	it('writes an iCalendar file with repetitions', () => {
		const ics = toIcs(
			[
				{
					id: 'a',
					data: {
						title: 'Kino, mit Popcorn',
						date: '2026-11-24',
						time: '20:00',
						repeat: 'none',
						companion: 'Peter'
					}
				},
				{ id: 'b', data: { title: 'Laufen', date: '2026-11-25', repeat: 'weekly' } },
				{ id: 'c', data: { title: 'Lesen', repeat: 'none' } },
				{
					id: 'd',
					data: { title: 'Kurs', date: '2026-11-26', time: '09:30', repeat: 'custom', dates: ['2026-12-03'] }
				}
			],
			new Date('2026-11-20T09:00:00Z'),
			i18n('de')
		);
		const lines = ics.split('\r\n');
		expect(lines[0]).toBe('BEGIN:VCALENDAR');
		expect(lines.filter((line) => line === 'BEGIN:VEVENT')).toHaveLength(3);
		expect(lines).toContain('DTSTART:20261124T200000');
		expect(lines).toContain('SUMMARY:Kino\\, mit Popcorn');
		expect(lines).toContain('DESCRIPTION:Begleitung: Peter');
		expect(lines).toContain('DTSTART;VALUE=DATE:20261125');
		expect(lines).toContain('RRULE:FREQ=WEEKLY');
		expect(lines).toContain('RDATE:20261203T093000');
		expect(lines).toContain('DTSTAMP:20261120T090000Z');
		expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
	});

	it('folds long lines', () => {
		const ics = toIcs(
			[{ id: 'a', data: { title: 'ä'.repeat(60), date: '2026-11-24', repeat: 'none' } }],
			new Date(),
			i18n('de')
		);
		for (const line of ics.split('\r\n')) {
			expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
		}
	});

	it('converts local times to instants', () => {
		expect(zonedIso('2026-11-24', '20:00', 'Europe/Berlin')).toBe('2026-11-24T19:00:00.000Z');
		expect(zonedIso('2026-07-01', '08:30', 'Europe/Berlin')).toBe('2026-07-01T06:30:00.000Z');
	});

	it('puts the coming occurrences into the client calendar', () => {
		const result = active.calendar?.({
			releasedAt: '2026-11-01T00:00:00Z',
			shared: false,
			now: new Date('2026-11-20T09:00:00Z'),
			timeZone: 'Europe/Berlin',
			entries: [
				entry('a', { title: 'Kino', date: '2026-11-24', time: '20:00', repeat: 'none' }),
				entry('b', { title: 'Laufen', date: '2026-11-01', repeat: 'weekly' }),
				entry('c', { title: 'Lesen', repeat: 'none' })
			]
		});
		expect(result?.find((e) => e.id === 'active-a-2026-11-24')).toEqual({
			id: 'active-a-2026-11-24',
			kind: 'reminder',
			title: expect.objectContaining({ de: 'Kino', en: 'Kino' }),
			start: '2026-11-24T19:00:00.000Z',
			allDay: false
		});
		const runs = result?.filter((e) => e.id.startsWith('active-b-')) ?? [];
		expect(runs[0]?.start).toBe('2026-11-15T00:00:00.000Z');
		expect(runs.every((e) => e.allDay)).toBe(true);
		expect(result?.some((e) => e.id.startsWith('active-c'))).toBe(false);
	});

	it('has the suggestions of the tool description, without duplicates', () => {
		const { suggestions } = i18n('de').m.active;
		expect(SUGGESTION_CATEGORIES.map((id) => suggestions[id].title)).toEqual([
			'Aktiv und sportlich',
			'Entspannung',
			'Inspiration',
			'Genuss',
			'Kreativ'
		]);
		for (const lang of ['de', 'en'] as const) {
			for (const id of SUGGESTION_CATEGORIES) {
				const { items } = i18n(lang).m.active.suggestions[id];
				expect(new Set(items).size).toBe(items.length);
			}
		}
	});

	it('writes the fixed texts of the calendar file in the export language', () => {
		const ics = toIcs(
			[{ id: 'a', data: { title: 'Kino', date: '2026-11-24', repeat: 'none', companion: 'Peter' } }],
			new Date('2026-11-20T09:00:00Z'),
			i18n('en')
		);
		expect(ics.split('\r\n')).toContain('DESCRIPTION:Company: Peter');
		expect(ics).toContain('SUMMARY:Kino');
	});

	it('exports in English and seeds an English demo', () => {
		const en = i18n('en');
		const demo = active.demo?.(en) ?? [];
		expect(demo.map((seed) => (seed.data as { title: string }).title)).toContain('Go to the cinema');
		const { writer, text } = createWriter();
		active.exportPdf(writer, {
			entries: [
				...demo.map((seed, i) => entry(String(i), seed.data)),
				entry('x', { title: 'Kurs', date: '2099-01-05', repeat: 'custom', dates: ['2099-01-12'] })
			],
			options: {},
			linked: {},
			counsellors: [],
			i18n: en
		});
		expect(text()).toContain('# Your activities');
		expect(text()).toContain('Company: Peter, Marie');
		expect(text()).toContain('Repeats: on single dates');
		expect(text()).toContain('Monday, 12/01/2099: planned');
		expect(text()).toContain('Company: not given');
		expect(text()).not.toMatch(/Begleitung|Nächster|Wiederholung/);
	});

	it('exports the activities and seeds a valid demo', () => {
		const demo = active.demo?.(i18n('de')) ?? [];
		expect(demo.length).toBeGreaterThan(0);
		for (const seed of demo) {
			expect(activitySchema.safeParse(seed.data).success).toBe(true);
		}
		const { writer, text } = createWriter();
		active.exportPdf(writer, {
			entries: demo.map((seed, i) => entry(String(i), seed.data)),
			options: {},
			linked: {},
			counsellors: [],
			i18n: i18n('de')
		});
		expect(text()).toContain('Ins Kino gehen');
		expect(text()).toContain('Begleitung: Peter, Marie');
	});

	it('takes a level of challenge and answers per past date, both optional', () => {
		const planned = { title: 'Laufen', date: '2026-11-24', repeat: 'weekly' };
		expect(activitySchema.parse(planned)).toEqual(planned);
		expect(
			activitySchema.parse({
				...planned,
				level: 3,
				reviews: [
					{ day: '2026-11-24', outcome: 'partly', note: ' ' },
					{ day: '2026-12-01', outcome: 'done', note: ' Gut. ' },
					{ day: '2026-11-24', outcome: 'not' }
				]
			})
		).toEqual({
			...planned,
			level: 3,
			reviews: [
				{ day: '2026-12-01', outcome: 'done', note: 'Gut.' },
				{ day: '2026-11-24', outcome: 'not' }
			]
		});
		expect(activitySchema.safeParse({ ...planned, level: 0 }).success).toBe(false);
		expect(activitySchema.safeParse({ ...planned, level: 6 }).success).toBe(false);
		expect(
			activitySchema.safeParse({ ...planned, reviews: [{ day: '2026-11-24', outcome: 'open' }] }).success
		).toBe(false);
	});

	it('finds the latest date that has passed', () => {
		const once = { title: 'Kino', date: '2026-12-03', time: '20:00', repeat: 'none' as const };
		expect(lastPastDay(once, '2026-12-03', '19:59')).toBeNull();
		expect(lastPastDay(once, '2026-12-03', '20:00')).toBe('2026-12-03');
		expect(lastPastDay({ ...once, time: undefined }, '2026-12-03', '23:00')).toBeNull();
		expect(lastPastDay({ ...once, time: undefined }, '2026-12-04', '00:00')).toBe('2026-12-03');
		expect(lastPastDay({ title: 'Lesen', repeat: 'none' }, '2026-12-03', '12:00')).toBeNull();
		const weekly = { title: 'Sport', date: '2026-11-03', time: '18:00', repeat: 'weekly' as const };
		expect(lastPastDay(weekly, '2026-11-24', '17:00')).toBe('2026-11-17');
		expect(lastPastDay(weekly, '2026-11-26', '08:00')).toBe('2026-11-24');
		const custom = { title: 'Kurs', date: '2026-12-10', repeat: 'custom' as const, dates: ['2026-11-20'] };
		expect(lastPastDay(custom, '2026-12-03', '12:00')).toBe('2026-11-20');
	});

	it('replaces the answer of the same day and keeps the newest', () => {
		const activity = {
			title: 'Sport',
			repeat: 'daily' as const,
			date: '2026-11-01',
			reviews: [
				{ day: '2026-11-02', outcome: 'done' as const },
				{ day: '2026-11-01', outcome: 'not' as const }
			]
		};
		expect(withReview(activity, { day: '2026-11-02', outcome: 'partly' }, 10)).toEqual([
			{ day: '2026-11-02', outcome: 'partly' },
			{ day: '2026-11-01', outcome: 'not' }
		]);
		expect(withReview(activity, { day: '2026-11-03', outcome: 'done' }, 2)).toEqual([
			{ day: '2026-11-03', outcome: 'done' },
			{ day: '2026-11-02', outcome: 'done' }
		]);
	});

	it('exports the level and the answers, past dates without one as open', () => {
		const { writer, text } = createWriter();
		active.exportPdf(writer, {
			entries: [
				entry('1', {
					title: 'Laufen',
					date: '2026-01-05',
					repeat: 'none',
					level: 4,
					reviews: [{ day: '2026-01-05', outcome: 'partly', note: 'Nur kurz.' }]
				}),
				entry('2', { title: 'Malen', date: '2026-01-06', repeat: 'none' })
			],
			options: {},
			linked: {},
			counsellors: [],
			i18n: i18n('de')
		});
		expect(text()).toContain('Herausforderungslevel: 4 von 5');
		expect(text()).toContain('Durchführung am Montag, 05.01.2026: teilweise durchgeführt');
		expect(text()).toContain('Reflexion: Nur kurz.');
		expect(text()).toContain('Durchführung am Dienstag, 06.01.2026: offen');
	});

	describe('series', () => {
		const twoWeekly: Activity = {
			title: 'Schwimmen',
			date: '2026-12-02',
			time: '18:00',
			repeat: 'custom',
			custom: 'weeks',
			every: 2,
			weekdays: [1, 4],
			until: '2026-12-31'
		};

		it('keeps the rule of "individuell" and only the fields of its kind', () => {
			expect(
				activitySchema.parse({
					...twoWeekly,
					weekdays: [4, 1, 4],
					dates: ['2026-12-24'],
					count: undefined,
					skipped: ['2026-12-14', '2026-12-14']
				})
			).toEqual({ ...twoWeekly, skipped: ['2026-12-14'] });
			expect(
				activitySchema.parse({
					title: 'Yoga',
					date: '2026-12-02',
					repeat: 'custom',
					custom: 'days',
					every: 3,
					weekdays: [1],
					count: 5
				})
			).toEqual({ title: 'Yoga', date: '2026-12-02', repeat: 'custom', custom: 'days', every: 3, count: 5 });
			expect(
				activitySchema.parse({ title: 'Yoga', date: '2026-12-02', repeat: 'custom', custom: 'weeks' })
			).toMatchObject({ every: 1, weekdays: [3] });
			expect(
				activitySchema.parse({
					title: 'Yoga',
					date: '2026-12-02',
					repeat: 'none',
					until: '2026-12-09',
					skipped: ['2026-12-02']
				})
			).toEqual({ title: 'Yoga', date: '2026-12-02', repeat: 'none' });
		});

		it('rejects an end before the start, too far ahead or twice', () => {
			expect(activitySchema.safeParse({ ...twoWeekly, until: '2026-12-01' }).success).toBe(false);
			expect(activitySchema.safeParse({ ...twoWeekly, until: '2029-01-01' }).success).toBe(false);
			expect(activitySchema.safeParse({ ...twoWeekly, count: 3 }).success).toBe(false);
			expect(activitySchema.safeParse({ ...twoWeekly, every: 0 }).success).toBe(false);
			expect(activitySchema.safeParse({ ...twoWeekly, weekdays: [8] }).success).toBe(false);
		});

		it('expands every n weeks on chosen weekdays, up to the end date or the number of dates', () => {
			expect(occurrenceDays(twoWeekly, '2026-11-01', '2027-02-01')).toEqual([
				'2026-12-03',
				'2026-12-14',
				'2026-12-17',
				'2026-12-28',
				'2026-12-31'
			]);
			const counted = { ...twoWeekly, until: undefined, count: 3 };
			expect(occurrenceDays(counted, '2026-11-01', '2027-02-01')).toEqual([
				'2026-12-03',
				'2026-12-14',
				'2026-12-17'
			]);
			const everyThird: Activity = {
				title: 'Yoga',
				date: '2026-12-01',
				repeat: 'custom',
				custom: 'days',
				every: 3,
				until: '2026-12-10'
			};
			expect(occurrenceDays(everyThird, '2026-11-01', '2027-02-01')).toEqual([
				'2026-12-01',
				'2026-12-04',
				'2026-12-07',
				'2026-12-10'
			]);
			expect(defaultUntil('2026-12-07')).toBe('2027-02-28');
			expect(
				occurrenceDays(
					{ title: 'Lauf', date: '2026-12-07', repeat: 'weekly', until: defaultUntil('2026-12-07') },
					'2026-01-01',
					'2028-01-01'
				)
			).toHaveLength(12);
		});

		it('leaves out cancelled dates and moves changed ones, also for the diaries', () => {
			const series: Activity = {
				...twoWeekly,
				skipped: ['2026-12-14'],
				changes: [{ day: '2026-12-17', date: '2026-12-19', time: '10:00', title: 'Schwimmen mit Ali' }]
			};
			expect(
				datesBetween(series, '2026-12-10', '2026-12-20').map((d) => [d.key, d.day, d.time, d.title])
			).toEqual([['2026-12-17', '2026-12-19', '10:00', 'Schwimmen mit Ali']]);
			const [moved] = occurrencesBetween([entry('s', series)], '2026-12-14', '2026-12-20');
			expect(moved).toMatchObject({ day: '2026-12-19', time: '10:00', id: 's:2026-12-17' });
			expect(moved?.activity.title).toBe('Schwimmen mit Ali');
			expect(lastPastDay(series, '2026-12-20', '12:00')).toBe('2026-12-17');
			expect(nextOccurrence(series, '2026-12-04')).toBe('2026-12-19');
		});

		it('changes or cancels one date and ends or continues a series from a date on', () => {
			const series: Activity = {
				...twoWeekly,
				reviews: [
					{ day: '2026-12-14', outcome: 'done' },
					{ day: '2026-12-03', outcome: 'not' }
				]
			};
			expect(skipDate(series, '2026-12-14')).toEqual({
				...twoWeekly,
				skipped: ['2026-12-14'],
				reviews: [{ day: '2026-12-03', outcome: 'not' }]
			});
			const change = { day: '2026-12-17', date: '2026-12-18', time: '18:00', title: 'Schwimmen' };
			expect(changeDate(twoWeekly, change).changes).toEqual([change]);
			expect(changeDate(changeDate(twoWeekly, change), { ...change, date: '2026-12-17' })).toEqual(twoWeekly);
			expect(endBefore(series, '2026-12-17')).toEqual({ ...series, until: '2026-12-16' });
			expect(endBefore(series, '2026-12-03')).toBeNull();
			const next = continueFrom(series, '2026-12-14', { ...twoWeekly, date: '2026-12-14', time: '19:00' });
			expect(next).toEqual({
				...twoWeekly,
				date: '2026-12-14',
				time: '19:00',
				reviews: [{ day: '2026-12-14', outcome: 'done' }]
			});
			expect(countFrom({ ...twoWeekly, until: undefined, count: 5 }, '2026-12-17')).toBe(3);
		});

		it('describes the rule in words', () => {
			const de = i18n('de');
			expect(ruleText(twoWeekly, de)).toBe('alle 2 Wochen am Montag und Donnerstag, bis 31.12.2026');
			expect(ruleText({ ...twoWeekly, every: 1, until: undefined, count: 4 }, de)).toBe(
				'wöchentlich am Montag und Donnerstag, 4 Termine'
			);
			expect(ruleText({ title: 'Lauf', date: '2026-12-01', repeat: 'weekly' }, de)).toBe(
				'wöchentlich am Dienstag'
			);
			expect(
				ruleText({ title: 'Yoga', date: '2026-12-01', repeat: 'custom', custom: 'days', every: 3 }, de)
			).toBe('alle 3 Tage');
			expect(ruleText({ title: 'Lauf', repeat: 'none' }, de)).toBe('nie');
			expect(ruleText(twoWeekly, i18n('en'))).toBe('every 2 weeks on Monday and Thursday, until 31/12/2026');
			expect(ruleText({ ...twoWeekly, every: 5 }, i18n('ru'))).toContain('каждые 5 недель');
		});

		it('exports a series as one event with its rule, exceptions and changed dates', () => {
			const ics = toIcs(
				[
					{
						id: 's',
						data: {
							...twoWeekly,
							skipped: ['2026-12-14'],
							changes: [{ day: '2026-12-17', date: '2026-12-19', time: '10:00', title: 'Schwimmen mit Ali' }]
						}
					},
					{
						id: 'c',
						data: { title: 'Yoga', date: '2026-12-01', repeat: 'custom', custom: 'days', every: 3, count: 4 }
					}
				],
				new Date('2026-11-20T09:00:00Z'),
				i18n('de')
			);
			const lines = ics.split('\r\n');
			expect(lines.filter((line) => line === 'BEGIN:VEVENT')).toHaveLength(3);
			expect(lines).toContain('DTSTART:20261203T180000');
			expect(lines).toContain('RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH;WKST=MO;UNTIL=20261231T235959');
			expect(lines).toContain('EXDATE:20261214T180000,20261217T180000');
			expect(lines).toContain('UID:s-2026-12-17@beratungstools');
			expect(lines).toContain('DTSTART:20261219T100000');
			expect(lines).toContain('SUMMARY:Schwimmen mit Ali');
			expect(lines).toContain('DTSTART;VALUE=DATE:20261201');
			expect(lines).toContain('RRULE:FREQ=DAILY;INTERVAL=3;COUNT=4');
		});

		it('exports every date of a series with its state for the PDF', () => {
			const { writer, text } = createWriter();
			active.exportPdf(writer, {
				entries: [
					entry('s', {
						...twoWeekly,
						date: '2026-01-05',
						weekdays: [1],
						until: '2026-01-19',
						skipped: ['2026-01-19'],
						reviews: [{ day: '2026-01-05', outcome: 'done', note: 'Schön.' }]
					})
				],
				options: {},
				linked: {},
				counsellors: [],
				i18n: i18n('de')
			});
			expect(text()).toContain('Wiederholung: alle 2 Wochen am Montag, bis 19.01.2026');
			expect(text()).toContain('Termine:');
			expect(text()).toContain('Montag, 05.01.2026, 18:00 Uhr: durchgeführt');
			expect(text()).toContain('Reflexion: Schön.');
			expect(text()).toContain('Montag, 19.01.2026, 18:00 Uhr: entfällt');
		});
	});
});
