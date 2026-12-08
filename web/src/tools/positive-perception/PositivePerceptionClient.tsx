import { Button, Card, Headline, Select, Textarea } from '@oriso/web-kit';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
	BEHAVIOUR_KIND,
	MAX_BEHAVIOUR_LENGTH,
	MAX_PRAISE_LENGTH,
	PLAN_KEY,
	PLAN_KIND,
	type PraisePlan,
	REMARKS,
	type Remark,
	type RemarkId
} from '../../../../shared/tools/positive-perception.ts';
import { assetUrl } from '../../assets.ts';
import { ToolIntro } from '../../core/ToolIntro.tsx';
import { useI18n } from '../../host.ts';
import { Icon, IconButton } from '../../ui.tsx';
import type { ClientViewProps } from '../types.ts';
import { behavioursOf, planOf, type Item } from './parts.tsx';

const PAGE_COUNT = 6;
const LAST = PAGE_COUNT - 1;
const ASPECTS_PAGE = 3;
const PLAN_PAGE = 4;

/**
 * Positives Wahrnehmen (section 2.9): introduction, the interactive scheme, explanation, the list
 * of praiseworthy behaviours, a plan for one praise and a summary.
 */
export function PositivePerceptionClient({ entries, store, onDone }: ClientViewProps) {
	const { m, t } = useI18n();
	const texts = m.positivePerception;
	const items = behavioursOf(entries);
	const plan = planOf(entries)?.data;
	const [page, setPage] = useState(() => (plan || items.length > 0 ? LAST : 0));
	const [fromSummary, setFromSummary] = useState(false);
	const headingRef = useRef<HTMLDivElement>(null);
	const firstRender = useRef(true);

	useEffect(() => {
		if (firstRender.current) {
			firstRender.current = false;
			return;
		}
		headingRef.current?.focus();
	}, [page]);

	const show = (next: number, editing = false) => {
		setPage(next);
		setFromSummary(editing);
	};
	const back = () => (fromSummary ? show(LAST) : show(page - 1));
	const next = () => (fromSummary || page === LAST - 1 ? show(LAST) : show(page + 1));

	return (
		<Card>
			<div className="bt-stack">
				<div className="bt-steps" aria-hidden>
					{texts.pages.map((_, index) => (
						<span key={index} className={index <= page ? 'is-done' : undefined} />
					))}
				</div>
				<div ref={headingRef} tabIndex={-1} className="bt-focus-target">
					<p className="bt-overline">{t(texts.pageOf, { page: page + 1, count: PAGE_COUNT })}</p>
					<Headline level={3}>{texts.pages[page] as string}</Headline>
				</div>
				{page === 0 && <ToolIntro />}
				{page === 1 && <Scheme />}
				{page === 2 && <Explanation />}
				{page === ASPECTS_PAGE && <Aspects items={items} store={store} />}
				{page === PLAN_PAGE && (
					<Plan
						items={items}
						entries={entries}
						store={store}
						onSaved={fromSummary ? () => show(LAST) : undefined}
					/>
				)}
				{page === LAST && <Summary items={items} plan={plan} onEdit={(target) => show(target, true)} />}
				<div className="bt-row bt-row--between">
					{page > 0 ? (
						<Button variant="secondary" onClick={back}>
							{texts.back}
						</Button>
					) : (
						<span />
					)}
					{page === LAST ? (
						<div className="bt-row">
							<Button variant="secondary" onClick={() => show(0)}>
								{texts.restart}
							</Button>
							<Button onClick={onDone}>{texts.done}</Button>
						</div>
					) : (
						<Button onClick={next}>{texts.next}</Button>
					)}
				</div>
			</div>
		</Card>
	);
}

