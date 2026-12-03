import { createContext, useContext, useState, type ReactNode } from 'react';
import type { ToolId } from '../../../shared/catalog.ts';
import { useI18n } from '../host.ts';
import { Disclosure } from '../ui.tsx';

type Part = 'help' | 'howTo';

interface IntroState {
	toolId: ToolId;
	custom: string;
	open: Record<Part, boolean>;
	toggle: (part: Part) => void;
}

const IntroContext = createContext<IntroState | null>(null);

const DIARIES: ReadonlySet<ToolId> = new Set(['consumption-diary', 'relatives-diary']);

/**
 * Keeps which parts of the introduction are open while the tool is shown, also across its sub-views:
 * both on the first visit, none later.
 */
export function IntroProvider({
	toolId,
	custom,
	firstVisit,
	children
}: {
	toolId: ToolId;
	custom: string;
	firstVisit: boolean;
	children: ReactNode;
}) {
	const [open, setOpen] = useState({ help: firstVisit, howTo: firstVisit });
	const toggle = (part: Part) => setOpen((previous) => ({ ...previous, [part]: !previous[part] }));
	return <IntroContext.Provider value={{ toolId, custom, open, toggle }}>{children}</IntroContext.Provider>;
}

/**
 * The introduction of every tool: "Wobei hilft Ihnen die Übung?" and "So nutzen Sie die Übung", each
 * opened on its own. An introduction from the settings replaces the first part.
 */
export function ToolIntro() {
	const state = useContext(IntroContext);
	const { m } = useI18n();
	if (!state) {
		return null;
	}
	const texts = m.intros[state.toolId];
	const headings = DIARIES.has(state.toolId) ? m.intros.diary : m.intros.exercise;
	return (
		<div className="bt-stack bt-stack--tight bt-intro">
			{(['help', 'howTo'] as const).map((part) => (
				<Disclosure
					key={part}
					open={state.open[part]}
					onToggle={() => state.toggle(part)}
					summary={<span className="bt-title">{headings[part]}</span>}
				>
					{part === 'help' && state.custom ? (
						<p className="bt-pre">{state.custom}</p>
					) : (
						<IntroText lines={texts[part]} />
					)}
				</Disclosure>
			))}
		</div>
	);
}

const NUMBERED = /^\d+\.\s+/;

/** Paragraphs; lines starting with "1. " form a numbered list, `**text**` is bold. */
function IntroText({ lines }: { lines: string[] }) {
	const blocks: Array<{ kind: 'p'; text: string } | { kind: 'ol'; items: string[] }> = [];
	for (const line of lines) {
		const last = blocks.at(-1);
		if (!NUMBERED.test(line)) {
			blocks.push({ kind: 'p', text: line });
		} else if (last?.kind === 'ol') {
			last.items.push(line.replace(NUMBERED, ''));
		} else {
			blocks.push({ kind: 'ol', items: [line.replace(NUMBERED, '')] });
		}
	}
	return (
		<div className="bt-stack bt-stack--tight">
			{blocks.map((block, index) =>
				block.kind === 'p' ? (
					<p key={index}>{withBold(block.text)}</p>
				) : (
					<ol key={index} className="bt-ol">
						{block.items.map((item) => (
							<li key={item}>{withBold(item)}</li>
						))}
					</ol>
				)
			)}
		</div>
	);
}

const withBold = (text: string) =>
	text.split(/\*\*(.+?)\*\*/).map((part, index) => (index % 2 ? <strong key={index}>{part}</strong> : part));
