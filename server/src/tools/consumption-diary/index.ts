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
	ALL_AREAS,
	AREA_COLORS,
	areaColor,
	areaIn,
	areaTexts,
	axisTicks,
	compactTicks,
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
	type Area,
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
	none: '#7cb342'
};

const historyParams = z.object({
	area: z
		.string()
		.refine((value) => value === ALL_AREAS || isArea(value))
		.optional(),
	from: z.string().refine(isDay).optional(),
	to: z.string().refine(isDay).optional()
});

interface Series {
	area: Area;
	label: string;
	days: HistoryDay[];
	scale: HistoryScale;
	unit: string;
	color: string;
}

const seriesOf = (diary: DiaryData, id: AreaId, period: { from: string; to: string }, i18n: I18n): Series => {
	const area = areaIn(diary, id);
	const days = historyOf(diary, id, period.from, period.to);
	const scale = scaleOf(area, days);
	return {
		area,
		label: areaTexts(area, i18n).label,
		days,
		scale,
		unit: scaleLabel(scale, i18n),
		color: AREA_COLORS[areaColor(diary, id)] ?? AREA_COLORS[0]
	};
};

const AXIS = 36;

/**
 * The bars of the "Verlauf" with axis, markers for days without use, and gaps for days without
 * entries; with `strip`, the row of use, no use and no entry below the bars at the same places.
 * Every chart of a PDF has the same left edge and width, so a day is at the same place in each.
 */
const drawChart = (
	pdf: PdfWriter,
	{ days, scale, color }: Series,
	i18n: I18n,
	{ height, strip }: { height: number; strip: boolean }
) => {
	const values = days.map((day) => (day.value === null ? null : scaled(day.value, scale)));
	const ticks = axisTicks(Math.max(0, ...values.map((value) => value ?? 0)));
	const shownTicks = height < 120 ? compactTicks(ticks) : ticks;
	const top = ticks[ticks.length - 1] ?? 1;
	pdf.drawing(height + (strip ? 48 : 40), (doc, box) => {
		const left = box.x + AXIS;
		const width = box.width - AXIS;
		const y0 = box.y + 10 + height;
		const yOf = (value: number) => y0 - (value / top) * height;
		doc.font('regular').fontSize(8);
		for (const tick of shownTicks) {
			doc
				.moveTo(left, yOf(tick))
				.lineTo(left + width, yOf(tick))
				.lineWidth(0.5)
				.strokeColor(COLORS.grid)
				.stroke();
			doc
				.fillColor(COLORS.muted)
				.text(i18n.number(tick), box.x, yOf(tick) - 4, { width: AXIS - 6, align: 'right', lineBreak: false });
		}
		const slot = width / Math.max(days.length, 1);
		const bar = Math.max(Math.min(slot - 2, 28), 1.5);
		const every = Math.ceil(days.length / 12);
		const labels = y0 + (strip ? 18 : 5);
		days.forEach((day, index) => {
			const x = left + index * slot + (slot - bar) / 2;
			const value = values[index] ?? null;
			if (day.state === 'consumed' && value !== null) {
				const h = Math.max((value / top) * height, 1);
				doc
					.roundedRect(x, y0 - h, bar, h, Math.min(2, bar / 2))
					.fillColor(color)
					.fill();
			} else if (day.state === 'consumed') {
				doc
					.circle(x + bar / 2, y0 - 5, 3.2)
					.lineWidth(1.2)
					.strokeColor(color)
					.stroke();
			} else if (day.state === 'none' && !strip) {
				doc
					.circle(x + bar / 2, y0 - 4, 3.2)
					.fillColor(COLORS.none)
					.fill();
			}
			if (strip) {
				stripCell(doc, day, x, y0 + 4, bar, 10, color);
			}
			if (index % every === 0) {
				doc.fillColor(COLORS.muted).text(formatDayMonth(day.day, i18n.lang), x + bar / 2 - 20, labels, {
					width: 40,
					align: 'center',
					lineBreak: false
				});
			}
		});
		doc
			.moveTo(left, y0)
			.lineTo(left + width, y0)
			.lineWidth(0.6)
			.strokeColor(COLORS.muted)
			.stroke();
	});
};

