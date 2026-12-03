import { z } from 'zod';
import type { Behaviour, PraisePlan } from '../../../../shared/tools/positive-perception.ts';
import {
	BEHAVIOUR_KIND,
	MAX_BEHAVIOUR_LENGTH,
	MAX_BEHAVIOURS,
	MAX_PRAISE_LENGTH,
	PLAN_KEY,
	PLAN_KIND
} from '../../../../shared/tools/positive-perception.ts';
import type { ServerTool } from '../types.ts';

export const behaviourSchema = z.object({ text: z.string().trim().min(1).max(MAX_BEHAVIOUR_LENGTH) });

const optionalText = (max: number) =>
	z
		.string()
		.trim()
		.max(max)
		.optional()
		.transform((value) => value || undefined);

export const planSchema = z
	.object({ behaviour: optionalText(MAX_BEHAVIOUR_LENGTH), praise: optionalText(MAX_PRAISE_LENGTH) })
	.refine((plan) => plan.behaviour || plan.praise, { message: 'a plan needs a behaviour or a praise' });

export const positivePerception: ServerTool = {
	id: 'positive-perception',
	kinds: {
		[BEHAVIOUR_KIND]: { schema: behaviourSchema, max: MAX_BEHAVIOURS },
		[PLAN_KIND]: { schema: planSchema, keys: (key) => key === PLAN_KEY }
	},
	options: {
		intro: {
			type: 'string',
			title: 'Einführung',
			description: 'Ersetzt den Text unter „Wobei hilft Ihnen die Übung?“. Leer lassen für den Standardtext.',
			maxLength: 2000,
			format: 'textarea',
			default: ''
		}
	},
	exportPdf(pdf, { entries, i18n }) {
		const texts = i18n.m.positivePerception;
		const behaviours = entries.filter((e) => e.kind === BEHAVIOUR_KIND).map((e) => e.data as Behaviour);
		pdf.heading(texts.counsellorTitle);
		if (behaviours.length === 0) {
			pdf.paragraph(texts.noEntries, { muted: true });
		}
		for (const behaviour of behaviours) {
			pdf.item(behaviour.text);
		}
		const plan = entries.find((e) => e.kind === PLAN_KIND)?.data as PraisePlan | undefined;
		if (plan) {
			pdf.heading(texts.planTitle);
			pdf.field(texts.planBehaviour, plan.behaviour ?? texts.notGiven);
			pdf.field(texts.planPraise, plan.praise ?? texts.notGiven);
		}
	},
	demo: ({ m }) =>
		m.positivePerception.demoBehaviours.map((text) => ({ kind: BEHAVIOUR_KIND, data: { text } }))
};
