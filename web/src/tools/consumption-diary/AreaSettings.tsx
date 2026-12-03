import { Button, Card, RadioGroup, Select } from '@oriso/web-kit';
import { useState } from 'react';
import {
	MAX_AREA_NAME,
	MAX_CUSTOM_AREAS,
	newCustomId,
	SUBSTANCE_UNITS,
	TOPIC_IDS,
	type AreaId,
	type CustomArea,
	type DiaryData,
	type SubstanceUnit,
	type Topics
} from '../../../../shared/tools/consumption-diary.ts';
import { useI18n } from '../../host.ts';
import { DangerButton, Icon, IconButton, LabelledTextField, Switch } from '../../ui.tsx';

const ordered = (selected: AreaId[], custom: CustomArea[]): AreaId[] => [
	...TOPIC_IDS.filter((id) => selected.includes(id)),
	...custom.filter((area) => !area.deleted && selected.includes(area.id)).map((area) => area.id)
];

/** "Einstellungen": the built-in topics as switches and the client's own areas. */
export function AreaSettings({
	diary,
	onChange,
	onStart
}: {
	diary: DiaryData;
	/** Saves right away; the diary is already in use. */
	onChange: (topics: Topics) => void;
	/** First use: starts the diary with the chosen areas. */
	onStart: (topics: Topics) => void;
}) {
	const { m } = useI18n();
	const texts = m.consumptionDiary;
	const firstUse = diary.chosen.length === 0;
	const [selected, setSelected] = useState<AreaId[]>(diary.chosen);
	const [custom, setCustom] = useState<CustomArea[]>(diary.custom);
	const [showAll, setShowAll] = useState(firstUse);
	const [problem, setProblem] = useState(false);
	const [adding, setAdding] = useState(false);
	const visible = TOPIC_IDS.filter((id) => showAll || diary.chosen.includes(id) || selected.includes(id));
	const active = custom.filter((area) => !area.deleted);

	const commit = (nextSelected: AreaId[], nextCustom: CustomArea[]) => {
		const topics = ordered(nextSelected, nextCustom);
		setSelected(topics);
		setCustom(nextCustom);
		setProblem(topics.length === 0);
		if (!firstUse && topics.length > 0) {
			onChange({ topics, custom: nextCustom });
		}
	};

	return (
		<Card>
			<div className="bt-stack">
				<h3 className="bt-title">{texts.settings.title}</h3>
				<div className="bt-stack bt-stack--tight">
					{visible.map((id) => (
						<div key={id} className="bt-entry">
							<Switch
								label={texts.topics[id].label}
								checked={selected.includes(id)}
								onChange={(on) =>
									commit(on ? [...selected, id] : selected.filter((topic) => topic !== id), custom)
								}
							/>
						</div>
					))}
				</div>
				{visible.length < TOPIC_IDS.length && (
					<div>
						<button type="button" className="bt-linkbtn" onClick={() => setShowAll(true)}>
							{texts.settings.addTopic}
						</button>
					</div>
				)}
				<div className="bt-stack bt-stack--tight">
					<h3 className="bt-title">{texts.settings.customTitle}</h3>
					<p className="bt-muted bt-small">{texts.settings.customIntro}</p>
					{active.length > 0 && (
						<ul className="bt-list">
							{active.map((area) => (
								<CustomRow
									key={area.id}
									area={area}
									onRename={(name) =>
										commit(
											selected,
											custom.map((other) => (other.id === area.id ? { ...other, name } : other))
										)
									}
									onDelete={() =>
										commit(
											selected.filter((id) => id !== area.id),
											custom.map((other) => (other.id === area.id ? { ...other, deleted: true } : other))
										)
									}
								/>
							))}
						</ul>
					)}
					{adding ? (
						<NewArea
							onCancel={() => setAdding(false)}
							onCreate={(area) => {
								setAdding(false);
								commit([...selected, area.id], [...custom, area]);
							}}
						/>
					) : (
						custom.length < MAX_CUSTOM_AREAS && (
							<div>
								<button type="button" className="bt-tonalbtn" onClick={() => setAdding(true)}>
									<Icon name="add" />
									{texts.settings.customAdd}
								</button>
							</div>
						)
					)}
				</div>
				{problem && (
					<p role="alert" style={{ color: 'var(--bt-error)' }}>
						{texts.settings.pickTopic}
					</p>
				)}
				{firstUse && (
					<div>
						<Button
							onClick={() =>
								selected.length ? onStart({ topics: ordered(selected, custom), custom }) : setProblem(true)
							}
						>
							{texts.settings.start}
						</Button>
					</div>
				)}
			</div>
		</Card>
	);
}

