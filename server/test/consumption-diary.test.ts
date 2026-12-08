import { describe, expect, it } from 'vitest';
import { i18n } from '../../shared/i18n/index.ts';
import {
	areaIn,
	areaTexts,
	axisTicks,
	compactTicks,
	comparedWith,
	comparisonOf,
	freeChangeLabel,
	totalLabel,
	consumedOn,
	countsOf,
	daySum,
	diaryOf,
	historyOf,
	periodRange,
	summaryOf,
	gramsOf,
	itemLabel,
	phaseLabel,
	sizeLabel,
	type Phase
} from '../../shared/tools/consumption-diary.ts';
import {
	consumptionDiary,
	dayNoteSchema,
	isSummaryKey,
	phaseSchema,
	summarySchema,
	topicsSchema,
	writeHistory,
	writeHistoryAll
} from '../src/tools/consumption-diary/index.ts';
import { createWriter } from './pdfWriter.ts';

const entry = (kind: string, data: unknown, day: string | null = null, key: string | null = null) => ({
	id: `${kind}-${Math.random().toString(36).slice(2)}`,
	kind,
	key,
	day,
	data,
	createdAt: '2026-11-20T09:00:00.000Z',
	updatedAt: '2026-11-20T09:00:00.000Z'
});

describe('consumption-diary', () => {
	it('knows the grams of alcohol of table 1', () => {
		expect(gramsOf('beer', '0,5 l')).toBe(19);
		expect(gramsOf('spirits', '0,02 l / 2 cl')).toBe(6);
		expect(gramsOf('alcopop', '0,275 l')).toBe(12);
		expect(gramsOf('beer', '0,7 l')).toBeNull();
	});

	it('validates phases per topic', () => {
		expect(
			phaseSchema.parse({
				topic: 'alcohol',
				start: '19:00',
				end: '',
				items: [{ drink: 'beer', size: '0,5 l', count: 3 }],
				context: ' zu Hause ',
				trigger: ''
			})
		).toEqual({
			topic: 'alcohol',
			start: '19:00',
			items: [{ drink: 'beer', size: '0,5 l', count: 3 }],
			context: 'zu Hause'
		});
		expect(
			phaseSchema.safeParse({ topic: 'alcohol', items: [{ drink: 'beer', size: '2 l', count: 1 }] }).success
		).toBe(false);
		expect(phaseSchema.safeParse({ topic: 'cannabis', items: [{ unit: 'other', count: 1 }] }).success).toBe(
			false
		);
		expect(
			phaseSchema.safeParse({ topic: 'gambling', items: [{ activity: 'online-poker', minutes: 90 }] }).success
		).toBe(true);
		expect(
			phaseSchema.safeParse({ topic: 'gambling', items: [{ activity: 'chat', minutes: 90 }] }).success
		).toBe(false);
		expect(
			phaseSchema.parse({ topic: 'media', items: [{ activity: 'chat', minutes: 30 }], device: 'Smartphone' })
		).toMatchObject({ device: 'Smartphone' });
		expect(phaseSchema.safeParse({ topic: 'tobacco', items: [] }).success).toBe(false);
	});

	it('keys summaries by day and topic and needs at least one topic', () => {
		expect(isSummaryKey('2026-11-20_alcohol')).toBe(true);
		expect(isSummaryKey('2026-11-20_tobacco')).toBe(false);
		expect(isSummaryKey('2026-11-20')).toBe(false);
		expect(isSummaryKey('2026-11-20_c-ab12cd34')).toBe(true);
		expect(summarySchema.parse({ topic: 'media', consumed: false, rating: 'alt', plan: 'Sport' })).toEqual({
			topic: 'media',
			consumed: false
		});
		expect(topicsSchema.parse({ topics: ['media', 'alcohol', 'media'] })).toEqual({
			topics: ['alcohol', 'media'],
			custom: []
		});
		expect(topicsSchema.safeParse({ topics: [] }).success).toBe(false);
		expect(dayNoteSchema.parse({ rating: ' Gut ', plan: '' })).toEqual({ rating: 'Gut' });
	});

	it('keeps custom areas, hides deleted ones and checks their entries', () => {
		const custom = [
			{ id: 'c-nikotin1', type: 'substance', name: 'Nikotin', unit: 'cigarette' },
			{ id: 'c-shopping', type: 'behaviour', name: 'Shopping', deleted: true }
		];
		expect(topicsSchema.parse({ topics: ['c-shopping', 'c-nikotin1', 'alcohol'], custom }).topics).toEqual([
			'alcohol',
			'c-nikotin1'
		]);
		expect(
			topicsSchema.safeParse({
				topics: ['alcohol'],
				custom: [{ id: 'c-x1y2z3', type: 'substance', name: 'X' }]
			}).success
		).toBe(false);
		expect(phaseSchema.parse({ topic: 'c-nikotin1', amount: 2.5, end: '08:00' })).toEqual({
			topic: 'c-nikotin1',
			amount: 2.5,
			start: '08:00'
		});
		expect(phaseSchema.safeParse({ topic: 'c-nikotin1', amount: 0 }).success).toBe(false);
		expect(
			phaseSchema.parse({ topic: 'c-shopping', items: [{ activity: ' Onlineshop ', minutes: 30 }] })
		).toEqual({ topic: 'c-shopping', items: [{ activity: 'Onlineshop', minutes: 30 }] });
		expect(phaseSchema.safeParse({ topic: 'c-shopping', items: [] }).success).toBe(false);

		const diary = diaryOf([
			entry('topics', { topics: ['alcohol', 'c-nikotin1'], custom }, null, 'main'),
			entry('phase', { topic: 'c-nikotin1', amount: 3 }, '2026-11-19'),
			entry('phase', { topic: 'c-shopping', items: [{ activity: 'Shop', minutes: 20 }] }, '2026-11-19'),
			entry('day-summary', { topic: 'c-shopping', consumed: true }, '2026-11-19', '2026-11-19_c-shopping')
		]);
		expect(diary.chosen).toEqual(['alcohol', 'c-nikotin1']);
		expect(diary.topics).toEqual(['alcohol', 'c-nikotin1']);
		expect(diary.phases).toHaveLength(1);
		expect(consumedOn(diary, '2026-11-19', 'c-shopping')).toBeNull();
		expect(daySum(areaIn(diary, 'c-nikotin1'), [diary.phases[0]!.data], i18n('de'))).toBe('3 Zigaretten');
		expect(areaTexts(areaIn(diary, 'c-nikotin1'), i18n('de')).dayQuestion).toBe(
			'Haben Sie heute Nikotin konsumiert?'
		);
	});

	it('builds the history with gaps for days without entries and zero for days without use', () => {
		const diary = diaryOf([
			entry('topics', { topics: ['alcohol'] }, null, 'main'),
			entry('phase', { topic: 'alcohol', items: [{ drink: 'beer', size: '0,5 l', count: 2 }] }, '2026-11-18'),
			entry('day-summary', { topic: 'alcohol', consumed: false }, '2026-11-19', '2026-11-19_alcohol'),
			entry('day-summary', { topic: 'alcohol', consumed: true }, '2026-11-21', '2026-11-21_alcohol')
		]);
		const days = historyOf(diary, 'alcohol', '2026-11-18', '2026-11-21');
		expect(days.map((day) => [day.state, day.value])).toEqual([
			['consumed', 38],
			['none', 0],
			['empty', null],
			['consumed', null]
		]);
		expect(countsOf(days)).toEqual({ consumed: 2, none: 1, empty: 1, total: 4 });
		expect(axisTicks(38)).toEqual([0, 10, 20, 30, 40]);
		expect(compactTicks([0, 10, 20, 30, 40])).toEqual([0, 20, 40]);
		expect(compactTicks([0, 20, 40, 60])).toEqual([0, 60]);
		expect(periodRange('week', '2026-11-21')).toEqual({ from: '2026-11-15', to: '2026-11-21' });
		expect(periodRange('custom', '2026-11-21', { from: '2026-11-01', to: '2026-12-31' })).toEqual({
			from: '2026-11-01',
			to: '2026-11-21'
		});
		const { writer, text } = createWriter();
		writeHistory(writer, diary, 'alcohol', { from: '2026-11-18', to: '2026-11-21' }, i18n('de'));
		const out = text();
		expect(out).toContain('Einheit: Gramm Alkohol');
		expect(out).toContain('2 von 4 Tagen mit Konsum, 1 konsumfreier Tag, 1 Tag ohne Angabe');
		expect(out).toContain('20.11.2026 | keine Angabe');
		expect(out).toContain('19.11.2026 | kein Konsum');
	});

	it('sums up the period against the one before it, with the days without use in a row', () => {
		const answer = (day: string, consumed: boolean) =>
			entry('day-summary', { topic: 'alcohol', consumed }, day, `${day}_alcohol`);
		const beer = (day: string, count: number) =>
			entry('phase', { topic: 'alcohol', items: [{ drink: 'beer', size: '0,5 l', count }] }, day);
		const diary = diaryOf([
			entry('topics', { topics: ['alcohol'] }, null, 'main'),
			answer('2026-11-11', true),
			beer('2026-11-11', 4),
			answer('2026-11-12', false),
			answer('2026-11-15', true),
			beer('2026-11-15', 1),
			answer('2026-11-16', false),
			answer('2026-11-17', false),
			answer('2026-11-18', true),
			beer('2026-11-18', 2),
			answer('2026-11-19', false),
			answer('2026-11-20', false)
		]);
		const de = i18n('de');
		const alcohol = areaIn(diary, 'alcohol');
		const summary = summaryOf(diary, 'alcohol', '2026-11-15', '2026-11-21');
		expect(summary).toEqual({
			amountChange: -25,
			amount: 57,
			previousAmount: 76,
			previous: { from: '2026-11-08', to: '2026-11-14' },
			answeredBefore: true,
			noneDays: 4,
			total: 7,
			noneChange: 3,
			currentStreak: 2,
			longestStreak: 2
		});
		expect(comparisonOf(summary, alcohol, de)).toEqual({
			value: '−25 %',
			totals: '76 g → 57 g',
			better: true
		});
		expect(comparedWith(summary, de)).toBe('Vergleich mit 08.11. bis 14.11.2026');
		const unanswered = summaryOf(diary, 'alcohol', '2026-11-11', '2026-11-12');
		expect(unanswered).toMatchObject({ amountChange: null, noneChange: null, answeredBefore: false });
		expect(comparisonOf(unanswered, alcohol, de)).toEqual({
			value: 'keine Angaben im Zeitraum davor',
			better: false
		});
		expect(freeChangeLabel(unanswered, de)).toBe('keine Angaben im Zeitraum davor');
		expect(comparisonOf(unanswered, alcohol, i18n('en')).value).toBe('no entries in the period before');
		const soberBefore = diaryOf([
			entry('topics', { topics: ['alcohol'] }, null, 'main'),
			answer('2026-11-01', false),
			answer('2026-11-02', true),
			beer('2026-11-02', 1)
		]);
		const afterSober = summaryOf(soberBefore, 'alcohol', '2026-11-02', '2026-11-02');
		expect(afterSober).toMatchObject({
			previousAmount: 0,
			amount: 19,
			answeredBefore: true,
			amountChange: null
		});
		expect(comparisonOf(afterSober, alcohol, de)).toEqual({ value: '0 g → 19 g', better: false });
		expect(comparedWith(afterSober, i18n('en'))).toBe('Compared with 01/11/2026');
		expect(totalLabel(3, { id: 'cannabis', kind: 'cannabis' }, de)).toBe('3 Konsumeinheiten');
		expect(totalLabel(150, { id: 'media', kind: 'media' }, de)).toBe('2 Std. 30 Min.');
		expect(totalLabel(7.5, { id: 'c-nikotin1', kind: 'substance', unit: 'cigarette' }, de)).toBe(
			'7,5 Zigaretten'
		);
		expect(totalLabel(12.5, alcohol, i18n('ru'))).toBe('12,5 г');
		const { writer, text } = createWriter();
		writeHistory(writer, diary, 'alcohol', { from: '2026-11-15', to: '2026-11-21' }, i18n('de'));
		expect(text()).toContain('Vergleich mit 08.11. bis 14.11.2026');
		expect(text()).toContain('Konsummenge: −25 % (76 g → 57 g)');
		expect(text()).toContain('Konsumfreie Tage: 4 von 7 (3 Tage mehr als zuvor)');
		expect(text()).toContain('Aktuell konsumfrei: 2 Tage');
	});

	it('writes the history of all areas one below the other over the same days', async () => {
		const custom = [{ id: 'c-nikotin1', type: 'substance', name: 'Nikotin', unit: 'cigarette' }];
		const diary = diaryOf([
			entry('topics', { topics: ['alcohol', 'media', 'c-nikotin1'], custom }, null, 'main'),
			entry('phase', { topic: 'alcohol', items: [{ drink: 'beer', size: '0,5 l', count: 2 }] }, '2026-11-18'),
			entry('day-summary', { topic: 'alcohol', consumed: false }, '2026-11-19', '2026-11-19_alcohol'),
			entry('phase', { topic: 'media', items: [{ activity: 'video', minutes: 150 }] }, '2026-11-19'),
			entry('phase', { topic: 'c-nikotin1', amount: 12 }, '2026-11-21')
		]);
		const { writer, text } = createWriter();
		writeHistoryAll(writer, diary, { from: '2026-11-18', to: '2026-11-21' }, i18n('de'));
		const out = text();
		expect(out).toContain('# Alle Bereiche');
		expect(out).toContain('Zeitraum: 18.11. bis 21.11.2026');
		expect(out).toContain('Vergleich mit 14.11. bis 17.11.2026');
		expect(out).toContain('Alkohol | keine Angaben im Zeitraum davor | 1 von 4 | 0 Tage | 1 Tag');
		expect(out).toContain('## Alkohol');
		expect(out).toContain('## Medien');
		expect(out).toContain('## Nikotin');
		expect(out).toContain(
			'Einheit: Gramm Alkohol. 1 von 4 Tagen mit Konsum, 1 konsumfreier Tag, 2 Tage ohne Angabe'
		);
		expect(out).toContain('Einheit: Stunden. 1 von 4 Tagen mit Konsum');
		expect(out).toContain('Einheit: Zigaretten. 1 von 4 Tagen mit Konsum');
		expect(out).toContain('Datum | Alkohol | Medien | Nikotin');
		expect(out).toContain('19.11.2026 | kein Konsum | 2 Std. 30 Min. | keine Angabe');
		expect(out).toContain('21.11.2026 | keine Angabe | keine Angabe | 12 Zigaretten');
		expect(out.split('\n').filter((line) => /^\d\d\.11\.2026 \|/.test(line))).toHaveLength(4);
		const all = createWriter();
		consumptionDiary.clientExports?.history?.write(all.writer, {
			entries: [entry('topics', { topics: ['alcohol', 'cannabis'] }, null, 'main')],
			params: { from: '2026-11-15', to: '2026-11-21' },
			i18n: i18n('en')
		} as never);
		expect(all.text()).toContain('# All areas');
		expect(all.text()).toContain('## Cannabis');
		const one = createWriter();
		consumptionDiary.clientExports?.history?.write(one.writer, {
			entries: [entry('topics', { topics: ['alcohol', 'cannabis'] }, null, 'main')],
			params: { area: 'cannabis', from: '2026-11-15', to: '2026-11-21' },
			i18n: i18n('de')
		} as never);
		expect(one.text()).toContain('# Cannabis');
		expect(one.text()).not.toContain('## Alkohol');
	});

	it('sums a day per topic for the counsellor week grid', () => {
		const phases: Phase[] = [
			{ topic: 'alcohol', items: [{ drink: 'beer', size: '0,5 l', count: 3 }] },
			{ topic: 'alcohol', items: [{ drink: 'wine', size: '0,2 l', count: 1 }] },
			{
				topic: 'cannabis',
				items: [
					{ unit: 'joint', count: 2 },
					{ unit: 'bong', count: 1 }
				]
			},
			{
				topic: 'gambling',
				items: [
					{ activity: 'sports', minutes: 45 },
					{ activity: 'lottery', minutes: 30 }
				]
			}
		];
		const de = i18n('de');
		const area = (id: 'alcohol' | 'cannabis' | 'gambling') => ({ id, kind: id });
		const of = (id: string) => phases.filter((phase) => phase.topic === id);
		expect(daySum(area('alcohol'), of('alcohol'), de)).toBe('4 Getränke, ca. 75 g Alkohol');
		expect(daySum(area('cannabis'), of('cannabis'), de)).toBe('2 Joints, 1 Bong');
		expect(daySum(area('gambling'), of('gambling'), de)).toBe('1 Std. 15 Min.');
		expect(itemLabel('alcohol', { drink: 'beer', size: '0,5 l', count: 5 }, de)).toBe('5x 0,5 l Bier');
		expect(itemLabel('cannabis', { unit: 'other', count: 1, text: 'Kekse' }, de)).toBe('Anderes: Kekse');
		const en = i18n('en');
		expect(daySum(area('alcohol'), of('alcohol'), en)).toBe('4 drinks, about 75 g of alcohol');
		expect(daySum(area('cannabis'), of('cannabis'), en)).toBe('2 joints, 1 bong');
		expect(itemLabel('alcohol', { drink: 'spirits', size: '0,02 l / 2 cl', count: 1 }, en)).toBe(
			'1x 0.02 l / 2 cl Spirits'
		);
		expect(itemLabel('gambling', { activity: 'sports', minutes: 45 }, en)).toMatch(/^Sports betting, /);
	});

	it('adds up items of the same kind within one entry for display', () => {
		const de = i18n('de');
		const label = (phase: Phase) => phaseLabel(phase, { id: phase.topic, kind: phase.topic } as never, de);
		const cannabis: Phase = {
			topic: 'cannabis',
			items: [
				{ unit: 'joint', count: 2 },
				{ unit: 'bong', count: 3 },
				{ unit: 'bong', count: 2 },
				{ unit: 'bong', count: 99 },
				{ unit: 'other', count: 1, text: 'Kekse' },
				{ unit: 'other', count: 1, text: 'Tee' }
			]
		};
		expect(label(cannabis)).toBe('2x Joint, 104x Bong, Anderes: Kekse, Anderes: Tee');
		expect(cannabis.items).toHaveLength(6);
		expect(
			label({
				topic: 'alcohol',
				items: [
					{ drink: 'beer', size: '0,5 l', count: 2 },
					{ drink: 'beer', size: '0,33 l', count: 1 },
					{ drink: 'beer', size: '0,5 l', count: 1 }
				]
			})
		).toBe('3x 0,5 l Bier, 1x 0,33 l Bier');
		expect(
			label({
				topic: 'gambling',
				items: [
					{ activity: 'sports', minutes: 30 },
					{ activity: 'sports', minutes: 45 }
				]
			})
		).toBe(itemLabel('gambling', { activity: 'sports', minutes: 75 }, de));
	});

	it('reads yes from phases when the day has no answer', () => {
		const diary = diaryOf([
			entry('topics', { topics: ['alcohol'] }, null, 'main'),
			entry('phase', { topic: 'gambling', items: [] }, '2026-11-19'),
			entry('day-summary', { topic: 'alcohol', consumed: false }, '2026-11-19', '2026-11-19_alcohol')
		]);
		expect(diary.chosen).toEqual(['alcohol']);
		expect(diary.topics).toEqual(['alcohol', 'gambling']);
		expect(consumedOn(diary, '2026-11-19', 'alcohol')).toBe(false);
		expect(consumedOn(diary, '2026-11-19', 'gambling')).toBe(true);
		expect(consumedOn(diary, '2026-11-18', 'alcohol')).toBeNull();
	});

	it('formats sizes for the language', () => {
		expect(sizeLabel('0,375 l', i18n('de'))).toBe('0,375 l');
		expect(sizeLabel('1,0 l', i18n('de'))).toBe('1,0 l');
		expect(sizeLabel('0,375 l', i18n('en'))).toBe('0.375 l');
		expect(sizeLabel('1,0 l', i18n('en'))).toBe('1.0 l');
	});

	it('addresses the client formally or informally', () => {
		expect(i18n('de').m.consumptionDiary.day.ratingQuestion).toBe('Wie bewerten Sie den heutigen Tag?');
		expect(i18n('de', true).m.consumptionDiary.custom.behaviour.dayQuestion).toBe(
			'Hast du heute das Verhalten gezeigt, das du verändern möchtest?'
		);
		const informal = i18n('de', true).m.consumptionDiary;
		for (const topic of [...Object.values(informal.topics), ...Object.values(informal.custom)]) {
			for (const text of [topic.yesIntro, topic.yesMore, topic.noIntro, topic.pastNoIntro, topic.noMore]) {
				expect(text).not.toMatch(/\b(Sie|Ihre?[nm]?|Ihnen)\b/);
			}
		}
	});

	it('exports days with answers, phases and summary, and seeds a valid demo', () => {
		const demo = consumptionDiary.demo?.(i18n('de')) ?? [];
		for (const seed of demo) {
			expect(consumptionDiary.kinds[seed.kind]?.schema.safeParse(seed.data).success).toBe(true);
			if (seed.key && seed.kind !== 'topics') {
				expect(consumptionDiary.kinds[seed.kind]?.keys?.(seed.key)).toBe(true);
			}
		}
		const { writer, text } = createWriter();
		consumptionDiary.exportPdf(writer, {
			entries: demo.map((seed) => entry(seed.kind, seed.data, seed.day ?? null, seed.key ?? null)),
			options: {},
			linked: {},
			counsellors: [],
			i18n: i18n('de')
		});
		const out = text();
		expect(out).toContain('Dokumentierte Themen: Alkohol, Glücksspiel');
		expect(out).toContain('## Alkohol: ja (4 Getränke, ca. 63 g Alkohol)');
		expect(out).toContain('- 3x 0,5 l Bier, 1x 0,02 l / 2 cl Schnaps (19:00 bis 22:30 Uhr)');
		expect(out).toContain('## Glücksspiel: nein');
		expect(out).toContain('An diesem Tag wurde nicht gespielt.');
		expect(out).toContain('Resümee des Tages: Abends Sport gemacht statt Bier.');
		expect(out).toContain('Vorhaben für morgen: Wieder zum Sport gehen.');
		expect(out.indexOf('## Glücksspiel: ja')).toBeLessThan(out.indexOf('## Alkohol: ja'));
	});

	it('writes the export in English', () => {
		const en = i18n('en');
		const demo = consumptionDiary.demo?.(en) ?? [];
		const { writer, text } = createWriter();
		consumptionDiary.exportPdf(writer, {
			entries: demo.map((seed) => entry(seed.kind, seed.data, seed.day ?? null, seed.key ?? null)),
			options: {},
			linked: {},
			counsellors: [],
			i18n: en
		});
		const out = text();
		expect(out).toContain('Topics recorded: Alcohol, Gambling');
		expect(out).toContain('## Alcohol: yes (4 drinks, about 63 g of alcohol)');
		expect(out).toContain('- 3x 0.5 l Beer, 1x 0.02 l / 2 cl Spirits (19:00 to 22:30)');
		expect(out).toContain('## Gambling: no');
		expect(out).toContain('Plan for tomorrow: Go to sport again.');
		expect(out).toContain('Reason or trigger: Argument on the phone');
		expect(out).not.toMatch(/[äöüß]|Uhr\b/);
	});
});
