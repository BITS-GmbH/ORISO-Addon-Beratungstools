import { describe, expect, it } from 'vitest';
import type { Entry } from '../../shared/api.ts';
import { i18n } from '../../shared/i18n/index.ts';
import { riskSituations } from '../src/tools/risk-situations/index.ts';
import { createWriter } from './pdfWriter.ts';

const entry = (id: string, kind: string, data: unknown, createdAt = '2026-11-20T09:00:00.000Z'): Entry => ({
	id,
	kind,
	key: null,
	day: null,
	data,
	createdAt,
	updatedAt: createdAt
});

const situation = entry('s1', 'situation', {
	situation: 'Party',
	difficulty: 'very-hard',
	strategy: 'Leave early'
});
const relapse = entry('r1', 'relapse', {
	situationId: 's1',
	circumstances: 'Birthday',
	feelings: '',
	mainReason: 'Pressure',
	alternatives: '',
	previousStrategy: 'Leave early',
	newStrategy: 'Stay at home'
});

const input = (lang: 'de' | 'en', params: Record<string, string> = {}) => ({
	entries: [situation, relapse],
	options: {},
	linked: {},
	counsellors: [],
	i18n: i18n(lang),
	params
});

describe('Risikosituationen und Kontrollstrategien in other languages', () => {
	it('exports all situations with every relapse analysis for the client, as for counsellors', () => {
		const client = createWriter();
		riskSituations.clientExports?.table?.write(client.writer, input('en'));
		expect(client.text()).toBe(
			[
				'# Risk situations and control strategies',
				'Risk situation | Rating | Control strategy | Relapse',
				'Party | very hard | Leave early | As of 20/11/2026',
				'',
				'# Relapses: Party',
				'## Analysis from 20/11/2026',
				'Circumstances and surroundings: Birthday',
				'Feelings and thoughts: No answer',
				'Main reason: Pressure',
				'Alternatives: No answer',
				'Previous control strategy: Leave early',
				'New control strategy: Stay at home'
			].join('\n')
		);
		expect(riskSituations.clientExports?.table?.title(i18n('en'))).toBe(
			'My risk situations and control strategies'
		);
		const counsellor = createWriter();
		riskSituations.exportPdf(counsellor.writer, input('en'));
		expect(counsellor.text()).toBe(client.text());
	});

	it('offers no PDF of a single relapse analysis', () => {
		expect(Object.keys(riskSituations.clientExports ?? {})).toEqual(['table']);
	});

	it('keeps the German table', () => {
		const table = createWriter();
		riskSituations.clientExports?.table?.write(table.writer, input('de'));
		expect(table.text()).toContain(
			'Risikosituation | Bewertung | Kontrollstrategie | Rückfall\nParty | sehr schwer | Leave early | Stand 20.11.2026'
		);
		expect(table.text()).toContain('## Analyse vom 20.11.2026\nUmstände und Begleiterscheinungen: Birthday');
	});

	it('seeds the demo in the counsellor’s language', () => {
		const [first] = riskSituations.demo?.(i18n('en')) ?? [];
		expect(first).toEqual({
			kind: 'situation',
			data: {
				situation: 'Friday evening after work, when my colleagues go out for a drink.',
				strategy: 'I arrange to do sport beforehand and go straight home.',
				difficulty: 'hard'
			}
		});
		expect(riskSituations.demo?.(i18n('de'))[1]?.data).toMatchObject({ difficulty: 'medium' });
	});
});