const stripCell = (
	doc: PDFKit.PDFDocument,
	day: HistoryDay,
	x: number,
	y: number,
	width: number,
	height: number,
	color: string
) => {
	if (day.state === 'empty') {
		doc
			.rect(x, y, width, height)
			.lineWidth(0.6)
			.strokeColor(COLORS.muted)
			.dash(2, { space: 1.5 })
			.stroke()
			.undash();
	} else {
		doc
			.rect(x, y, width, height)
			.fillColor(day.state === 'consumed' ? color : COLORS.none)
			.fill();
	}
};

/** One row of the legend: what bars, strip cells, circles and gaps mean. */
const drawLegend = (pdf: PdfWriter, bars: string, color: string, i18n: I18n, strip = false) => {
	const texts = i18n.m.consumptionDiary.history;
	const entries: Array<[string, (doc: PDFKit.PDFDocument, x: number, y: number) => void]> = [
		[bars, (doc, x, y) => doc.rect(x, y, 10, 10).fillColor(color).fill()],
		[
			texts.legendNone,
			(doc, x, y) =>
				(strip ? doc.rect(x, y, 10, 10) : doc.circle(x + 5, y + 5, 3.5)).fillColor(COLORS.none).fill()
		],
		[
			texts.legendUnknown,
			(doc, x, y) =>
				doc
					.circle(x + 5, y + 5, 3.5)
					.lineWidth(1.2)
					.strokeColor(color)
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
const drawStrip = (pdf: PdfWriter, days: HistoryDay[], color: string) => {
	pdf.drawing(22, (doc, box) => {
		const cell = Math.min(box.width / Math.max(days.length, 1), 18);
		days.forEach((day, index) => {
			stripCell(doc, day, box.x + index * cell, box.y, Math.max(cell - 2, 1), 14, color);
		});
	});
};

const changeOf = (change: number, number: I18n['number']) =>
	`${change > 0 ? '+' : change < 0 ? '−' : '±'}${number(Math.abs(change))} %`;

const freeChangeOf = (change: number | null, { m, t }: I18n) => {
	const texts = m.consumptionDiary.history;
	return change === null
		? texts.noComparison
		: change > 0
			? t(texts.freeMore, { count: change })
			: change < 0
				? t(texts.freeFewer, { count: -change })
				: texts.freeSame;
};

const writeOverview = (pdf: PdfWriter, summary: HistorySummary, duration: boolean, i18n: I18n) => {
	const { m, t, number } = i18n;
	const texts = m.consumptionDiary.history;
	const change = summary.amountChange;
	pdf.subheading(texts.overview);
	pdf.paragraph(
		[
			`${duration ? texts.duration : texts.amount}: ${
				change === null ? texts.noComparison : `${changeOf(change, number)} (${texts.change})`
			}`,
			`${texts.freeDays}: ${t(texts.freeOf, { count: summary.noneDays, total: summary.total })} (${freeChangeOf(
				summary.noneChange,
				i18n
			)})`,
			`${texts.current}: ${t(texts.streak, { count: summary.currentStreak })}`,
			`${texts.longest}: ${t(texts.streak, { count: summary.longestStreak })}`
		].join('\n')
	);
};

const frequencyOf = (days: HistoryDay[], { m, t }: I18n) => {
	const texts = m.consumptionDiary.history;
	const counts = countsOf(days);
	return [
		t(texts.daysWith, { count: counts.consumed, total: counts.total }),
		t(texts.daysNone, { count: counts.none }),
		t(texts.daysEmpty, { count: counts.empty })
	].join(', ');
};

const periodLine = (period: { from: string; to: string }, { m, t, lang }: I18n) =>
	t(m.consumptionDiary.history.pdfPeriod, { period: formatPeriod(period.from, period.to, lang) });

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
	const series = seriesOf(diary, area, period, i18n);
	pdf.heading(series.label);
	pdf.paragraph([periodLine(period, i18n), t(texts.pdfUnit, { unit: series.unit })].join('\n'), {
		muted: true
	});
	writeOverview(pdf, summaryOf(diary, area, period.from, period.to), isDurationArea(series.area), i18n);
	drawChart(pdf, series, i18n, { height: 190, strip: false });
	drawLegend(pdf, t(texts.perDay, { unit: series.unit }), series.color, i18n);
	pdf.subheading(texts.frequency);
	drawStrip(pdf, series.days, series.color);
	pdf.paragraph(frequencyOf(series.days, i18n));
	pdf.subheading(texts.pdfDays);
	pdf.table(
		[
			{ label: texts.date, width: 1 },
			{ label: texts.value, width: 2 }
		],
		series.days.map((day) => [formatDay(day.day, lang), valueLabel(day, series.area, i18n)])
	);
};

const COMPACT_HEIGHT = 80;

/**
 * The "Verlauf" of all areas as PDF: period, the overview as a table, one legend, then a smaller
 * chart per area with its unit and frequency, all over the same days, and the values per day.
 */
export const writeHistoryAll = (
	pdf: PdfWriter,
	diary: DiaryData,
	period: { from: string; to: string },
	i18n: I18n
) => {
	const { m, t, lang, number } = i18n;
	const texts = m.consumptionDiary.history;
	const series = diary.topics.map((id) => seriesOf(diary, id, period, i18n));
	pdf.heading(texts.allAreas);
	pdf.paragraph(periodLine(period, i18n), { muted: true });
	if (series.length === 0) {
		pdf.paragraph(texts.noAreas, { muted: true });
		return;
	}
	pdf.subheading(texts.overview);
	pdf.table(
		[
			{ label: texts.area, width: 1.3 },
			{ label: texts.changeColumn, width: 1.4 },
			{ label: texts.freeDays, width: 1.6 },
			{ label: texts.current, width: 1 },
			{ label: texts.longest, width: 1 }
		],
		series.map((item) => {
			const summary = summaryOf(diary, item.area.id, period.from, period.to);
			const change = summary.amountChange;
			return [
				item.label,
				change === null
					? texts.noComparison
					: `${changeOf(change, number)} ${isDurationArea(item.area) ? texts.duration : texts.amount}`,
				[
					t(texts.freeOf, { count: summary.noneDays, total: summary.total }),
					summary.noneChange === null ? '' : ` (${freeChangeOf(summary.noneChange, i18n)})`
				].join(''),
				t(texts.streak, { count: summary.currentStreak }),
				t(texts.streak, { count: summary.longestStreak })
			];
		})
	);
	pdf.spacer();
	drawLegend(pdf, texts.legendBars, COLORS.muted, i18n, true);
	for (const item of series) {
		pdf.subheading(item.label, 30 + COMPACT_HEIGHT + 48);
		pdf.paragraph(`${t(texts.pdfUnit, { unit: item.unit })}. ${frequencyOf(item.days, i18n)}`, {
			muted: true
		});
		drawChart(pdf, item, i18n, { height: COMPACT_HEIGHT, strip: true });
	}
	pdf.subheading(texts.pdfDays);
	pdf.table(
		[{ label: texts.date, width: 1 }, ...series.map((item) => ({ label: item.label, width: 1 }))],
		(series[0]?.days ?? []).map((day, index) => [
			formatDay(day.day, lang),
			...series.map((item) => valueLabel(item.days[index] ?? day, item.area, i18n))
		])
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
				if (area && area !== ALL_AREAS) {
					writeHistory(pdf, diaryOf(entries), area as AreaId, period, i18n);
				} else {
					writeHistoryAll(pdf, diaryOf(entries), period, i18n);
				}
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
