import { z } from 'zod';
import { ACTIVITY_TOOL } from '../../../../shared/activities.ts';
import {
	addDays,
	formatDay,
	formatDayLong,
	formatDayMonth,
	formatPeriod,
	isDay
} from '../../../../shared/days.ts';
import type { I18n } from '../../../../shared/i18n/index.ts';
import {
	areaIn,
	areaTexts,
	axisTicks,
	consumedOn,
	countsOf,
	CUSTOM_ID_PATTERN,
	DAY_NOTE_KIND,
	daysOf,
	daySum,
	diaryOf,
	DRINK_IDS,
	GAME_IDS,
	gramsOf,
	historyOf,
	isArea,
	isDurationArea,
	MAX_ACTIVITY_LENGTH,
	MAX_AMOUNT,
	MAX_AREA_NAME,
	MAX_COUNT,
	MAX_CUSTOM_AREAS,
	MAX_ITEMS,
	MAX_MINUTES,
	MAX_PHASES,
	MAX_TEXT_LENGTH,
	MEDIA_IDS,
	periodRange,
	PHASE_KIND,
	phaseLabel,
	phasesOn,
	scaled,
	scaleLabel,
	scaleOf,
	SUBSTANCE_UNITS,
	SUMMARY_KIND,
	summaryKey,
	summaryOf,
	timeRange,
	TOPIC_IDS,
	TOPICS_KEY,
	TOPICS_KIND,
	valueLabel,
	type AreaId,
	type DiaryData,
	type HistoryDay,
	type HistoryScale,
	type HistorySummary
} from '../../../../shared/tools/consumption-diary.ts';
import type { Entry } from '../../../../shared/api.ts';
import type { PdfWriter } from '../../core/pdf.ts';
import type { SeedEntry, ServerTool } from '../types.ts';

const text = z
	.string()
	.trim()
	.max(MAX_TEXT_LENGTH)
	.optional()
	.transform((value) => value || undefined);
const time = z
	.union([z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), z.literal('')])
	.optional()
	.transform((value) => value || undefined);
const count = z.number().int().min(1).max(MAX_COUNT);
const minutes = z.number().int().min(1).max(MAX_MINUTES);
const base = { start: time, end: time, context: text, trigger: text };
const customId = z.string().regex(CUSTOM_ID_PATTERN) as z.ZodType<`c-${string}`>;
const areaId = z.string().refine(isArea, 'unknown area') as z.ZodType<AreaId>;

const alcoholItem = z
	.object({ drink: z.enum(DRINK_IDS as [string, ...string[]]), size: z.string(), count })
	.refine((item) => gramsOf(item.drink, item.size) !== null, { message: 'unknown size' });
const cannabisItem = z
	.object({
		unit: z.enum(['joint', 'bong', 'other']),
		count,
		text: z.string().trim().max(200).optional()
	})
	.refine((item) => item.unit !== 'other' || Boolean(item.text), { message: 'describe the other kind' });
const durationItem = (ids: string[]) =>
	z.object({ activity: z.string().refine((id) => ids.includes(id), 'unknown activity'), minutes });
const behaviourItem = z.object({ activity: z.string().trim().min(1).max(MAX_ACTIVITY_LENGTH), minutes });

/** Only a single time is kept as the start, so "19:00 Uhr" reads the same however it was entered. */
const singleTimeAsStart = <T extends { start?: string; end?: string }>(phase: T): T =>
	!phase.start && phase.end ? { ...phase, start: phase.end, end: undefined } : phase;

export const phaseSchema = z
	.union([
		z.discriminatedUnion('topic', [
			z.object({ topic: z.literal('alcohol'), items: z.array(alcoholItem).max(MAX_ITEMS), ...base }),
			z.object({ topic: z.literal('cannabis'), items: z.array(cannabisItem).max(MAX_ITEMS), ...base }),
			z.object({
				topic: z.literal('gambling'),
				items: z.array(durationItem(GAME_IDS)).max(MAX_ITEMS),
				...base
			}),
			z.object({
				topic: z.literal('media'),
				items: z.array(durationItem(MEDIA_IDS)).max(MAX_ITEMS),
				device: text,
				...base
			})
		]),
		z.object({ topic: customId, amount: z.number().positive().max(MAX_AMOUNT), ...base }).strict(),
		z.object({ topic: customId, items: z.array(behaviourItem).min(1).max(MAX_ITEMS), ...base }).strict()
	])
	.transform((phase) => {
		const normalised = singleTimeAsStart(phase);
		return Object.fromEntries(Object.entries(normalised).filter(([, value]) => value !== undefined));
	});

