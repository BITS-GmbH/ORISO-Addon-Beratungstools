import { Button, DatePicker, NumberField, Select, TextField } from '@oriso/web-kit';
import { useState } from 'react';
import type { I18n } from '../../../../shared/i18n/index.ts';
import {
	activityLabel,
	areaTexts,
	consumedOn,
	DRINKS,
	drinkOf,
	GAMES,
	itemLabel,
	MAX_ACTIVITY_LENGTH,
	MAX_AMOUNT,
	MAX_COUNT,
	MAX_ITEMS,
	MAX_TEXT_LENGTH,
	MEDIA,
	PHASE_KIND,
	sizeLabel,
	type AlcoholItem,
	type Area,
	type AreaKind,
	type CannabisItem,
	type DurationItem
} from '../../../../shared/tools/consumption-diary.ts';
import { useI18n } from '../../host.ts';
import { Disclosure, IconButton, LabelledTextarea, LabelledTextField, TimeField } from '../../ui.tsx';
import type { DiaryActions } from './ConsumptionClient.tsx';
import { closeOnEscape, useFocusFirst } from './parts.tsx';

type Item = AlcoholItem | CannabisItem | DurationItem;

/** One entry of an area, inline in the week: what and how much, the time, and under "Mehr Angaben" date, where and why. */
export function PhaseForm({
	area,
	day,
	id,
	actions,
	onClose
}: {
	area: Area;
	day: string;
	id?: string;
	actions: DiaryActions;
	onClose: () => void;
}) {
	const i18n = useI18n();
	const texts = i18n.m.consumptionDiary;
	const text = areaTexts(area, i18n);
	const { diary, store, today } = actions;
	const existing = id ? diary.phases.find((phase) => phase.id === id) : undefined;
	const initial = existing?.data;
	const substance = area.kind === 'substance';
	const [date, setDate] = useState(existing?.day ?? day);
	const [start, setStart] = useState(initial?.start ?? '');
	const [end, setEnd] = useState(initial?.end ?? '');
	const [items, setItems] = useState<Item[]>(initial && 'items' in initial ? initial.items : []);
	const [amount, setAmount] = useState<number | null>(initial && 'amount' in initial ? initial.amount : null);
	const [context, setContext] = useState(initial?.context ?? '');
	const [trigger, setTrigger] = useState(initial?.trigger ?? '');
	const [device, setDevice] = useState(initial?.topic === 'media' ? (initial.device ?? '') : '');
	const [pending, setPending] = useState<Item[]>([]);
	const [problem, setProblem] = useState(false);
	const [info, setInfo] = useState(false);
	const [more, setMore] = useState(
		Boolean(initial?.context || initial?.trigger || (initial?.topic === 'media' && initial.device))
	);
	const ref = useFocusFirst<HTMLDivElement>();
	const fieldId = `phase-${area.id}-${id ?? 'new'}`;

	const save = () => {
		const all = [...items, ...pending].slice(0, MAX_ITEMS);
		const validAmount = amount !== null && amount > 0 && amount <= MAX_AMOUNT;
		if (substance ? !validAmount : all.length === 0) {
			setProblem(true);
			return;
		}
		const data = {
			topic: area.id,
			...(substance ? { amount } : { items: all }),
			...(start ? { start } : {}),
			...(end ? { end } : {}),
			...(context.trim() ? { context: context.trim() } : {}),
			...(trigger.trim() ? { trigger: trigger.trim() } : {}),
			...(area.kind === 'media' && device.trim() ? { device: device.trim() } : {})
		};
		void (existing ? store.update(existing.id, data, date) : store.create(PHASE_KIND, data, date));
		if (consumedOn(diary, date, area.id) !== true) {
			actions.answer(date, area.id, true);
		}
		onClose();
	};

	const title = existing
		? i18n.t(texts.week.formTitle, { area: text.label, action: text.editPhase })
		: text.phaseTitle;
	return (
		<div
			ref={ref}
			className="bt-phaseform bt-stack bt-stack--tight"
			role="group"
			aria-label={title}
			onKeyDown={closeOnEscape(onClose)}
		>
			<div className="bt-phaseform__head">
				<h5 className="bt-title">{title}</h5>
				<IconButton
					icon="info"
					label={i18n.t(texts.day.infoLabel, { area: text.label })}
					tooltip={texts.day.more}
					aria-expanded={info}
					onClick={() => setInfo(!info)}
				/>
			</div>
			{info && (
				<p className="bt-muted bt-small">
					{text.yesIntro} {text.yesMore}
				</p>
			)}
			{substance ? (
				<div className="bt-fields">
					<NumberField
						label={i18n.t(texts.phase.amount, { unit: texts.unitNames[area.unit ?? 'piece'] })}
						value={amount}
						min={0}
						max={MAX_AMOUNT}
						step={0.01}
						onChange={(value) => {
							setProblem(false);
							setAmount(value);
						}}
					/>
				</div>
			) : area.kind === 'cannabis' ? (
				<CannabisFields
					items={items}
					onChange={(next) => {
						setProblem(false);
						setItems(next);
					}}
				/>
			) : (
				<>
					<ItemEditor
						kind={area.kind}
						onPending={setPending}
						onAdd={(item) => {
							setProblem(false);
							setItems((list) => (list.length < MAX_ITEMS ? [...list, item] : list));
						}}
					/>
					{items.length > 0 && (
						<div className="bt-stack bt-stack--tight">
							<span className="bt-small">
								<strong>{text.loggedLabel}</strong>
							</span>
							<ul className="bt-cdentries">
								{items.map((item, index) => (
									<li key={index} className="bt-cdentry">
										<span className="bt-cdentry__text">{itemLabel(area.kind, item, i18n)}</span>
										<IconButton
											icon="delete"
											className="bt-iconbtn--small"
											label={i18n.t(texts.phase.deleteItemLabel, { item: itemLabel(area.kind, item, i18n) })}
											tooltip={texts.phase.deleteItem}
											onClick={() => setItems(items.filter((_, i) => i !== index))}
										/>
									</li>
								))}
							</ul>
						</div>
					)}
				</>
			)}
			<div className="bt-fields">
				<TimeField label={texts.phase.start} value={start} onChange={setStart} />
				<TimeField label={texts.phase.end} value={end} onChange={setEnd} />
			</div>
			<Disclosure
				open={more}
				onToggle={() => setMore(!more)}
				summary={<span className="bt-small">{texts.week.more}</span>}
			>
				<div className="bt-stack bt-stack--tight">
					<div className="bt-fields">
						<DatePicker
							label={texts.phase.date}
							value={date}
							max={today}
							onChange={(value) => setDate(value || day)}
						/>
					</div>
					{area.kind === 'media' && (
						<LabelledTextField
							id={`${fieldId}-device`}
							label={texts.phase.deviceQuestion}
							value={device}
							maxLength={MAX_TEXT_LENGTH}
							onChange={setDevice}
						/>
					)}
					<LabelledTextarea
						id={`${fieldId}-context`}
						label={text.contextQuestion}
						hint={text.contextHint}
						value={context}
						maxLength={MAX_TEXT_LENGTH}
						onChange={setContext}
					/>
					<LabelledTextarea
						id={`${fieldId}-trigger`}
						label={text.triggerQuestion}
						hint={text.triggerHint}
						value={trigger}
						maxLength={MAX_TEXT_LENGTH}
						onChange={setTrigger}
					/>
				</div>
			</Disclosure>
			{problem && (
				<p role="alert" style={{ color: 'var(--bt-error)' }}>
					{substance ? texts.phase.amountMissing : texts.phase.missingItem}
				</p>
			)}
			<div className="bt-row">
				<Button onClick={save}>{text.saveLabel}</Button>
				<Button variant="secondary" onClick={onClose}>
					{texts.phase.cancel}
				</Button>
			</div>
		</div>
	);
}

