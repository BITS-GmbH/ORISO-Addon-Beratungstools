import { Button } from '@oriso/web-kit';
import { useState } from 'react';
import { formatDayLong } from '../../../../shared/days.ts';
import {
	areaIn,
	areaTexts,
	consumedOn,
	MAX_TEXT_LENGTH,
	phasesOn,
	type Area,
	type AreaId
} from '../../../../shared/tools/consumption-diary.ts';
import { useI18n } from '../../host.ts';
import { DangerButton, Icon, IconButton, LabelledTextarea, useReveal } from '../../ui.tsx';
import type { DiaryActions } from './ConsumptionClient.tsx';
import { PhaseSnippet, YesNo } from './parts.tsx';
import { PhaseForm } from './PhaseForm.tsx';

/**
 * The day view below a date of "Meine Woche": per area the yes/no answer and its entries with
 * "Hinzufügen", edit and delete, then the "Resümee des Tages" of the whole day.
 */
export function DayPanel({
	id,
	day,
	actions,
	askNo,
	onAskNo,
	onChoose
}: {
	id: string;
	day: string;
	actions: DiaryActions;
	/** The area whose "nein" waits for the confirmation to delete its entries. */
	askNo: AreaId | null;
	onAskNo: (area: AreaId | null) => void;
	onChoose: (area: AreaId, consumed: boolean) => void;
}) {
	const i18n = useI18n();
	const { m, t, lang } = i18n;
	const texts = m.consumptionDiary;
	const { diary, today } = actions;
	const areas = diary.chosen.map((areaId) => areaIn(diary, areaId));
	const subjects = [...new Set(areas.map((area) => areaTexts(area, i18n).ratingSubject))];
	const onlyBehaviour = areas.length > 0 && areas.every((area) => area.kind === 'behaviour');
	const ref = useReveal<HTMLElement>(day);
	const note = diary.notes.get(day)?.data;
	const [rating, setRating] = useState(note?.rating ?? '');
	const [plan, setPlan] = useState(note?.plan ?? '');
	const [saved, setSaved] = useState(false);
	const isToday = day === today;

	return (
		<section
			ref={ref}
			id={id}
			tabIndex={-1}
			className="bt-daypanel bt-stack"
			aria-label={t(texts.counsellor.entriesOf, { day: formatDayLong(day, lang) })}
		>
			<h4 className="bt-title">{formatDayLong(day, lang)}</h4>
			{diary.chosen.map((areaId) => (
				<AreaDay
					key={areaId}
					area={areaIn(diary, areaId)}
					day={day}
					actions={actions}
					askNo={askNo === areaId}
					onAskNo={(ask) => onAskNo(ask ? areaId : null)}
					onChoose={(value) => onChoose(areaId, value)}
				/>
			))}
			<div className="bt-stack bt-daypanel__summary">
				<p className="bt-overline">{texts.day.summary}</p>
				<LabelledTextarea
					id={`consumption-rating-${day}`}
					label={
						subjects.length === 0
							? isToday
								? texts.day.ratingQuestion
								: texts.day.pastRatingQuestion
							: t(isToday ? texts.day.ratingAbout : texts.day.pastRatingAbout, {
									subject: new Intl.ListFormat(lang, { type: 'conjunction' }).format(subjects)
								})
					}
					hint={onlyBehaviour ? texts.day.behaviourRatingHint : texts.day.ratingHint}
					value={rating}
					maxLength={MAX_TEXT_LENGTH}
					onChange={(value) => {
						setRating(value);
						setSaved(false);
					}}
				/>
				<LabelledTextarea
					id={`consumption-plan-${day}`}
					label={texts.day.planQuestion}
					hint={onlyBehaviour ? texts.day.behaviourPlanHint : texts.day.planHint}
					value={plan}
					maxLength={MAX_TEXT_LENGTH}
					onChange={(value) => {
						setPlan(value);
						setSaved(false);
					}}
				/>
				<div className="bt-row">
					<Button
						onClick={() => {
							actions.saveNote(day, {
								...(rating.trim() ? { rating: rating.trim() } : {}),
								...(plan.trim() ? { plan: plan.trim() } : {})
							});
							setSaved(true);
						}}
					>
						{texts.day.save}
					</Button>
					{saved && (
						<span className="bt-muted bt-small" role="status">
							{texts.day.saved}
						</span>
					)}
				</div>
			</div>
		</section>
	);
}