function Scheme() {
	const { m, t } = useI18n();
	const texts = m.positivePerception;
	const [active, setActive] = useState<number | null>(null);
	const chosen = active === null ? null : texts.remarks[(REMARKS[active] as Remark).id];
	return (
		<div className="bt-stack">
			{texts.schemeIntro.map((paragraph) => (
				<p key={paragraph}>{paragraph}</p>
			))}
			<div className="bt-scheme">
				<div className="bt-stack bt-stack--tight">
					<p className="bt-title" id="bt-remarks-label">
						{texts.remarksLabel}
					</p>
					<ul className="bt-list" aria-labelledby="bt-remarks-label">
						{REMARKS.map((remark, index) => (
							<li key={remark.id}>
								<button
									type="button"
									className={`bt-remark bt-remark--${remark.tone}`}
									aria-pressed={active === index}
									aria-controls="bt-reaction"
									onClick={() => setActive(index)}
								>
									<span className="bt-item__text">
										{t(texts.quotedRemark, { remark: texts.remarks[remark.id].remark })}
									</span>
									<span className="bt-remark__tone">{texts.tones[remark.tone]}</span>
								</button>
							</li>
						))}
					</ul>
				</div>
				<div id="bt-reaction" className="bt-reaction" aria-live="polite">
					{chosen ? (
						<dl className="bt-reaction__list">
							<dt>{texts.selfImageLabel}</dt>
							<dd>{chosen.selfImage}</dd>
							<dt>{texts.feelingLabel}</dt>
							<dd>{chosen.feeling}</dd>
							<dt>{texts.behaviourLabel}</dt>
							<dd>{chosen.behaviour}</dd>
						</dl>
					) : (
						<p className="bt-muted">{texts.chooseRemark}</p>
					)}
				</div>
			</div>
		</div>
	);
}

const ILLUSTRATED: Array<{ tone: Remark['tone']; image: string; remark: RemarkId; point: number }> = [
	{ tone: 'negative', image: 'illustrations/elternteil-schimpft.png', remark: 'clumsy', point: 1 },
	{ tone: 'positive', image: 'illustrations/elternteil-lobt.png', remark: 'skilful', point: 2 }
];

/** Each kind of comment beside its illustration, with the child's reaction and what follows from it. */
function Explanation() {
	const { m, t } = useI18n();
	const texts = m.positivePerception;
	return (
		<div className="bt-stack">
			<p>{texts.explanationPoints[0]}</p>
			<div className="bt-figures">
				{ILLUSTRATED.map(({ tone, image, remark, point }) => {
					const example = texts.remarks[remark];
					return (
						<figure key={tone} className={`bt-figure bt-figure--${tone}`}>
							<img
								className="bt-illustration"
								src={assetUrl(image)}
								alt={texts.illustrations[tone].alt}
								width={160}
								height={160}
							/>
							<figcaption className="bt-stack bt-stack--tight">
								<span className={`bt-remark--${tone}`}>
									<span className="bt-remark__tone">{texts.illustrations[tone].title}</span>
								</span>
								<strong>{t(texts.quotedRemark, { remark: example.remark })}</strong>
								<span className="bt-small">
									{texts.reactionLabel}: {example.selfImage}, {example.feeling}, {example.behaviour}
								</span>
								<span>{texts.explanationPoints[point]}</span>
							</figcaption>
						</figure>
					);
				})}
			</div>
			<p>{texts.explanationClosing}</p>
		</div>
	);
}

