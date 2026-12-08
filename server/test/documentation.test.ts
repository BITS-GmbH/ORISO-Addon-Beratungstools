import { describe, expect, it } from 'vitest';
import type { Entry, ToolOptions } from '../../shared/api.ts';
import { i18n } from '../../shared/i18n/index.ts';
import { createHtmlWriter } from '../src/core/html.ts';
import { active } from '../src/tools/active/index.ts';
import { balance } from '../src/tools/balance/index.ts';
import { consumptionDiary } from '../src/tools/consumption-diary/index.ts';
import { goals } from '../src/tools/goals/index.ts';
import { positivePerception } from '../src/tools/positive-perception/index.ts';
import { riskSituations } from '../src/tools/risk-situations/index.ts';
import { trafficLight } from '../src/tools/traffic-light/index.ts';
import { TOOLS } from '../src/tools/index.ts';
import type { ServerTool } from '../src/tools/types.ts';

const ALLOWED = new Set([
	'p',
	'br',
	'strong',
	'em',
	'h4',
	'ul',
	'li',
	'table',
	'thead',
	'tbody',
	'tr',
	'th',
	'td'
]);

const entry = (kind: string, data: unknown, day: string | null = null, key: string | null = null): Entry => ({
	id: `${kind}-${Math.random().toString(36).slice(2)}`,
	kind,
	key,
	day,
	data,
	createdAt: '2026-11-20T09:00:00.000Z',
	updatedAt: '2026-11-20T09:00:00.000Z'
});

const documentation = (tool: ServerTool, entries: Entry[], options: ToolOptions = {}) => {
	const { writer, html } = createHtmlWriter();
	const write = tool.exportDocumentation ?? tool.exportPdf;
	write.call(tool, writer, { entries, options, linked: {}, counsellors: [], i18n: i18n('de') });
	const out = html();
	const tags = [...out.matchAll(/<\/?([a-z0-9]+)[^>]*>/g)].map((match) => match[1]);
	expect(tags.filter((tag) => !ALLOWED.has(tag ?? ''))).toEqual([]);
	expect(out).not.toMatch(/<[a-z0-9]+ [^>]*>/);
	return out;
};

const rows = (html: string) =>
	[...html.matchAll(/<tr>(.*?)<\/tr>/g)].map((row) =>
		[...(row[1] ?? '').matchAll(/<t[hd]>(.*?)<\/t[hd]>/g)].map((cell) => cell[1])
	);

