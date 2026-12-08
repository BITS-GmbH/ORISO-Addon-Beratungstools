import { z } from 'zod';
import type { Entry } from '../../../../shared/api.ts';
import type { I18n } from '../../../../shared/i18n/index.ts';
import type { Argument, Side } from '../../../../shared/tools/balance.ts';
import {
	ARGUMENT_KIND,
	calculate,
	CATEGORIES,
	CATEGORY_IDS,
	CONCLUSION_KEY,
	CONCLUSION_KIND,
	formatValue,
	MAX_ARGUMENTS,
	MAX_CONCLUSION_LENGTH,
	MAX_TEXT_LENGTH,
	POLE_VARIANTS,
	polesOf,
	ratingLabel,
	tendency
} from '../../../../shared/tools/balance.ts';
import type { PdfWriter } from '../../core/pdf.ts';
import type { ServerTool } from '../types.ts';

export const argumentSchema = z.object({
	category: z.enum(['A', 'B', 'C', 'D']),
	text: z.string().trim().min(1).max(MAX_TEXT_LENGTH),
	rating: z.number().int().min(0).max(3)
});

export const conclusionSchema = z.object({ text: z.string().trim().min(1).max(MAX_CONCLUSION_LENGTH) });

const PRO_COLOR = '#225e65';
const CONTRA_COLOR = '#c25e22';

const CONTRA_FIRST = [...CATEGORY_IDS].sort(
	(a, b) => Number(CATEGORIES[a].side === 'pro') - Number(CATEGORIES[b].side === 'pro')
);

const withSide = (label: string, side: string) => (label.includes(side) ? label : `${label} (${side})`);

const summaryOf = (args: Argument[], i18n: I18n) => {
	const { m, t } = i18n;
	const texts = m.balance;
	const result = calculate(args);
	return result.value === null
		? texts.pdf.inactive
		: t(texts.pdf.summary, {
				value: formatValue(result.value, i18n),
				tendency: tendency(result.value, i18n),
				pro: t(texts.sidePoints, { side: texts.sides.pro, count: result.pro }),
				contra: t(texts.sidePoints, { side: texts.sides.contra, count: result.contra })
			});
};

const argumentsOf = (entries: Entry[]) =>
	entries.filter((e) => e.kind === ARGUMENT_KIND).map((e) => e.data as Argument);

const conclusionOf = (entries: Entry[]) =>
	entries.find((e) => e.kind === CONCLUSION_KIND)?.data as { text: string } | undefined;

/** CONTRA and PRO side by side, each argument with its relevance, then the points of each side. */
const writeSides = (
	writer: PdfWriter,
	args: Argument[],
	poles: { contra: string; pro: string },
	i18n: I18n
) => {
	const { m, t } = i18n;
	const texts = m.balance;
	const result = calculate(args);
	const side = (name: Side) =>
		CONTRA_FIRST.filter((id) => CATEGORIES[id].side === name).flatMap((id) =>
			args.filter((arg) => arg.category === id)
		);
	const contra = side('contra');
	const pro = side('pro');
	const relevance = (arg: Argument | undefined) =>
		arg ? t(texts.counsellor.relevanceValue, { label: ratingLabel(arg.rating, m), count: arg.rating }) : '';
	writer.table(
		[
			{ label: withSide(poles.contra, texts.sides.contra), width: 3 },
			{ label: texts.counsellor.relevance, width: 1.5 },
			{ label: withSide(poles.pro, texts.sides.pro), width: 3 },
			{ label: texts.counsellor.relevance, width: 1.5 }
		],
		[
			...Array.from({ length: Math.max(contra.length, pro.length) }, (_, row) => [
				contra[row]?.text ?? '',
				relevance(contra[row]),
				pro[row]?.text ?? '',
				relevance(pro[row])
			]),
			[
				m.documentation.total,
				t(texts.sidePoints, { side: texts.sides.contra, count: result.contra }),
				m.documentation.total,
				t(texts.sidePoints, { side: texts.sides.pro, count: result.pro })
			]
		]
	);
};

