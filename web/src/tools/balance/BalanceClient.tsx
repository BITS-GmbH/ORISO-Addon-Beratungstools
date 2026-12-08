import { Button, Card, Headline, RadioGroup, Select } from '@oriso/web-kit';
import { useEffect, useRef, useState } from 'react';
import {
	ARGUMENT_KIND,
	CATEGORIES,
	CONCLUSION_KEY,
	CONCLUSION_KIND,
	MAX_CONCLUSION_LENGTH,
	MAX_TEXT_LENGTH,
	RATINGS,
	HALVES,
	type CategoryId,
	type Half
} from '../../../../shared/tools/balance.ts';
import { ToolIntro } from '../../core/ToolIntro.tsx';
import { useI18n } from '../../host.ts';
import { BackButton, IconButton, LabelledTextarea, SaveStatus, type SaveState } from '../../ui.tsx';
import type { ClientViewProps } from '../types.ts';
import {
	AreaCaption,
	argumentsOf,
	conclusionOf,
	MiniResult,
	ResultCard,
	SideBadge,
	Stars,
	type Item
} from './parts.tsx';

/** The Motivationswaage as the client uses it (section 2.4): overview with scale, conclusion and lists, and the editor. */
export function BalanceClient({ tool, entries, store }: ClientViewProps) {
	const { m } = useI18n();
	const texts = m.balance;
	const [editing, setEditing] = useState<{ half: Half; category: CategoryId } | null>(null);
	const items = argumentsOf(entries);
	const conclusion = conclusionOf(entries);

	if (editing) {
		return (
			<Editor
				key={editing.half}
				half={editing.half}
				initialCategory={editing.category}
				items={items}
				store={store}
				onClose={() => setEditing(null)}
			/>
		);
	}
	return (
		<div className="bt-stack">
			<ToolIntro />
			<ResultCard
				items={items}
				poles={tool.options.poles}
				hint={texts.workOnExerciseFirst}
				renderItems={(list) => (
					<ul className="bt-list">
						{list.map((item) => (
							<li key={item.id} className="bt-item">
								<span className="bt-item__text bt-item__body">
									{item.text}
									<AreaCaption category={item.category} />
								</span>
								<Stars rating={item.rating} />
							</li>
						))}
					</ul>
				)}
			/>
			<Conclusion
				value={(conclusion?.data as { text: string } | undefined)?.text ?? ''}
				hasArguments={items.length > 0}
				onSave={(text) =>
					text
						? store.putKeyed(CONCLUSION_KIND, CONCLUSION_KEY, { text }).then(Boolean)
						: store.removeKeyed(CONCLUSION_KIND, CONCLUSION_KEY)
				}
			/>
			{(['change', 'keep'] as const).map((half) => (
				<Card key={half}>
					<div className="bt-stack bt-stack--tight">
						<h3 className="bt-title">{texts.areas[half]}</h3>
						<div className="bt-columns">
							{HALVES[half].map((category) => (
								<Area
									key={category}
									half={half}
									category={category}
									count={items.filter((item) => item.category === category).length}
									onEdit={() => setEditing({ half, category })}
								/>
							))}
						</div>
					</div>
				</Card>
			))}
		</div>
	);
}

const AUTOSAVE_DELAY_MS = 1000;

