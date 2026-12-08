import { Button, Card, Select, TextField } from '@oriso/web-kit';
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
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
import { DangerButton, IconButton, LabelledTextarea, SaveStatus, type SaveState } from '../../ui.tsx';
import type { ClientViewProps } from '../types.ts';
import { AreaCaption, argumentsOf, conclusionOf, ResultCard, SideBadge, Stars, type Item } from './parts.tsx';

type Store = ClientViewProps['store'];

/** The Motivationswaage as the client uses it (section 2.4): result, conclusion and the four lists. */
export function BalanceClient({ tool, entries, store }: ClientViewProps) {
	const { m } = useI18n();
	const texts = m.balance;
	const items = argumentsOf(entries);
	const conclusion = conclusionOf(entries);

	return (
		<div className="bt-stack">
			<ToolIntro />
			<ResultCard
				items={items}
				poles={tool.options.poles}
				hint={texts.workOnExerciseFirst}
				collapsible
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
									items={items.filter((item) => item.category === category)}
									usedTexts={items.map((item) => item.text)}
									store={store}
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
	items,
	usedTexts,
	store
}: {
	half: Half;
	category: CategoryId;
	items: Item[];
	usedTexts: string[];
	store: Store;
}) {
	const { m, t } = useI18n();
	const texts = m.balance;
	const [showHint, setShowHint] = useState(false);
	const titleId = useId();
	const title = texts.areaTitles[category];
	const area = `${texts.areas[half]} ${title}`;
	return (
		<section className="bt-column bt-balance-area" aria-labelledby={titleId}>
			<div className="bt-row bt-row--between" style={{ flexWrap: 'nowrap' }}>
				<span className="bt-row" style={{ gap: 2, flexWrap: 'nowrap' }}>
					<h4 id={titleId} className="bt-balance-area__title">
						{title}
					</h4>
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
			{items.length === 0 ? (
				<p className="bt-small bt-muted">{texts.noEntriesYet}</p>
			) : (
				<ul className="bt-list" aria-label={area}>
					{items.map((item) => (
						<ArgumentRow key={item.id} item={item} store={store} />
					))}
				</ul>
			)}
			<AddRow category={category} usedTexts={usedTexts} store={store} />
		</section>
	);
}

const ratingOptions = (m: ReturnType<typeof useI18n>['m'], t: ReturnType<typeof useI18n>['t']) =>
	RATINGS.map((option) => ({
		value: String(option.value),
		label: t(m.balance.ratingOption, {
			label: m.balance.ratings[option.id],
			stars: '★'.repeat(option.value) || '–'
		})
	}));

/** Text and rating of an argument, checked before saving; null and a message when incomplete. */
const useArgumentForm = (category: CategoryId, initial: { text: string; rating: string }) => {
	const { m } = useI18n();
	const texts = m.balance;
	const [text, setText] = useState(initial.text);
	const [rating, setRating] = useState(initial.rating);
	const [problem, setProblem] = useState<string | null>(null);
	const check = () => {
		if (!text.trim()) {
			setProblem(texts.argumentKinds[CATEGORIES[category].kind].missing);
			return null;
		}
		if (rating === '') {
			setProblem(texts.ratingMissing);
			return null;
		}
		setProblem(null);
		return { category, text: text.trim(), rating: Number(rating) };
	};
	return { text, setText, rating, setRating, problem, setProblem, check };
};

function AddRow({ category, usedTexts, store }: { category: CategoryId; usedTexts: string[]; store: Store }) {
	const { m, t } = useI18n();
	const texts = m.balance;
	const form = useArgumentForm(category, { text: '', rating: '' });
	const [showExamples, setShowExamples] = useState(false);
	const id = `balance-new-${category}`;
	const area = texts.areaNames[category];

	const submit = (event: FormEvent) => {
		event.preventDefault();
		const data = form.check();
		if (data) {
			void store.create(ARGUMENT_KIND, data);
			form.setText('');
			form.setRating('');
		}
		document.getElementById(id)?.focus();
	};

	const used = new Set(usedTexts);
	const examples = texts.examples[category].filter((example) => !used.has(example));

	return (
		<form className="bt-balance-add" onSubmit={submit} noValidate>
			<span className="bt-small bt-balance-add__label" aria-hidden="true">
				{texts.addArgument}
			</span>
			<div className="bt-balance-fields">
				<div className="bt-balance-fields__text">
					<label className="bt-visually-hidden" htmlFor={id}>
						{t(texts.newArgument, { area })}
					</label>
					<TextField
						id={id}
						label=""
						value={form.text}
						maxLength={MAX_TEXT_LENGTH}
						error={Boolean(form.problem) && !form.text.trim()}
						onChange={form.setText}
					/>
				</div>
				<div className="bt-balance-fields__rating">
					<label className="bt-visually-hidden" htmlFor={`${id}-rating`}>
						{t(texts.newRating, { area })}
					</label>
					<Select
						id={`${id}-rating`}
						label=""
						value={form.rating}
						error={Boolean(form.problem) && Boolean(form.text.trim()) && form.rating === ''}
						options={[{ value: '', label: texts.ratingPlaceholder }, ...ratingOptions(m, t)]}
						onChange={form.setRating}
					/>
				</div>
				<div className="bt-balance-fields__actions">
					<Button type="submit" variant="secondary">
						{texts.add}
					</Button>
				</div>
			</div>
			{form.problem && (
				<p role="alert" className="bt-small bt-alert">
					{form.problem}
				</p>
			)}
			<div>
				<button
					type="button"
					className="bt-linkbtn bt-small"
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
							<button
								key={example}
								type="button"
								className="bt-chip"
								onClick={() => {
									form.setText(example);
									document.getElementById(id)?.focus();
								}}
							>
								{example}
							</button>
						))}
					</div>
				) : (
					<p className="bt-muted bt-small">{texts.allExamplesUsed}</p>
				))}
		</form>
	);
}

