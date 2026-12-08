import { z } from 'zod';
import type { Activity } from '../../../../shared/tools/traffic-light.ts';
import {
	ACTIVITY_KIND,
	LEVEL_COLOURS,
	LEVEL_VALUES,
	MAX_ACTIVITIES,
	MAX_ACTIVITY_LENGTH
} from '../../../../shared/tools/traffic-light.ts';
import type { ServerTool } from '../types.ts';

export const activitySchema = z.object({
	text: z.string().trim().min(1).max(MAX_ACTIVITY_LENGTH),
	level: z.union([z.literal(3), z.literal(2), z.literal(1)])
});

const PDF_COLOURS = { red: '#c62828', yellow: '#f2b600', green: '#2e7d32' } as const;

export const trafficLight: ServerTool = {
	id: 'traffic-light',
	kinds: {
		[ACTIVITY_KIND]: { schema: activitySchema, max: MAX_ACTIVITIES }
	},
	options: {
		intro: {
			type: 'string',
			title: 'Einleitung',
			description: 'Ersetzt den Text unter „Wobei hilft Ihnen die Übung?“. Leer lassen für den Standardtext.',
			maxLength: 1500,
			format: 'textarea',
			default: ''
		}
	},
	exportPdf(pdf, { entries, i18n }) {
		const texts = i18n.m.trafficLight;
		const activities = entries.filter((e) => e.kind === ACTIVITY_KIND).map((e) => e.data as Activity);
		if (activities.length === 0) {
			pdf.paragraph(texts.empty, { muted: true });
			return;
		}
		for (const level of LEVEL_VALUES) {
			const colour = LEVEL_COLOURS[level];
			const { colourName, danger } = texts.levels[colour];
			const items = activities.filter((activity) => activity.level === level);
			const heading = i18n.t(texts.pdfLevelHeading, { colour: colourName, danger, count: items.length });
			pdf.drawing(20, (doc, { x, y }) => {
				doc.circle(x + 7, y + 8, 7).fill(PDF_COLOURS[colour]);
				doc
					.font('bold')
					.fontSize(11)
					.fillColor('#1a1c1e')
					.text(heading, x + 22, y + 2);
			});
			if (items.length === 0) {
				pdf.paragraph(texts.noActivities, { muted: true });
			}
			for (const item of items) {
				pdf.item(item.text);
			}
			pdf.spacer(6);
		}
	},
	exportDocumentation(writer, { entries, i18n }) {
		const texts = i18n.m.trafficLight;
		const activities = entries.filter((e) => e.kind === ACTIVITY_KIND).map((e) => e.data as Activity);
		if (activities.length === 0) {
			writer.paragraph(texts.empty, { muted: true });
			return;
		}
		const columns = LEVEL_VALUES.map((level) => activities.filter((activity) => activity.level === level));
		const rows = Math.max(...columns.map((items) => items.length));
		writer.table(
			LEVEL_VALUES.map((level, index) => {
				const { colourName, danger } = texts.levels[LEVEL_COLOURS[level]];
				const count = columns[index]?.length ?? 0;
				return { label: i18n.t(texts.pdfLevelHeading, { colour: colourName, danger, count }), width: 1 };
			}),
			Array.from({ length: rows }, (_, row) => columns.map((items) => items[row]?.text ?? ''))
		);
	},
	demo: ({ m }) =>
		LEVEL_VALUES.map((level) => ({
			kind: ACTIVITY_KIND,
			data: { text: m.trafficLight.demo[LEVEL_COLOURS[level]], level }
		}))
};