const choiceOptions = (topic: 'gambling' | 'media', { m, t }: I18n) => {
	const texts = m.consumptionDiary;
	const groups = topic === 'gambling' ? GAMES : MEDIA;
	const titles: Record<string, string> = topic === 'gambling' ? texts.gameGroups : texts.mediaGroups;
	return [
		{ value: '', label: texts.phase.choose },
		...groups.flatMap((group, index) => [
			{
				value: `group-${index}`,
				label: t(texts.phase.group, { group: titles[group.id] ?? group.id }),
				disabled: true
			},
			...group.options.map((option) => ({ value: option, label: activityLabel(topic, option, m) }))
		])
	];
};

interface Draft {
	drink: string;
	size: string;
	count: number | null;
	joints: number | null;
	bongs: number | null;
	other: string;
	activity: string;
	hours: number | null;
	minutes: number | null;
}

const EMPTY: Draft = {
	drink: '',
	size: '',
	count: 1,
	joints: null,
	bongs: null,
	other: '',
	activity: '',
	hours: null,
	minutes: null
};

const validCount = (value: number | null) =>
	value && value > 0 ? Math.min(Math.round(value), MAX_COUNT) : 0;

const itemsOf = (kind: AreaKind, values: Draft): Item[] => {
	if (kind === 'alcohol') {
		return values.drink && values.size && validCount(values.count)
			? [{ drink: values.drink as AlcoholItem['drink'], size: values.size, count: validCount(values.count) }]
			: [];
	}
	if (kind === 'cannabis') {
		return [
			...(validCount(values.joints) ? [{ unit: 'joint' as const, count: validCount(values.joints) }] : []),
			...(validCount(values.bongs) ? [{ unit: 'bong' as const, count: validCount(values.bongs) }] : []),
			...(values.other.trim() ? [{ unit: 'other' as const, count: 1, text: values.other.trim() }] : [])
		];
	}
	const total = Math.max(0, Math.round((values.hours ?? 0) * 60 + (values.minutes ?? 0)));
	const activity = values.activity.trim();
	return activity && total > 0 ? [{ activity, minutes: Math.min(total, 24 * 60) }] : [];
};

