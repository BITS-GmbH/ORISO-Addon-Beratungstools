import { Button } from '@oriso/web-kit';
import { useState, type ReactNode } from 'react';
import type { Entry } from '../../../../shared/api.ts';
import {
	areaIn,
	areaTexts,
	consumedOn,
	MAX_TEXT_LENGTH,
	phaseLabel,
	timeRange,
	type Area,
	type AreaId,
	type Phase
} from '../../../../shared/tools/consumption-diary.ts';
import { useI18n } from '../../host.ts';
import { DangerButton, IconButton, LabelledTextarea } from '../../ui.tsx';
import type { DiaryActions } from './ConsumptionClient.tsx';
import { closeOnEscape, useFocusFirst } from './parts.tsx';
import { PhaseForm } from './PhaseForm.tsx';

/** What is open for input in the week: an entry form, a confirmation or the day's summary. */
export type Edit =
	| { kind: 'phase'; day: string; area: AreaId; id?: string }
	| { kind: 'delete'; day: string; area: AreaId; id: string }
	| { kind: 'askNo'; day: string; area: AreaId }
	| { kind: 'summary'; day: string };

export function AddButton({ area, active, onClick }: { area: Area; active: boolean; onClick: () => void }) {
	const i18n = useI18n();
	return (
		<IconButton
			icon="add"
			className="bt-addbtn"
			label={i18n.t(i18n.m.consumptionDiary.day.addLabel, { area: areaTexts(area, i18n).label })}
			tooltip={i18n.m.consumptionDiary.day.add}
			aria-expanded={active}
			onClick={onClick}
		/>
	);
}

/** One entry in a line: what was consumed (and when), opening the entry for editing, and delete. */
export function EntryLine({
	phase,
	area,
	onEdit,
	withTime
}: {
	phase: Entry<Phase>;
	area: Area;
	onEdit: (edit: Edit) => void;
	withTime?: boolean;
}) {
	const i18n = useI18n();
	const texts = i18n.m.consumptionDiary;
	const text = areaTexts(area, i18n);
	const label = phaseLabel(phase.data, area, i18n);
	const when = withTime ? timeRange(phase.data, i18n) : '';
	const day = phase.day ?? '';
	return (
		<li className="bt-cdentry">
			<button
				type="button"
				className="bt-cdentry__text"
				aria-label={i18n.t(texts.week.entryLabel, { entry: label, action: text.editPhase })}
				onClick={() => onEdit({ kind: 'phase', day, area: area.id, id: phase.id })}
			>
				{when && <span className="bt-cdentry__when">{i18n.t(texts.phase.when, { time: when })} </span>}
				{label}
			</button>
			<IconButton
				icon="delete"
				className="bt-iconbtn--small"
				label={i18n.t(texts.week.entryLabel, { entry: label, action: text.deletePhase })}
				tooltip={texts.day.deleteTitle}
				onClick={() => onEdit({ kind: 'delete', day, area: area.id, id: phase.id })}
			/>
		</li>
	);
}

/** The open entry form or confirmation, directly below the line it belongs to. */
export function EditPanel({
	edit,
	actions,
	onClose
}: {
	edit: Exclude<Edit, { kind: 'summary' }>;
	actions: DiaryActions;
	onClose: () => void;
}) {
	const i18n = useI18n();
	const { m } = i18n;
	const area = areaIn(actions.diary, edit.area);
	const text = areaTexts(area, i18n);
	if (edit.kind === 'phase') {
		return (
			<PhaseForm
				key={edit.id ?? `${edit.day}-${edit.area}`}
				area={area}
				day={edit.day}
				id={edit.id}
				actions={actions}
				onClose={onClose}
			/>
		);
	}
	if (edit.kind === 'delete') {
		return (
			<Confirm
				question={text.deletePhaseQuestion}
				confirm={m.consumptionDiary.day.delete}
				onConfirm={() => {
					void actions.store.remove(edit.id);
					onClose();
				}}
				onClose={onClose}
			/>
		);
	}
	return (
		<Confirm
			question={text.deleteAllQuestion}
			confirm={m.consumptionDiary.day.deleteAll}
			onConfirm={() => {
				void actions.deletePhases(edit.day, edit.area);
				onClose();
			}}
			onClose={onClose}
		/>
	);
}

function Confirm({
	question,
	confirm,
	onConfirm,
	onClose
}: {
	question: string;
	confirm: string;
	onConfirm: () => void;
	onClose: () => void;
}) {
	const { m } = useI18n();
	const ref = useFocusFirst<HTMLDivElement>();
	return (
		<div
			ref={ref}
			className="bt-confirm"
			role="alertdialog"
			aria-label={question}
			onKeyDown={closeOnEscape(onClose)}
		>
			<span style={{ flex: 1 }}>{question}</span>
			<DangerButton onClick={onConfirm}>{confirm}</DangerButton>
			<Button variant="secondary" onClick={onClose}>
				{m.consumptionDiary.day.cancel}
			</Button>
		</div>
	);
}