/** Page 5: pick one saved behaviour and word the praise; saved as the client's one plan. */
function Plan({
	items,
	entries,
	store,
	onSaved
}: {
	items: Item[];
	entries: ClientViewProps['entries'];
	store: ClientViewProps['store'];
	onSaved?: () => void;
}) {
	const texts = useI18n().m.positivePerception;
	const saved = planOf(entries)?.data;
	const [behaviour, setBehaviour] = useState(saved?.behaviour ?? '');
	const [praise, setPraise] = useState(saved?.praise ?? '');
	const [state, setState] = useState<'idle' | 'saved' | 'empty'>('idle');
	const options = [
		...new Set([...items.map((item) => item.text), ...(saved?.behaviour ? [saved.behaviour] : [])])
	];

	const save = async () => {
		if (!behaviour && !praise.trim()) {
			setState('empty');
			return;
		}
		setState('saved');
		const saved = await store.putKeyed(PLAN_KIND, PLAN_KEY, {
			...(behaviour ? { behaviour } : {}),
			...(praise.trim() ? { praise: praise.trim() } : {})
		});
		if (saved && onSaved) {
			onSaved();
		}
	};

	return (
		<div className="bt-stack">
			<div className="bt-withfigure">
				<div className="bt-stack bt-stack--tight">
					{texts.planIntro.map((paragraph) => (
						<p key={paragraph}>{paragraph}</p>
					))}
				</div>
				<img
					className="bt-illustration"
					src={assetUrl('illustrations/elternteil-macht-sich-gedanken.png')}
					alt={texts.planIllustrationAlt}
					width={120}
					height={177}
				/>
			</div>
			{options.length === 0 ? (
				<p className="bt-muted">{texts.planNoBehaviours}</p>
			) : (
				<Select
					label={texts.planBehaviourLabel}
					value={behaviour}
					options={[
						{ value: '', label: texts.planBehaviourPlaceholder },
						...options.map((text) => ({ value: text, label: text }))
					]}
					onChange={(value) => {
						setBehaviour(value);
						setState('idle');
					}}
				/>
			)}
			<Textarea
				id="positive-perception-praise"
				label={texts.planPraiseLabel}
				value={praise}
				maxLength={MAX_PRAISE_LENGTH}
				minRows={3}
				error={state === 'empty'}
				helperText={state === 'empty' ? texts.planEmpty : undefined}
				onChange={(value) => {
					setPraise(value);
					setState('idle');
				}}
			/>
			<div className="bt-row">
				<Button onClick={() => void save()}>{texts.planSave}</Button>
				{state === 'saved' && (
					<span className="bt-saving" role="status">
						<Icon name="check" />
						{texts.planSaved}
					</span>
				)}
			</div>
			<p>{texts.planClosing}</p>
		</div>
	);
}

/** delphi's summary text, then what the client entered, each part with a way back to its page. */
function Summary({
	items,
	plan,
	onEdit
}: {
	items: Item[];
	plan: PraisePlan | undefined;
	onEdit: (page: number) => void;
}) {
	const texts = useI18n().m.positivePerception;
	return (
		<div className="bt-stack">
			<p>{texts.summaryIntro}</p>
			<ul className="bt-points">
				{texts.summaryPoints.map((point) => (
					<li key={point}>{point}</li>
				))}
			</ul>
			<Headline level={4}>{texts.summaryEntriesTitle}</Headline>
			<SummarySection
				title={texts.savedTitle}
				editLabel={texts.summaryEditBehaviours}
				filled={items.length > 0}
				emptyText={texts.summaryNoBehaviours}
				fillLabel={texts.summaryAddBehaviours}
				onEdit={() => onEdit(ASPECTS_PAGE)}
			>
				<ul className="bt-list">
					{items.map((item) => (
						<li key={item.id} className="bt-item">
							<span className="bt-item__text">{item.text}</span>
						</li>
					))}
				</ul>
			</SummarySection>
			<SummarySection
				title={texts.planTitle}
				editLabel={texts.summaryEditPlan}
				filled={plan !== undefined}
				emptyText={texts.summaryNoPlan}
				fillLabel={texts.summaryAddPlan}
				onEdit={() => onEdit(PLAN_PAGE)}
			>
				<dl className="bt-details bt-details--stacked">
					<dt>{texts.planBehaviourLabel}</dt>
					<dd className="bt-pre">{plan?.behaviour ?? texts.notGiven}</dd>
					<dt>{texts.planPraiseLabel}</dt>
					<dd className="bt-pre">{plan?.praise ?? texts.notGiven}</dd>
				</dl>
			</SummarySection>
		</div>
	);
}

function SummarySection({
	title,
	editLabel,
	filled,
	emptyText,
	fillLabel,
	onEdit,
	children
}: {
	title: string;
	editLabel: string;
	filled: boolean;
	emptyText: string;
	fillLabel: string;
	onEdit: () => void;
	children: ReactNode;
}) {
	const texts = useI18n().m.positivePerception;
	return (
		<section className="bt-panel bt-stack bt-stack--tight" aria-label={title}>
			<div className="bt-headrow">
				<p className="bt-title">{title}</p>
				{filled && <IconButton icon="edit" tooltip={texts.edit} label={editLabel} onClick={onEdit} />}
			</div>
			{filled ? (
				children
			) : (
				<>
					<p className="bt-muted bt-small">{emptyText}</p>
					<div>
						<Button variant="secondary" onClick={onEdit}>
							{fillLabel}
						</Button>
					</div>
				</>
			)}
		</section>
	);
}