const sumOf = (items: Item[], unit: 'joint' | 'bong') =>
	items.reduce((sum, item) => sum + ('unit' in item && item.unit === unit ? item.count : 0), 0);

const otherOf = (items: Item[]) =>
	items
		.map((item) => ('unit' in item && item.unit === 'other' ? (item.text ?? '') : ''))
		.filter(Boolean)
		.join(', ');

function CannabisFields({ items, onChange }: { items: Item[]; onChange: (items: Item[]) => void }) {
	const texts = useI18n().m.consumptionDiary;
	const joints = sumOf(items, 'joint');
	const bongs = sumOf(items, 'bong');
	const other = otherOf(items);
	const set = (next: { joints?: number | null; bongs?: number | null; other?: string }) => {
		const j = validCount(next.joints === undefined ? joints : next.joints);
		const b = validCount(next.bongs === undefined ? bongs : next.bongs);
		const o = (next.other === undefined ? other : next.other).slice(0, 200);
		onChange([
			...(j ? [{ unit: 'joint' as const, count: j }] : []),
			...(b ? [{ unit: 'bong' as const, count: b }] : []),
			...(o.trim() ? [{ unit: 'other' as const, count: 1, text: o }] : [])
		]);
	};
	return (
		<div className="bt-fields">
			<NumberField
				label={texts.phase.joints}
				value={joints || null}
				min={0}
				max={MAX_COUNT}
				onChange={(value) => set({ joints: value })}
			/>
			<NumberField
				label={texts.phase.bongs}
				value={bongs || null}
				min={0}
				max={MAX_COUNT}
				onChange={(value) => set({ bongs: value })}
			/>
			<TextField
				label={texts.phase.otherKind}
				value={other}
				maxLength={200}
				onChange={(value) => set({ other: value })}
			/>
		</div>
	);
}

