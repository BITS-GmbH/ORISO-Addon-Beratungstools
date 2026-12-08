import { Button, Card } from '@oriso/web-kit';
import { useEffect, useId, useRef, useState } from 'react';
import {
	ARGUMENT_KIND,
	CONCLUSION_KEY,
	CONCLUSION_KIND,
	MAX_CONCLUSION_LENGTH,
	HALVES,
	type CategoryId,
	type Half
} from '../../../../shared/tools/balance.ts';
import { ToolIntro } from '../../core/ToolIntro.tsx';
import { useI18n } from '../../host.ts';
import { DangerButton, Icon, IconButton, LabelledTextarea, SaveStatus, type SaveState } from '../../ui.tsx';
import { ArgumentEditor } from './ArgumentEditor.tsx';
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
	const [adding, setAdding] = useState(false);
	const addButton = useRef<HTMLButtonElement>(null);
	const returnFocus = useRef(false);
	const titleId = useId();
	const title = texts.areaTitles[category];
	const area = `${texts.areas[half]} ${title}`;
	const used = new Set(usedTexts);

	useEffect(() => {
		if (!adding && returnFocus.current) {
			returnFocus.current = false;
			addButton.current?.focus();
		}
	}, [adding]);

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
			{adding ? (
				<ArgumentEditor
					mode="add"
					category={category}
					examples={texts.examples[category].filter((example) => !used.has(example))}
					onSave={(data) => void store.create(ARGUMENT_KIND, data)}
					onClose={(reason) => {
						returnFocus.current = reason === 'cancel';
						setAdding(false);
					}}
				/>
			) : (
				<button
					ref={addButton}
					type="button"
					className="bt-argadd"
					aria-label={t(texts.addArgumentIn, { area: texts.areaNames[category] })}
					onClick={() => setAdding(true)}
				>
					<Icon name="add" />
					{texts.addArgument}
				</button>
			)}
		</section>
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
			<li>
				<ArgumentEditor
					mode="edit"
					category={item.category}
					initial={{ text: item.text, rating: item.rating }}
					onSave={(data) => {
						if (data.text !== item.text || data.rating !== item.rating) {
							void store.update(item.id, data);
						}
					}}
					onClose={close}
				/>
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