function Aspects({ items, store }: { items: Item[]; store: ClientViewProps['store'] }) {
	const { m, t } = useI18n();
	const texts = m.positivePerception;
	const [hintOpen, setHintOpen] = useState(true);
	const [text, setText] = useState('');
	const [editingId, setEditingId] = useState<string | null>(null);
	const [confirming, setConfirming] = useState<string | null>(null);
	const [problem, setProblem] = useState(false);

	const reset = () => {
		setText('');
		setEditingId(null);
		setProblem(false);
	};

	const save = () => {
		const value = text.trim();
		if (!value) {
			setProblem(true);
			return;
		}
		void (editingId
			? store.update(editingId, { text: value })
			: store.create(BEHAVIOUR_KIND, { text: value }));
		reset();
	};

	return (
		<div className="bt-stack">
			<p>{texts.aspectsIntro}</p>
			<div className="bt-hint">
				<button
					type="button"
					className="bt-linkbtn"
					aria-expanded={hintOpen}
					aria-controls="bt-praise-hint"
					onClick={() => setHintOpen(!hintOpen)}
				>
					{hintOpen ? texts.hideHint : texts.showHint}
				</button>
				{hintOpen && (
					<p id="bt-praise-hint" className="bt-small">
						{texts.aspectsHint}
					</p>
				)}
			</div>
			<div className="bt-columns">
				<div className="bt-column">
					<strong>{texts.examplesTitle}</strong>
					<ul className="bt-points bt-small">
						{texts.examples.map((example) => (
							<li key={example}>{example}</li>
						))}
					</ul>
				</div>
				<form
					className="bt-stack bt-stack--tight"
					onSubmit={(event) => {
						event.preventDefault();
						save();
					}}
				>
					<Textarea
						id="positive-perception-behaviour"
						label={texts.inputLabel}
						value={text}
						maxLength={MAX_BEHAVIOUR_LENGTH}
						minRows={3}
						error={problem && !text.trim()}
						helperText={
							problem && !text.trim() ? (
								texts.emptyInput
							) : (
								<>
									{texts.inputHint}
									<br />
									{t(texts.characterCount, { length: text.length, max: MAX_BEHAVIOUR_LENGTH })}
								</>
							)
						}
						onChange={setText}
					/>
					<div className="bt-row">
						<Button type="submit">{editingId ? texts.saveChange : texts.save}</Button>
						{editingId && (
							<Button variant="secondary" onClick={reset}>
								{texts.cancel}
							</Button>
						)}
					</div>
				</form>
			</div>
			<div className="bt-stack bt-stack--tight">
				<p className="bt-title">{texts.savedTitle}</p>
				{items.length === 0 ? (
					<p className="bt-muted bt-small">{texts.noEntries}</p>
				) : (
					<ul className="bt-list">
						{items.map((item) => (
							<li
								key={item.id}
								className="bt-item"
								style={editingId === item.id ? { borderColor: 'var(--bt-primary)' } : undefined}
							>
								{confirming === item.id ? (
									<div className="bt-row" style={{ flex: 1 }}>
										<span style={{ flex: 1 }}>{texts.confirmDelete}</span>
										<Button
											onClick={() => {
												setConfirming(null);
												if (editingId === item.id) {
													reset();
												}
												void store.remove(item.id);
											}}
										>
											{texts.delete}
										</Button>
										<Button variant="secondary" onClick={() => setConfirming(null)}>
											{texts.cancel}
										</Button>
									</div>
								) : (
									<>
										<span className="bt-item__text">{item.text}</span>
										<IconButton
											icon="edit"
											tooltip={texts.edit}
											label={t(texts.editLabel, { text: item.text })}
											onClick={() => {
												setText(item.text);
												setEditingId(item.id);
												setProblem(false);
												document.getElementById('positive-perception-behaviour')?.focus();
											}}
										/>
										<IconButton
											icon="delete"
											tooltip={texts.delete}
											label={t(texts.deleteLabel, { text: item.text })}
											onClick={() => setConfirming(item.id)}
										/>
									</>
								)}
							</li>
						))}
					</ul>
				)}
			</div>
		</div>
	);
}