export const summarySchema = z.object({ topic: areaId, consumed: z.boolean() });

export const dayNoteSchema = z.object({ rating: text, plan: text });

const customAreaSchema = z.discriminatedUnion('type', [
	z.object({
		id: customId,
		type: z.literal('substance'),
		name: z.string().trim().min(1).max(MAX_AREA_NAME),
		unit: z.enum(SUBSTANCE_UNITS),
		deleted: z.boolean().optional()
	}),
	z.object({
		id: customId,
		type: z.literal('behaviour'),
		name: z.string().trim().min(1).max(MAX_AREA_NAME),
		deleted: z.boolean().optional()
	})
]);

export const topicsSchema = z
	.object({
		topics: z.array(areaId),
		custom: z.array(customAreaSchema).max(MAX_CUSTOM_AREAS).default([])
	})
	.transform(({ topics, custom }) => {
		const active = custom.filter((area) => !area.deleted).map((area) => area.id);
		return {
			topics: [...TOPIC_IDS, ...active].filter((id) => topics.includes(id)),
			custom
		};
	})
	.refine(({ topics }) => topics.length > 0, 'choose at least one area')
	.refine(({ custom }) => new Set(custom.map((area) => area.id)).size === custom.length, 'duplicate area');

/** `2026-11-20_alcohol`, `2026-11-20_c-ab12cd34` */
export const isSummaryKey = (key: string): boolean => {
	const [day = '', area = '', ...rest] = key.split('_');
	return rest.length === 0 && isDay(day) && isArea(area);
};

const COLORS = {
	text: '#1a1c1e',
	muted: '#545f63',
	grid: '#d6dcde',
	bar: '#225e65',
	none: '#7cb342',
	empty: '#ffffff'
};

const historyParams = z.object({
	area: z.string().refine(isArea),
	from: z.string().refine(isDay).optional(),
	to: z.string().refine(isDay).optional()
});

/** The bars of the "Verlauf" with axis, markers for days without use, and gaps for days without entries. */
const drawChart = (pdf: PdfWriter, days: HistoryDay[], scale: HistoryScale, i18n: I18n) => {
	const values = days.map((day) => (day.value === null ? null : scaled(day.value, scale)));
	const ticks = axisTicks(Math.max(0, ...values.map((value) => value ?? 0)));
	const top = ticks[ticks.length - 1] ?? 1;
	pdf.drawing(230, (doc, box) => {
		const left = box.x + 36;
		const width = box.width - 36;
		const height = 190;
		const y0 = box.y + 10 + height;
		const yOf = (value: number) => y0 - (value / top) * height;
		doc.font('regular').fontSize(8);
		for (const tick of ticks) {
			doc
				.moveTo(left, yOf(tick))
				.lineTo(left + width, yOf(tick))
				.lineWidth(0.5)
				.strokeColor(COLORS.grid)
				.stroke();
			doc
				.fillColor(COLORS.muted)
				.text(i18n.number(tick), box.x, yOf(tick) - 4, { width: 30, align: 'right', lineBreak: false });
		}
		const slot = width / Math.max(days.length, 1);
		const bar = Math.max(Math.min(slot - 2, 28), 1.5);
		const every = Math.ceil(days.length / 12);
		days.forEach((day, index) => {
			const x = left + index * slot + (slot - bar) / 2;
			const value = values[index] ?? null;
			if (day.state === 'consumed' && value !== null) {
				const h = Math.max((value / top) * height, 1);
				doc
					.roundedRect(x, y0 - h, bar, h, Math.min(2, bar / 2))
					.fillColor(COLORS.bar)
					.fill();
			} else if (day.state === 'consumed') {
				doc
					.circle(x + bar / 2, y0 - 5, 3.2)
					.lineWidth(1.2)
					.strokeColor(COLORS.bar)
					.stroke();
			} else if (day.state === 'none') {
				doc
					.circle(x + bar / 2, y0 - 4, 3.2)
					.fillColor(COLORS.none)
					.fill();
			}
			if (index % every === 0) {
				doc.fillColor(COLORS.muted).text(formatDayMonth(day.day, i18n.lang), x + bar / 2 - 20, y0 + 5, {
					width: 40,
					align: 'center',
					lineBreak: false
				});
			}
		});
	});
};

