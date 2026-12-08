import { Button } from '@oriso/web-kit';
import { useEffect, useRef, useState, type ReactNode } from 'react';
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
import { DangerButton, Icon, IconButton, LabelledTextarea } from '../../ui.tsx';
import type { DiaryActions } from './ConsumptionClient.tsx';
import { closeOnEscape, useFocusFirst } from './parts.tsx';
import { PhaseForm } from './PhaseForm.tsx';

/** What is open for input in the week: an entry form, a confirmation or the day's summary. */
export type Edit =
	| { kind: 'phase'; day: string; area: AreaId; id?: string }
	| { kind: 'delete'; day: string; area: AreaId; id: string }
	| { kind: 'askNo'; day: string; area: AreaId }
	| { kind: 'summary'; day: string };

function AddButton({ area, active, onClick }: { area: Area; active: boolean; onClick: () => void }) {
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

/**
 * Below an area of the open day: "+" once answered "ja"; the area's no-use sentence once answered
 * "nein"; "Noch keine Angabe" and a "+" that answers "ja" when the day is still open.
 */
export function AreaAdd({
	area,
	consumed,
	active,
	onAdd,
	onAnswerYes
}: {
	area: Area;
	consumed: boolean | null;
	active: boolean;
	onAdd: () => void;
	onAnswerYes: () => void;
}) {
	const i18n = useI18n();
	if (consumed === false) {
		return <span className="bt-muted bt-small bt-areaadd">{areaTexts(area, i18n).none}</span>;
	}
	const button = <AddButton area={area} active={active} onClick={consumed ? onAdd : onAnswerYes} />;
	return consumed ? (
		button
	) : (
		<span className="bt-areaadd">
			<span className="bt-muted bt-small">{i18n.m.consumptionDiary.week.notAnswered}</span>
			{button}
		</span>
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

/**
 * "Resümee des Tages" as its own block below the day's entries: a button to write it, or what was
 * written with a pencil to edit; opened, the two questions with save.
 */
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
	const ref = useRef<HTMLDivElement>(null);
	const wasOpen = useRef(open);
	useEffect(() => {
		const focusLost = !document.activeElement || document.activeElement === document.body;
		if (wasOpen.current && !open && focusLost) {
			ref.current?.querySelector<HTMLElement>('[data-summary-open]')?.focus();
		}
		wasOpen.current = open;
	}, [open]);

	if (!open) {
		return (
			<div ref={ref} className="bt-daysummary">
				{note?.rating || note?.plan ? (
					<WrittenSummary
						rating={note.rating}
						plan={note.plan}
						editLabel={t(texts.week.entryLabel, { entry: texts.day.summary, action: texts.day.editTitle })}
						onOpen={onOpen}
					/>
				) : (
					<button type="button" className="bt-daysummary__write" data-summary-open onClick={onOpen}>
						<Icon name="edit" />
						{texts.day.write}
					</button>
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

const LONG_SUMMARY = 120;

function WrittenSummary({
	rating,
	plan,
	editLabel,
	onOpen
}: {
	rating?: string;
	plan?: string;
	editLabel: string;
	onOpen: () => void;
}) {
	const texts = useI18n().m.consumptionDiary.day;
	const [expanded, setExpanded] = useState(false);
	const parts = [
		[texts.ratingShort, rating],
		[texts.planShort, plan]
	].filter((part): part is [string, string] => Boolean(part[1]));
	const long = parts.some(([, text]) => text.length > LONG_SUMMARY || text.includes('\n'));
	return (
		<div className="bt-daysummary__written">
			<div className="bt-daysummary__head">
				<strong>{texts.summary}</strong>
				<IconButton
					icon="edit"
					className="bt-iconbtn--small"
					label={editLabel}
					tooltip={texts.editTitle}
					data-summary-open
					onClick={onOpen}
				/>
			</div>
			{parts.map(([label, text]) => (
				<p
					key={label}
					className={`bt-daysummary__text${long && !expanded ? ' bt-daysummary__text--clamped' : ''}`}
				>
					<span className="bt-daysummary__label">{label}: </span>
					{text}
				</p>
			))}
			{long && (
				<button
					type="button"
					className="bt-linkbtn bt-small"
					aria-expanded={expanded}
					onClick={() => setExpanded(!expanded)}
				>
					{expanded ? texts.showLess : texts.showMore}
				</button>
			)}
		</div>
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