export const balance: ServerTool = {
	id: 'balance',
	kinds: {
		[ARGUMENT_KIND]: { schema: argumentSchema, max: MAX_ARGUMENTS },
		[CONCLUSION_KIND]: { schema: conclusionSchema, keys: (key) => key === CONCLUSION_KEY }
	},
	options: {
		intro: {
			type: 'string',
			title: 'Einleitung',
			description: 'Ersetzt den Text unter „Wobei hilft Ihnen die Übung?“. Leer lassen für den Standardtext.',
			maxLength: 1500,
			format: 'textarea',
			default: ''
		},
		poles: {
			type: 'string',
			title: 'Beschriftung der Waage',
			description: 'Die Varianten aus der Tool-Beschreibung (CONTRA / PRO).',
			enum: POLE_VARIANTS,
			default: POLE_VARIANTS[0]
		}
	},
	exportPdf(pdf, { entries, options, i18n }) {
		const { m, t } = i18n;
		const texts = m.balance;
		const args = argumentsOf(entries);
		const conclusion = conclusionOf(entries);
		const result = calculate(args);
		const poles = polesOf(options.poles, m);

		pdf.heading(texts.pdf.result);
		pdf.drawing(64, (doc, { x, y, width }) => {
			const barY = y + 22;
			const gradient = doc.linearGradient(x, 0, x + width, 0);
			gradient.stop(0, CONTRA_COLOR).stop(0.5, '#e7eaec').stop(1, PRO_COLOR);
			doc.roundedRect(x, barY, width, 8, 4).fill(gradient);
			doc
				.font('bold')
				.fontSize(9)
				.fillColor(CONTRA_COLOR)
				.text(withSide(poles.contra, texts.sides.contra), x, y, { width: width / 2 });
			doc.fillColor(PRO_COLOR).text(withSide(poles.pro, texts.sides.pro), x + width / 2, y, {
				width: width / 2,
				align: 'right'
			});
			doc.font('regular').fontSize(8).fillColor('#545f63');
			doc.text('−10', x, barY + 14, { width: 40 });
			doc.text('0', x + width / 2 - 20, barY + 14, { width: 40, align: 'center' });
			doc.text('+10', x + width - 40, barY + 14, { width: 40, align: 'right' });
			if (result.value !== null) {
				const markerX = x + ((result.value + 10) / 20) * width;
				doc.rect(markerX - 1.5, barY - 6, 3, 20).fill('#1a1c1e');
				doc.polygon([markerX - 5, barY - 12], [markerX + 5, barY - 12], [markerX, barY - 6]).fill('#1a1c1e');
			}
		});
		pdf.paragraph(summaryOf(args, i18n));

		pdf.heading(texts.pdf.conclusion);
		pdf.paragraph(conclusion?.text ?? texts.pdf.noConclusion, { muted: !conclusion });

		pdf.heading(texts.pdf.arguments);
		for (const category of CONTRA_FIRST) {
			pdf.subheading(
				t(texts.categoryWithSide, {
					category: texts.categories[category].long,
					side: texts.sides[CATEGORIES[category].side]
				})
			);
			const items = args.filter((arg) => arg.category === category);
			if (items.length === 0) {
				pdf.paragraph(texts.pdf.noEntries, { muted: true });
			}
			for (const item of items) {
				pdf.item(item.text, t(texts.pdf.rating, { label: ratingLabel(item.rating, m), count: item.rating }));
			}
			pdf.spacer(4);
		}
	},
	exportDocumentation(writer, { entries, options, i18n }) {
		const texts = i18n.m.balance;
		const args = argumentsOf(entries);
		const conclusion = conclusionOf(entries);
		writer.heading(texts.pdf.result);
		writer.paragraph(summaryOf(args, i18n));
		writer.heading(texts.pdf.conclusion);
		writer.paragraph(conclusion?.text ?? texts.pdf.noConclusion, { muted: !conclusion });
		writer.heading(texts.pdf.arguments);
		if (args.length === 0) {
			writer.paragraph(texts.pdf.noEntries, { muted: true });
			return;
		}
		writeSides(writer, args, polesOf(options.poles, i18n.m), i18n);
	}
};