function AreaDay({
	area,
	day,
	actions,
	askNo,
	onAskNo,
	onChoose
}: {
	area: Area;
	day: string;
	actions: DiaryActions;
	askNo: boolean;
	onAskNo: (ask: boolean) => void;
	onChoose: (consumed: boolean) => void;
}) {
	const i18n = useI18n();
	const texts = i18n.m.consumptionDiary;
	const text = areaTexts(area, i18n);
	const { diary, today, store } = actions;
	const consumed = consumedOn(diary, day, area.id);
	const phases = phasesOn(diary, day, area.id);
	const [info, setInfo] = useState(false);
	const [editing, setEditing] = useState<{ id?: string } | null>(null);
	const [deleting, setDeleting] = useState<string | null>(null);
	const question = day === today ? text.dayQuestion : text.pastDayQuestion;

	return (
		<div className="bt-dayarea bt-stack bt-stack--tight">
			<div className="bt-dayarea__head">
				<strong className="bt-dayarea__name">{text.label}</strong>
				<IconButton
					icon="info"
					label={i18n.t(texts.day.infoLabel, { area: text.label })}
					tooltip={texts.day.more}
					aria-expanded={info}
					onClick={() => setInfo(!info)}
				/>
			</div>
			<div className="bt-dayarea__question">
				<span>{question}</span>
				<YesNo
					label={question}
					value={consumed}
					onChange={(value) => {
						if (!value && phases.length > 0) {
							onAskNo(true);
							return;
						}
						onChoose(value);
					}}
				/>
			</div>
			{consumed !== null && (
				<p className="bt-dayarea__intro">
					{consumed ? text.yesIntro : day === today ? text.noIntro : text.pastNoIntro}
				</p>
			)}
			{info && <p className="bt-muted bt-small">{consumed === false ? text.noMore : text.yesMore}</p>}
			{askNo && phases.length > 0 && (
				<div className="bt-confirm" role="alertdialog" aria-label={texts.day.deleteAll}>
					<span style={{ flex: 1 }}>{text.deleteAllQuestion}</span>
					<DangerButton
						onClick={() => {
							onAskNo(false);
							void actions.deletePhases(day, area.id);
						}}
					>
						{texts.day.deleteAll}
					</DangerButton>
					<Button variant="secondary" onClick={() => onAskNo(false)}>
						{texts.day.cancel}
					</Button>
				</div>
			)}
			{consumed === false ? (
				<p className="bt-none">
					<Icon name="check" />
					{text.none}
				</p>
			) : (
				<>
					{consumed === null && <p className="bt-muted bt-small">{texts.day.notAnswered}</p>}
					{consumed === true && phases.length === 0 && !editing && (
						<p className="bt-muted bt-small">{texts.day.noPhase}</p>
					)}
					{phases.length > 0 && (
						<ul className="bt-list">
							{phases.map((phase) =>
								editing?.id === phase.id ? (
									<li key={phase.id}>
										<PhaseForm
											area={area}
											day={day}
											id={phase.id}
											actions={actions}
											onClose={() => setEditing(null)}
										/>
									</li>
								) : (
									<li key={phase.id} className="bt-item">
										{deleting === phase.id ? (
											<div className="bt-row" style={{ flex: 1 }}>
												<span style={{ flex: 1 }}>{text.deletePhaseQuestion}</span>
												<DangerButton
													onClick={() => {
														setDeleting(null);
														void store.remove(phase.id);
													}}
												>
													{texts.day.delete}
												</DangerButton>
												<Button variant="secondary" onClick={() => setDeleting(null)}>
													{texts.day.cancel}
												</Button>
											</div>
										) : (
											<>
												<PhaseSnippet phase={phase} area={area} />
												<IconButton
													icon="edit"
													label={text.editPhase}
													tooltip={texts.day.editTitle}
													onClick={() => setEditing({ id: phase.id })}
												/>
												<IconButton
													icon="delete"
													label={text.deletePhase}
													tooltip={texts.day.deleteTitle}
													onClick={() => setDeleting(phase.id)}
												/>
											</>
										)}
									</li>
								)
							)}
						</ul>
					)}
					{editing && !editing.id ? (
						<PhaseForm area={area} day={day} actions={actions} onClose={() => setEditing(null)} />
					) : (
						<div>
							<button
								type="button"
								className="bt-tonalbtn"
								aria-label={i18n.t(texts.day.addLabel, { area: text.label })}
								onClick={() => setEditing({})}
							>
								<Icon name="add" />
								{texts.day.add}
							</button>
						</div>
					)}
				</>
			)}
		</div>
	);
}