function CustomRow({
	area,
	onRename,
	onDelete
}: {
	area: CustomArea;
	onRename: (name: string) => void;
	onDelete: () => void;
}) {
	const { m, t } = useI18n();
	const texts = m.consumptionDiary.settings;
	const [mode, setMode] = useState<'view' | 'rename' | 'delete'>('view');
	const [name, setName] = useState(area.name);
	const summary =
		area.type === 'substance'
			? t(texts.substanceSummary, { unit: m.consumptionDiary.unitNames[area.unit ?? 'piece'] })
			: texts.behaviourSummary;

	if (mode === 'rename') {
		return (
			<li className="bt-item bt-item--wrap">
				<div className="bt-stack bt-stack--tight" style={{ flex: 1 }}>
					<LabelledTextField
						id={`area-name-${area.id}`}
						label={texts.customName}
						value={name}
						maxLength={MAX_AREA_NAME}
						onChange={setName}
					/>
					<div className="bt-row">
						<Button
							disabled={!name.trim()}
							onClick={() => {
								onRename(name.trim());
								setMode('view');
							}}
						>
							{texts.save}
						</Button>
						<Button
							variant="secondary"
							onClick={() => {
								setName(area.name);
								setMode('view');
							}}
						>
							{texts.cancel}
						</Button>
					</div>
				</div>
			</li>
		);
	}
	return (
		<li className="bt-item">
			{mode === 'delete' ? (
				<div className="bt-row" style={{ flex: 1 }}>
					<span style={{ flex: 1 }}>{t(texts.deleteQuestion, { name: area.name })}</span>
					<DangerButton onClick={onDelete}>{texts.deleteArea}</DangerButton>
					<Button variant="secondary" onClick={() => setMode('view')}>
						{texts.cancel}
					</Button>
				</div>
			) : (
				<>
					<span className="bt-item__text">
						<strong>{area.name}</strong>
						<br />
						<span className="bt-muted bt-small">{summary}</span>
					</span>
					<IconButton
						icon="edit"
						label={t(texts.renameLabel, { name: area.name })}
						tooltip={texts.rename}
						onClick={() => setMode('rename')}
					/>
					<IconButton
						icon="delete"
						label={t(texts.deleteLabel, { name: area.name })}
						tooltip={texts.deleteArea}
						onClick={() => setMode('delete')}
					/>
				</>
			)}
		</li>
	);
}

function NewArea({ onCreate, onCancel }: { onCreate: (area: CustomArea) => void; onCancel: () => void }) {
	const { m } = useI18n();
	const texts = m.consumptionDiary.settings;
	const [type, setType] = useState<CustomArea['type']>('substance');
	const [name, setName] = useState('');
	const [unit, setUnit] = useState<SubstanceUnit | ''>('');
	const [problem, setProblem] = useState<string | null>(null);

	const create = () => {
		if (!name.trim()) {
			setProblem(texts.nameMissing);
			return;
		}
		if (type === 'substance' && !unit) {
			setProblem(texts.unitMissing);
			return;
		}
		onCreate({
			id: newCustomId(),
			type,
			name: name.trim(),
			...(type === 'substance' && unit ? { unit } : {})
		});
	};

	return (
		<div className="bt-phaseform bt-stack">
			<RadioGroup
				label={texts.customType}
				value={type}
				options={[
					{ value: 'substance', label: texts.substance },
					{ value: 'behaviour', label: texts.behaviour }
				]}
				onChange={(value) => setType(value as CustomArea['type'])}
			/>
			<LabelledTextField
				id="new-area-name"
				label={texts.customName}
				hint={texts.customNameHint}
				value={name}
				maxLength={MAX_AREA_NAME}
				onChange={(value) => {
					setName(value);
					setProblem(null);
				}}
			/>
			{type === 'substance' && (
				<Select
					label={texts.customUnit}
					value={unit}
					helperText={texts.customUnitHint}
					options={[
						{ value: '', label: m.consumptionDiary.phase.choose },
						...SUBSTANCE_UNITS.map((value) => ({ value, label: m.consumptionDiary.unitNames[value] }))
					]}
					onChange={(value) => {
						setUnit(value as SubstanceUnit | '');
						setProblem(null);
					}}
				/>
			)}
			{problem && (
				<p role="alert" style={{ color: 'var(--bt-error)' }}>
					{problem}
				</p>
			)}
			<div className="bt-row">
				<Button onClick={create}>{texts.create}</Button>
				<Button variant="secondary" onClick={onCancel}>
					{texts.cancel}
				</Button>
			</div>
		</div>
	);
}