function ArgumentRow({ item, store }: { item: Item; store: Store }) {
	const { m, t } = useI18n();
	const texts = m.balance;
	const [mode, setMode] = useState<'view' | 'edit' | 'confirm'>('view');
	const returnFocus = useRef(false);
	const editId = `balance-edit-${item.id}`;

	useEffect(() => {
		if (mode === 'view' && returnFocus.current) {
			returnFocus.current = false;
			document.getElementById(editId)?.focus();
		}
	}, [mode, editId]);

	const close = () => {
		returnFocus.current = true;
		setMode('view');
	};

	if (mode === 'edit') {
		return (
			<li className="bt-item bt-item--editing">
				<EditForm item={item} store={store} onClose={close} />
			</li>
		);
	}
	if (mode === 'confirm') {
		return (
			<li className="bt-item">
				<div className="bt-confirm" role="group" aria-label={texts.confirmDelete} style={{ flex: 1 }}>
					<span style={{ flex: 1 }}>{texts.confirmDelete}</span>
					<DangerButton onClick={() => void store.remove(item.id)}>{texts.delete}</DangerButton>
					<Button variant="secondary" onClick={close}>
						{m.common.cancel}
					</Button>
				</div>
			</li>
		);
	}
	return (
		<li className="bt-item">
			<span className="bt-item__text">{item.text}</span>
			<Stars rating={item.rating} />
			<span className="bt-item__actions">
				<IconButton
					id={editId}
					icon="edit"
					label={t(texts.editItem, { text: item.text })}
					onClick={() => setMode('edit')}
				/>
				<IconButton
					icon="delete"
					label={t(texts.deleteItem, { text: item.text })}
					onClick={() => setMode('confirm')}
				/>
			</span>
		</li>
	);
}

function EditForm({ item, store, onClose }: { item: Item; store: Store; onClose: () => void }) {
	const { m, t } = useI18n();
	const texts = m.balance;
	const form = useArgumentForm(item.category, { text: item.text, rating: String(item.rating) });
	const id = `balance-text-${item.id}`;

	useEffect(() => {
		document.getElementById(id)?.focus();
	}, [id]);

	const submit = (event: FormEvent) => {
		event.preventDefault();
		const data = form.check();
		if (!data) {
			return;
		}
		if (data.text !== item.text || data.rating !== item.rating) {
			void store.update(item.id, data);
		}
		onClose();
	};

	const onKeyDown = (event: KeyboardEvent) => {
		if (event.key === 'Escape') {
			event.preventDefault();
			onClose();
		}
	};

	return (
		<form className="bt-balance-edit" onSubmit={submit} onKeyDown={onKeyDown} noValidate>
			<div className="bt-balance-fields">
				<div className="bt-balance-fields__text">
					<label className="bt-visually-hidden" htmlFor={id}>
						{texts.argumentKinds[CATEGORIES[item.category].kind].edit}
					</label>
					<TextField
						id={id}
						label=""
						value={form.text}
						maxLength={MAX_TEXT_LENGTH}
						error={Boolean(form.problem) && !form.text.trim()}
						onChange={form.setText}
					/>
				</div>
				<div className="bt-balance-fields__rating">
					<label className="bt-visually-hidden" htmlFor={`${id}-rating`}>
						{texts.ratingQuestion}
					</label>
					<Select
						id={`${id}-rating`}
						label=""
						value={form.rating}
						options={ratingOptions(m, t)}
						onChange={form.setRating}
					/>
				</div>
				<div className="bt-balance-fields__actions">
					<Button type="submit">{texts.save}</Button>
					<Button variant="secondary" onClick={onClose}>
						{m.common.cancel}
					</Button>
				</div>
			</div>
			{form.problem && (
				<p role="alert" className="bt-small bt-alert">
					{form.problem}
				</p>
			)}
		</form>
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