/**
 * The area's input for one item with "eintragen". Complete but not yet added input is reported
 * as pending, so that saving the entry does not lose it.
 */
function ItemEditor({
	kind,
	onAdd,
	onPending
}: {
	kind: AreaKind;
	onAdd: (item: Item) => void;
	onPending: (items: Item[]) => void;
}) {
	const i18n = useI18n();
	const texts = i18n.m.consumptionDiary;
	const [draft, setDraft] = useState<Draft>(EMPTY);

	const update = (patch: Partial<Draft>) => {
		const next = { ...draft, ...patch };
		setDraft(next);
		onPending(itemsOf(kind, next));
	};
	const ready = itemsOf(kind, draft);

	const add = () => {
		ready.forEach(onAdd);
		update(EMPTY);
	};

	return (
		<div className="bt-stack bt-stack--tight">
			<div className="bt-fields">
				{kind === 'alcohol' && (
					<>
						<Select
							label={texts.phase.drink}
							value={draft.drink}
							options={[
								{ value: '', label: texts.phase.choose },
								...DRINKS.map((option) => ({ value: option.id, label: texts.drinks[option.id] }))
							]}
							onChange={(value) => update({ drink: value, size: '' })}
						/>
						<Select
							label={texts.phase.size}
							value={draft.size}
							disabled={!draft.drink}
							options={[
								{ value: '', label: texts.phase.choose },
								...(drinkOf(draft.drink)?.sizes ?? []).map(([value]) => ({
									value,
									label: sizeLabel(value, i18n)
								}))
							]}
							onChange={(value) => update({ size: value })}
						/>
						<NumberField
							label={texts.phase.count}
							value={draft.count}
							min={1}
							max={MAX_COUNT}
							onChange={(value) => update({ count: value })}
						/>
					</>
				)}
				{kind === 'cannabis' && (
					<>
						<NumberField
							label={texts.phase.joints}
							value={draft.joints}
							min={0}
							max={MAX_COUNT}
							onChange={(value) => update({ joints: value })}
						/>
						<NumberField
							label={texts.phase.bongs}
							value={draft.bongs}
							min={0}
							max={MAX_COUNT}
							onChange={(value) => update({ bongs: value })}
						/>
						<TextField
							label={texts.phase.otherKind}
							value={draft.other}
							maxLength={200}
							onChange={(value) => update({ other: value })}
						/>
					</>
				)}
				{(kind === 'gambling' || kind === 'media' || kind === 'behaviour') && (
					<>
						{kind === 'behaviour' ? (
							<TextField
								label={texts.phase.activity}
								value={draft.activity}
								maxLength={MAX_ACTIVITY_LENGTH}
								onChange={(value) => update({ activity: value })}
							/>
						) : (
							<Select
								label={kind === 'gambling' ? texts.phase.gambling : texts.phase.media}
								value={draft.activity}
								options={choiceOptions(kind, i18n)}
								onChange={(value) => update({ activity: value })}
							/>
						)}
						<NumberField
							label={texts.phase.hours}
							value={draft.hours}
							min={0}
							max={24}
							onChange={(value) => update({ hours: value })}
						/>
						<NumberField
							label={texts.phase.minutes}
							value={draft.minutes}
							min={0}
							max={59}
							onChange={(value) => update({ minutes: clampWhole(value, 0, 59) })}
						/>
					</>
				)}
			</div>
			<div>
				<Button variant="secondary" disabled={ready.length === 0} onClick={add}>
					{texts.phase.add}
				</Button>
			</div>
		</div>
	);
}

const clampWhole = (value: number | null, min: number, max: number): number | null =>
	value === null ? null : Math.min(max, Math.max(min, Math.trunc(value)));