function Area({
	half,
	category,
	count,
	onEdit
}: {
	half: Half;
	category: CategoryId;
	count: number;
	onEdit: () => void;
}) {
	const { m, t } = useI18n();
	const texts = m.balance;
	const [showHint, setShowHint] = useState(false);
	const title = texts.areaTitles[category];
	const area = `${texts.areas[half]} ${title}`;
	return (
		<div className="bt-column">
			<div className="bt-row bt-row--between" style={{ flexWrap: 'nowrap' }}>
				<span className="bt-row" style={{ gap: 2, flexWrap: 'nowrap' }}>
					<strong>{title}</strong>
					<IconButton
						icon="info"
						label={t(texts.hintLabel, { area })}
						aria-expanded={showHint}
						onClick={() => setShowHint(!showHint)}
					/>
				</span>
				<SideBadge category={category} />
			</div>
			{showHint && <p className="bt-small bt-hint">{texts.areaHints[category]}</p>}
			<div className="bt-row bt-row--between" style={{ flexWrap: 'nowrap' }}>
				<span className="bt-small bt-muted">
					{count ? t(texts.entryCount, { count }) : texts.noEntriesYet}
				</span>
				<IconButton
					icon={count ? 'edit' : 'add'}
					label={t(count ? texts.editArea : texts.addArea, { area })}
					onClick={onEdit}
				/>
			</div>
		</div>
	);
}

function Conclusion({
	value,
	hasArguments,
	onSave
}: {
	value: string;
	hasArguments: boolean;
	onSave: (text: string) => Promise<boolean>;
}) {
	const { m } = useI18n();
	const texts = m.balance;
	const [draft, setDraft] = useState<string | null>(null);
	const [state, setState] = useState<SaveState>('idle');
	const text = draft ?? value;
	const latest = useRef({ draft, value, onSave });
	useEffect(() => {
		latest.current = { draft, value, onSave };
	});

	const save = async () => {
		const { draft: pending, value: stored, onSave: store } = latest.current;
		if (pending === null || pending.trim() === stored) {
			return;
		}
		setState('saving');
		const saved = await store(pending.trim());
		setState(saved ? 'saved' : 'error');
		if (saved && latest.current.draft === pending) {
			setDraft(null);
		}
	};

	useEffect(() => {
		if (draft === null) {
			return;
		}
		const timer = setTimeout(() => void save(), AUTOSAVE_DELAY_MS);
		return () => clearTimeout(timer);
	}, [draft]);

	useEffect(() => () => void save(), []);

	return (
		<Card>
			<section className="bt-stack bt-stack--tight" aria-labelledby="balance-conclusion-title">
				<h3 id="balance-conclusion-title" className="bt-title bt-title--large">
					{texts.conclusionTitle}
				</h3>
				{!hasArguments ? (
					<p className="bt-muted">{texts.workOnExerciseFirst}</p>
				) : (
					<>
						<LabelledTextarea
							id="balance-conclusion"
							label={texts.conclusionQuestion}
							hint={texts.conclusionPrompt}
							value={text}
							maxLength={MAX_CONCLUSION_LENGTH}
							minRows={4}
							onChange={(next) => {
								setDraft(next);
								setState('idle');
							}}
						/>
						<SaveStatus state={state} />
					</>
				)}
			</section>
		</Card>
	);
}

interface EditorProps {
	half: Half;
	initialCategory: CategoryId;
	items: Item[];
	store: ClientViewProps['store'];
	onClose: () => void;
}