/** One row of the legend: what bars, filled and hollow circles and gaps mean. */
const drawLegend = (pdf: PdfWriter, unit: string, i18n: I18n) => {
	const texts = i18n.m.consumptionDiary.history;
	const entries: Array<[string, (doc: PDFKit.PDFDocument, x: number, y: number) => void]> = [
		[i18n.t(texts.perDay, { unit }), (doc, x, y) => doc.rect(x, y, 10, 10).fillColor(COLORS.bar).fill()],
		[
			texts.legendNone,
			(doc, x, y) =>
				doc
					.circle(x + 5, y + 5, 3.5)
					.fillColor(COLORS.none)
					.fill()
		],
		[
			texts.legendUnknown,
			(doc, x, y) =>
				doc
					.circle(x + 5, y + 5, 3.5)
					.lineWidth(1.2)
					.strokeColor(COLORS.bar)
					.stroke()
		],
		[
			texts.legendEmpty,
			(doc, x, y) =>
				doc
					.rect(x, y, 10, 10)
					.lineWidth(0.8)
					.strokeColor(COLORS.muted)
					.dash(2, { space: 1.5 })
					.stroke()
					.undash()
		]
	];
	pdf.drawing(36, (doc, box) => {
		doc.font('regular').fontSize(8.5);
		let x = box.x;
		let y = box.y + 2;
		for (const [label, symbol] of entries) {
			const labelWidth = doc.widthOfString(label) + 28;
			if (x + labelWidth > box.x + box.width) {
				x = box.x;
				y += 16;
			}
			symbol(doc, x, y);
			doc.fillColor(COLORS.text).text(label, x + 15, y + 1, { lineBreak: false });
			x += labelWidth;
		}
	});
};

/** Consumption days, days without consumption and days without entry as a strip of cells. */
const drawStrip = (pdf: PdfWriter, days: HistoryDay[]) => {
	pdf.drawing(22, (doc, box) => {
		const cell = Math.min(box.width / Math.max(days.length, 1), 18);
		days.forEach((day, index) => {
			const x = box.x + index * cell;
			const size = Math.max(cell - 2, 1);
			if (day.state === 'empty') {
				doc
					.rect(x, box.y, size, 14)
					.lineWidth(0.6)
					.strokeColor(COLORS.muted)
					.dash(2, { space: 1.5 })
					.stroke()
					.undash();
			} else {
				doc
					.rect(x, box.y, size, 14)
					.fillColor(day.state === 'consumed' ? COLORS.bar : COLORS.none)
					.fill();
			}
		});
	});
};

const writeOverview = (pdf: PdfWriter, summary: HistorySummary, duration: boolean, i18n: I18n) => {
	const { m, t, number } = i18n;
	const texts = m.consumptionDiary.history;
	const change = summary.amountChange;
	const free = summary.noneChange;
	pdf.subheading(texts.overview);
	pdf.paragraph(
		[
			`${duration ? texts.duration : texts.amount}: ${
				change === null
					? texts.noComparison
					: `${change > 0 ? '+' : change < 0 ? '−' : '±'}${number(Math.abs(change))} % (${texts.change})`
			}`,
			`${texts.freeDays}: ${t(texts.freeOf, { count: summary.noneDays, total: summary.total })} (${
				free === null
					? texts.noComparison
					: free > 0
						? t(texts.freeMore, { count: free })
						: free < 0
							? t(texts.freeFewer, { count: -free })
							: texts.freeSame
			})`,
			`${texts.current}: ${t(texts.streak, { count: summary.currentStreak })}`,
			`${texts.longest}: ${t(texts.streak, { count: summary.longestStreak })}`
		].join('\n')
	);
};

/** The "Verlauf" of one area as PDF: period, unit, chart with legend, frequency and the values per day. */
export const writeHistory = (
	pdf: PdfWriter,
	diary: DiaryData,
	area: AreaId,
	period: { from: string; to: string },
	i18n: I18n
) => {
	const { m, t, lang } = i18n;
	const texts = m.consumptionDiary.history;
	const resolved = areaIn(diary, area);
	const days = historyOf(diary, area, period.from, period.to);
	const scale = scaleOf(resolved, days);
	const unit = scaleLabel(scale, i18n);
	const counts = countsOf(days);
	pdf.heading(areaTexts(resolved, i18n).label);
	pdf.paragraph(
		[
			t(texts.pdfPeriod, { period: formatPeriod(period.from, period.to, lang) }),
			t(texts.pdfUnit, { unit })
		].join('\n'),
		{ muted: true }
	);
	writeOverview(pdf, summaryOf(diary, area, period.from, period.to), isDurationArea(resolved), i18n);
	drawChart(pdf, days, scale, i18n);
	drawLegend(pdf, unit, i18n);
	pdf.subheading(texts.frequency);
	drawStrip(pdf, days);
	pdf.paragraph(
		[
			t(texts.daysWith, { count: counts.consumed, total: counts.total }),
			t(texts.daysNone, { count: counts.none }),
			t(texts.daysEmpty, { count: counts.empty })
		].join(', ')
	);
	pdf.subheading(texts.pdfDays);
	pdf.table(
		[
			{ label: texts.date, width: 1 },
			{ label: texts.value, width: 2 }
		],
		days.map((day) => [formatDay(day.day, lang), valueLabel(day, resolved, i18n)])
	);
};