/** "Resümee des Tages": what was written, or "+"; opened, the two questions with save. */
export function DaySummary({
	day,
	actions,
	open,
	onOpen,
	onClose
}: {
	day: string;
	actions: DiaryActions;
	open: boolean;
	onOpen: () => void;
	onClose: () => void;
}) {
	const i18n = useI18n();
	const { m, t, lang } = i18n;
	const texts = m.consumptionDiary;
	const { diary, today } = actions;
	const note = diary.notes.get(day)?.data;
	const [saved, setSaved] = useState(false);
	const written = Boolean(note?.rating || note?.plan);

	if (!open) {
		return (
			<div className="bt-daysummary">
				{written ? (
					<button
						type="button"
						className="bt-cdentry__text bt-daysummary__text"
						aria-label={t(texts.week.entryLabel, { entry: texts.day.summary, action: texts.day.editTitle })}
						onClick={onOpen}
					>
						{[note?.rating, note?.plan].filter(Boolean).join(' / ')}
					</button>
				) : (
					<IconButton
						icon="add"
						className="bt-addbtn"
						label={t(texts.day.addLabel, { area: texts.day.summary })}
						tooltip={texts.day.add}
						onClick={onOpen}
					/>
				)}
				{saved && (
					<span className="bt-muted bt-small" role="status">
						{texts.day.saved}
					</span>
				)}
			</div>
		);
	}
	const areas = diary.chosen.map((id) => areaIn(diary, id));
	const subjects = [...new Set(areas.map((area) => areaTexts(area, i18n).ratingSubject))];
	const onlyBehaviour = areas.length > 0 && areas.every((area) => area.kind === 'behaviour');
	const isToday = day === today;
	const without = areas
		.filter((area) => consumedOn(diary, day, area.id) === false)
		.map((area) => (isToday ? areaTexts(area, i18n).noIntro : areaTexts(area, i18n).pastNoIntro));
	return (
		<SummaryForm
			day={day}
			intro={without}
			initial={note ?? {}}
			ratingLabel={
				subjects.length === 0
					? isToday
						? texts.day.ratingQuestion
						: texts.day.pastRatingQuestion
					: t(isToday ? texts.day.ratingAbout : texts.day.pastRatingAbout, {
							subject: new Intl.ListFormat(lang, { type: 'conjunction' }).format(subjects)
						})
			}
			ratingHint={onlyBehaviour ? texts.day.behaviourRatingHint : texts.day.ratingHint}
			planHint={onlyBehaviour ? texts.day.behaviourPlanHint : texts.day.planHint}
			onSave={(next) => {
				actions.saveNote(day, next);
				setSaved(true);
				onClose();
			}}
			onClose={onClose}
		/>
	);
}

function SummaryForm({
	day,
	intro,
	initial,
	ratingLabel,
	ratingHint,
	planHint,
	onSave,
	onClose
}: {
	day: string;
	intro: string[];
	initial: { rating?: string; plan?: string };
	ratingLabel: string;
	ratingHint: ReactNode;
	planHint: ReactNode;
	onSave: (note: { rating?: string; plan?: string }) => void;
	onClose: () => void;
}) {
	const { m } = useI18n();
	const texts = m.consumptionDiary;
	const [rating, setRating] = useState(initial.rating ?? '');
	const [plan, setPlan] = useState(initial.plan ?? '');
	const ref = useFocusFirst<HTMLDivElement>();
	return (
		<div ref={ref} className="bt-stack bt-stack--tight bt-inlineform" onKeyDown={closeOnEscape(onClose)}>
			{intro.map((text) => (
				<p key={text} className="bt-small">
					{text}
				</p>
			))}
			<LabelledTextarea
				id={`consumption-rating-${day}`}
				label={ratingLabel}
				hint={ratingHint}
				value={rating}
				maxLength={MAX_TEXT_LENGTH}
				onChange={setRating}
			/>
			<LabelledTextarea
				id={`consumption-plan-${day}`}
				label={texts.day.planQuestion}
				hint={planHint}
				value={plan}
				maxLength={MAX_TEXT_LENGTH}
				onChange={setPlan}
			/>
			<div className="bt-row">
				<Button
					onClick={() =>
						onSave({
							...(rating.trim() ? { rating: rating.trim() } : {}),
							...(plan.trim() ? { plan: plan.trim() } : {})
						})
					}
				>
					{texts.day.save}
				</Button>
				<Button variant="secondary" onClick={onClose}>
					{texts.day.cancel}
				</Button>
			</div>
		</div>
	);
}