function Editor({ half, initialCategory, items, store, onClose }: EditorProps) {
	const { m, t } = useI18n();
	const texts = m.balance;
	const [category, setCategory] = useState<CategoryId>(initialCategory);
	const [text, setText] = useState('');
	const [rating, setRating] = useState<string>('');
	const [editingId, setEditingId] = useState<string | null>(null);
	const [showExamples, setShowExamples] = useState(true);
	const [problem, setProblem] = useState<string | null>(null);
	const [confirming, setConfirming] = useState<string | null>(null);
	const formRef = useRef<HTMLDivElement>(null);
	const kind = texts.argumentKinds[CATEGORIES[category].kind];

	const reset = () => {
		setText('');
		setRating('');
		setEditingId(null);
		setProblem(null);
	};

	const startEdit = (item: Item) => {
		setCategory(item.category);
		setText(item.text);
		setRating(String(item.rating));
		setEditingId(item.id);
		setProblem(null);
		formRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
	};

	const submit = () => {
		if (!text.trim()) {
			setProblem(kind.missing);
			return;
		}
		if (rating === '') {
			setProblem(texts.ratingMissing);
			return;
		}
		const data = { category, text: text.trim(), rating: Number(rating) };
		void (editingId ? store.update(editingId, data) : store.create(ARGUMENT_KIND, data));
		reset();
	};

	const used = new Set(items.map((item) => item.text));
	const examples = texts.examples[category].filter((example) => !used.has(example));

	return (
		<div className="bt-stack">
			<BackButton onClick={onClose}>{texts.backToOverview}</BackButton>
			<Card>
				<div className="bt-stack" ref={formRef}>
					<Headline level={3}>{texts.areas[half]}</Headline>
					<Select
						label={texts.argumentType}
						value={category}
						options={HALVES[half].map((id) => ({
							value: id,
							label: texts.areaTitles[id]
						}))}
						onChange={(value) => {
							setCategory(value as CategoryId);
							reset();
						}}
					/>
					<LabelledTextarea
						id="balance-argument"
						label={editingId ? kind.edit : kind.add}
						hint={kind.placeholder}
						value={text}
						maxLength={MAX_TEXT_LENGTH}
						helperText={`${text.length} / ${MAX_TEXT_LENGTH}`}
						onChange={setText}
					/>
					<div className="bt-stack bt-stack--tight">
						<div>
							<button
								type="button"
								className="bt-linkbtn"
								aria-expanded={showExamples}
								onClick={() => setShowExamples(!showExamples)}
							>
								{showExamples ? texts.hideExamples : texts.showExamples}
							</button>
						</div>
						{showExamples &&
							(examples.length ? (
								<div className="bt-chips">
									{examples.map((example) => (
										<button key={example} type="button" className="bt-chip" onClick={() => setText(example)}>
											{example}
										</button>
									))}
								</div>
							) : (
								<p className="bt-muted bt-small">{texts.allExamplesUsed}</p>
							))}
					</div>
					<RadioGroup
						label={texts.ratingQuestion}
						value={rating}
						options={RATINGS.map((option) => ({
							value: String(option.value),
							label: t(texts.ratingOption, {
								label: texts.ratings[option.id],
								stars: '★'.repeat(option.value) || '–'
							})
						}))}
						onChange={setRating}
						error={Boolean(problem) && rating === ''}
					/>
					{problem && (
						<p role="alert" style={{ color: 'var(--bt-error)' }}>
							{problem}
						</p>
					)}
					<div className="bt-row">
						<Button onClick={submit}>{editingId ? texts.saveChange : texts.addEntry}</Button>
						{editingId && (
							<Button variant="secondary" onClick={reset}>
								{m.common.cancel}
							</Button>
						)}
					</div>
				</div>
			</Card>
			<Card>
				<MiniResult items={items} />
			</Card>
			{HALVES[half].map((id) => {
				const list = items.filter((item) => item.category === id);
				return (
					<Card key={id}>
						<div className="bt-stack bt-stack--tight">
							<div className="bt-row bt-row--between">
								<h3 className="bt-title">{texts.categories[id].listTitle}</h3>
								<SideBadge category={id} />
							</div>
							{list.length === 0 ? (
								<p className="bt-muted bt-small">{texts.noEntriesYet}</p>
							) : (
								<ul className="bt-list">
									{list.map((item) => (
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
														{m.common.cancel}
													</Button>
												</div>
											) : (
												<>
													<span className="bt-item__text">{item.text}</span>
													<Stars rating={item.rating} />
													<IconButton
														icon="edit"
														label={t(texts.editItem, { text: item.text })}
														onClick={() => startEdit(item)}
													/>
													<IconButton
														icon="delete"
														label={t(texts.deleteItem, { text: item.text })}
														onClick={() => setConfirming(item.id)}
													/>
												</>
											)}
										</li>
									))}
								</ul>
							)}
						</div>
					</Card>
				);
			})}
			<div>
				<Button variant="secondary" onClick={onClose}>
					{texts.finish}
				</Button>
			</div>
		</div>
	);
}