const writeDiary = (pdf: PdfWriter, entries: Entry[], i18n: I18n) => {
	const { m, t } = i18n;
	const texts = m.consumptionDiary;
	const diary = diaryOf(entries);
	const days = daysOf(diary);
	if (days.length === 0) {
		pdf.paragraph(texts.pdf.noEntries, { muted: true });
		return;
	}
	if (diary.chosen.length) {
		pdf.paragraph(
			t(texts.pdf.topics, {
				topics: diary.chosen.map((id) => areaTexts(areaIn(diary, id), i18n).label).join(', ')
			}),
			{ muted: true }
		);
	}
	for (const day of days) {
		pdf.heading(formatDayLong(day, i18n.lang));
		for (const id of diary.topics) {
			const consumed = consumedOn(diary, day, id);
			if (consumed === null) {
				continue;
			}
			const area = areaIn(diary, id);
			const areaText = areaTexts(area, i18n);
			const phases = phasesOn(diary, day, id);
			pdf.subheading(
				consumed
					? t(texts.pdf.answerYes, {
							topic: areaText.label,
							sum: daySum(
								area,
								phases.map((p) => p.data),
								i18n
							)
						})
					: t(texts.pdf.answerNo, { topic: areaText.label })
			);
			if (!consumed) {
				pdf.paragraph(areaText.none, { muted: true });
			}
			for (const { data: phase } of phases) {
				const when = timeRange(phase, i18n);
				pdf.item(phaseLabel(phase, area, i18n), when || undefined);
				const details = [
					phase.topic === 'media' && phase.device ? t(texts.pdf.device, { device: phase.device }) : '',
					phase.context ? t(texts.pdf.context, { context: phase.context }) : '',
					phase.trigger ? t(texts.pdf.trigger, { trigger: phase.trigger }) : ''
				].filter(Boolean);
				if (details.length) {
					pdf.paragraph(details.join('\n'));
				}
			}
		}
		const note = diary.notes.get(day)?.data;
		if (note?.rating) {
			pdf.field(texts.pdf.summary, note.rating);
		}
		if (note?.plan) {
			pdf.field(texts.pdf.plan, note.plan);
		}
	}
};

/** Days by areas (amount, "kein Konsum" or no answer) with the days without use, then the details per day. */
const writeDocumentation = (writer: PdfWriter, entries: Entry[], i18n: I18n) => {
	const { m, t, lang } = i18n;
	const texts = m.consumptionDiary;
	const diary = diaryOf(entries);
	const days = daysOf(diary);
	if (days.length === 0) {
		writer.paragraph(texts.pdf.noEntries, { muted: true });
		return;
	}
	const areas = diary.topics.filter((id) => days.some((day) => consumedOn(diary, day, id) !== null));
	const amount = (day: string, id: AreaId) => {
		const consumed = consumedOn(diary, day, id);
		if (consumed === null) {
			return '–';
		}
		const phases = phasesOn(diary, day, id).map((phase) => phase.data);
		if (!consumed) {
			return texts.history.stateNone;
		}
		return phases.length ? daySum(areaIn(diary, id), phases, i18n) : texts.history.stateUnknown;
	};
	const freeDays = (id: AreaId) => {
		const answered = days.map((day) => consumedOn(diary, day, id)).filter((consumed) => consumed !== null);
		return t(texts.history.freeOf, {
			count: answered.filter((consumed) => !consumed).length,
			total: answered.length
		});
	};
	if (areas.length > 0) {
		writer.heading(m.documentation.perDay);
		writer.table(
			[
				{ label: m.documentation.day, width: 1 },
				...areas.map((id) => ({ label: areaTexts(areaIn(diary, id), i18n).label, width: 1.5 }))
			],
			[
				...days.map((day) => [formatDay(day, lang), ...areas.map((id) => amount(day, id))]),
				[texts.history.freeDays, ...areas.map(freeDays)]
			]
		);
	}
	const details = days.flatMap((day) => {
		const phases = areas.flatMap((id) => {
			const area = areaIn(diary, id);
			const label = areaTexts(area, i18n).label;
			return phasesOn(diary, day, id).map(({ data: phase }) =>
				[
					`${label}: ${phaseLabel(phase, area, i18n)}`,
					timeRange(phase, i18n),
					phase.topic === 'media' && phase.device ? t(texts.pdf.device, { device: phase.device }) : '',
					phase.context ? t(texts.pdf.context, { context: phase.context }) : '',
					phase.trigger ? t(texts.pdf.trigger, { trigger: phase.trigger }) : ''
				]
					.filter(Boolean)
					.join(', ')
			);
		});
		const note = diary.notes.get(day)?.data;
		const lines = [
			...phases,
			...(note?.rating ? [`${texts.pdf.summary}: ${note.rating}`] : []),
			...(note?.plan ? [`${texts.pdf.plan}: ${note.plan}`] : [])
		];
		return lines.length ? [{ day, lines }] : [];
	});
	if (details.length > 0) {
		writer.heading(m.documentation.details);
		for (const { day, lines } of details) {
			writer.subheading(formatDayLong(day, lang));
			for (const line of lines) {
				writer.item(line);
			}
		}
	}
};