describe('HTML for the documentation of other add-ons', () => {
	it('escapes every text and keeps line breaks', () => {
		const { writer, html } = createHtmlWriter();
		writer.heading('<script>alert(1)</script>');
		writer.subheading('Teil & "Zitat"');
		writer.paragraph('eins\nzwei', { muted: true });
		writer.field('Frage', '<img src=x onerror=alert(1)>');
		writer.item('a');
		writer.item('b', 'wichtig');
		writer.drawing(10, () => undefined);
		writer.table([{ label: 'A', width: 1 }], [['<b>x</b>\ny']]);
		expect(html()).toBe(
			'<h4>&lt;script&gt;alert(1)&lt;/script&gt;</h4><p><strong>Teil &amp; &quot;Zitat&quot;</strong></p>' +
				'<p><em>eins<br>zwei</em></p><p><strong>Frage</strong><br>&lt;img src=x onerror=alert(1)&gt;</p>' +
				'<ul><li>a</li><li>b (wichtig)</li></ul>' +
				'<table><thead><tr><th>A</th></tr></thead><tbody><tr><td>&lt;b&gt;x&lt;/b&gt;<br>y</td></tr></tbody></table>'
		);
	});

	it('puts the goals into a table of questions and answers', () => {
		const out = documentation(goals, [
			entry('answer', { text: 'Viel <Stress>' }, null, 'situation'),
			entry('answer', { text: 'Weniger trinken' }, null, 'goal')
		]);
		const table = rows(out);
		expect(table[0]).toEqual(['Frage', 'Antwort']);
		expect(table).toHaveLength(6);
		expect(table.flat()).toContain('Viel &lt;Stress&gt;');
		expect(table.flat()).toContain('Weniger trinken');
	});

	it('sets CONTRA against PRO with the relevance of every argument', () => {
		const out = documentation(
			balance,
			[
				entry('argument', { category: 'A', text: 'Mehr Geld', rating: 3 }),
				entry('argument', { category: 'D', text: 'Ärger zu Hause', rating: 2 }),
				entry('argument', { category: 'C', text: 'Entspannung', rating: 1 }),
				entry('conclusion', { text: 'Ich will es versuchen.' }, null, 'main')
			],
			{ poles: 'CONTRA Veränderung / PRO Veränderung' }
		);
		expect(out).toContain('<h4>Ergebnis</h4>');
		expect(out).toContain('<p>Ich will es versuchen.</p>');
		expect(rows(out)).toEqual([
			['CONTRA Veränderung', 'Relevanz', 'PRO Veränderung', 'Relevanz'],
			['Entspannung', 'etwas wichtig (1 Punkt)', 'Mehr Geld', 'sehr wichtig (3 Punkte)'],
			['', '', 'Ärger zu Hause', 'ziemlich wichtig (2 Punkte)'],
			['Summe', 'CONTRA 1 Punkt', 'Summe', 'PRO 5 Punkte']
		]);
	});

	it('shows the three colours of the Ampelmodell as columns', () => {
		const out = documentation(trafficLight, [
			entry('activity', { text: 'Kneipe', level: 3 }),
			entry('activity', { text: 'Feier', level: 3 }),
			entry('activity', { text: 'Sport', level: 1 })
		]);
		const table = rows(out);
		expect(table[0]?.map((label) => label?.split(':')[0])).toEqual(['Rot', 'Gelb', 'Grün']);
		expect(table.slice(1)).toEqual([
			['Kneipe', '', 'Sport'],
			['Feier', '', '']
		]);
	});

	it('lists the consumption per day and area with the days without use, then the details', () => {
		const out = documentation(consumptionDiary, [
			entry('topics', { topics: ['alcohol'] }, null, 'main'),
			entry('day-summary', { topic: 'alcohol', consumed: true }, '2026-11-18', '2026-11-18_alcohol'),
			entry(
				'phase',
				{ topic: 'alcohol', items: [{ drink: 'beer', size: '0,5 l', count: 2 }], context: 'mit Freunden' },
				'2026-11-18'
			),
			entry('day-summary', { topic: 'alcohol', consumed: false }, '2026-11-19', '2026-11-19_alcohol'),
			entry('day-note', { rating: 'Guter Tag', plan: '' }, '2026-11-19', '2026-11-19')
		]);
		const table = rows(out);
		expect(out).toContain('<h4>Konsum je Tag</h4>');
		expect(table[0]).toEqual(['Tag', 'Alkohol']);
		expect(table[1]?.[0]).toBe('18.11.2026');
		expect(table[1]?.[1]).toMatch(/^2 /);
		expect(table[2]).toEqual(['19.11.2026', 'kein Konsum']);
		expect(table[3]).toEqual(['Konsumfreie Tage', '1 von 2']);
		expect(out).toContain('<h4>Einzelheiten je Tag</h4>');
		expect(out).toContain('Wo und mit wem: mit Freunden');
		expect(out).toContain('<li>Resümee des Tages: Guter Tag</li>');
	});

	it('puts activities with date, level and status into one table', () => {
		const out = documentation(active, [
			entry('activity', {
				title: 'Laufen',
				date: '2026-11-02',
				repeat: 'none',
				level: 2,
				reviews: [{ day: '2026-11-02', outcome: 'done', note: 'Tat gut' }]
			}),
			entry('activity', { title: 'Buch lesen', repeat: 'none' })
		]);
		expect(rows(out)).toEqual([
			['Aktivität', 'Termin', 'Herausforderungslevel', 'Status'],
			['Laufen', expect.stringContaining('02.11.'), '2 von 5', 'durchgeführt<br>Reflexion: Tat gut'],
			['Buch lesen', 'kein Termin', 'keine Angabe', '']
		]);
	});

	it('shows the risk situations and every relapse analysis as tables', () => {
		const situation = {
			...entry('situation', { situation: 'Party', difficulty: 'very-hard', strategy: 'Früh gehen' }),
			id: 's1'
		};
		const out = documentation(riskSituations, [
			situation,
			entry('relapse', {
				situationId: 's1',
				circumstances: 'Geburtstag',
				feelings: '',
				mainReason: 'Druck',
				alternatives: '',
				previousStrategy: 'Früh gehen',
				newStrategy: 'Zu Hause bleiben'
			})
		]);
		const table = rows(out);
		expect(table[0]).toEqual(['Risikosituation', 'Bewertung', 'Kontrollstrategie', 'Rückfall']);
		expect(table[1]?.slice(0, 3)).toEqual(['Party', 'sehr schwer', 'Früh gehen']);
		expect(out).toContain('<h4>Rückfälle: Party</h4>');
		expect(table[2]).toEqual(['Frage', 'Antwort']);
		expect(table).toContainEqual(['Neue Kontrollstrategie', 'Zu Hause bleiben']);
		expect(table).toContainEqual(['Zuvor eingetragene Kontrollstrategie', 'Früh gehen']);
	});

	it('falls back to the PDF content as headings and lists', () => {
		const out = documentation(positivePerception, [entry('behaviour', { text: 'Hat abgeräumt' })]);
		expect(out).toContain('<li>Hat abgeräumt</li>');
		expect(out).toMatch(/^<h4>/);
	});

	it('writes only the allowlist for every tool, with its demo entries and without entries', () => {
		for (const tool of TOOLS) {
			const demo = (tool.demo?.(i18n('de')) ?? []).map((seed) =>
				entry(seed.kind, seed.data, seed.day ?? null, seed.key ?? null)
			);
			expect(documentation(tool, demo).length).toBeGreaterThan(0);
			documentation(tool, []);
		}
	});
});