export const consumptionDiary: ServerTool = {
	id: 'consumption-diary',
	kinds: {
		[TOPICS_KIND]: { schema: topicsSchema, keys: (key) => key === TOPICS_KEY },
		[SUMMARY_KIND]: { schema: summarySchema, keys: isSummaryKey, dated: true },
		[PHASE_KIND]: { schema: phaseSchema, dated: true, max: MAX_PHASES },
		[DAY_NOTE_KIND]: { schema: dayNoteSchema, keys: isDay, dated: true }
	},
	reads: [ACTIVITY_TOOL],
	exportRange: true,
	options: {
		intro: {
			type: 'string',
			title: 'Einleitung',
			description:
				'Ersetzt den Text unter „Wobei hilft Ihnen das Tagebuch?“. Leer lassen für den Standardtext.',
			maxLength: 2000,
			format: 'textarea',
			default: ''
		}
	},
	exportPdf(pdf, { entries, i18n }) {
		writeDiary(pdf, entries, i18n);
	},
	exportDocumentation(writer, { entries, i18n }) {
		writeDocumentation(writer, entries, i18n);
	},
	clientExports: {
		history: {
			title: ({ m }) => m.consumptionDiary.history.pdfTitle,
			counsellors: true,
			write(pdf, { entries, params, i18n }) {
				const { area, from, to } = historyParams.parse(params);
				const today = new Date().toISOString().slice(0, 10);
				const period = periodRange('custom', today, { from: from ?? addDays(today, -6), to: to ?? today });
				writeHistory(pdf, diaryOf(entries), area, period, i18n);
			}
		}
	},
	demo: ({ m }) => {
		const texts = m.consumptionDiary.demo;
		const today = new Date().toISOString().slice(0, 10);
		const summary = (offset: number, topic: AreaId, consumed: boolean) => {
			const day = addDays(today, offset);
			return { kind: SUMMARY_KIND, key: summaryKey(day, topic), day, data: { topic, consumed } };
		};
		const note = (offset: number, rating: string, plan?: string) => {
			const day = addDays(today, offset);
			return { kind: DAY_NOTE_KIND, key: day, day, data: { rating, ...(plan ? { plan } : {}) } };
		};
		const seeds: SeedEntry[] = [
			{ kind: TOPICS_KIND, key: TOPICS_KEY, data: { topics: ['alcohol', 'gambling'], custom: [] } },
			summary(-1, 'alcohol', true),
			{
				kind: PHASE_KIND,
				day: addDays(today, -1),
				data: {
					topic: 'alcohol',
					start: '19:00',
					end: '22:30',
					items: [
						{ drink: 'beer', size: '0,5 l', count: 3 },
						{ drink: 'spirits', size: '0,02 l / 2 cl', count: 1 }
					],
					context: texts.alcoholContext,
					trigger: texts.alcoholTrigger
				}
			},
			summary(-1, 'gambling', false),
			note(-1, texts.alcoholRating, texts.alcoholPlan),
			summary(-2, 'alcohol', false),
			summary(-2, 'gambling', true),
			{
				kind: PHASE_KIND,
				day: addDays(today, -2),
				data: {
					topic: 'gambling',
					start: '17:30',
					end: '19:00',
					items: [{ activity: 'online-sports', minutes: 90 }],
					context: texts.gamblingContext,
					trigger: texts.gamblingTrigger
				}
			},
			note(-2, texts.soberRating, texts.soberPlan)
		];
		return seeds;
	}
};
