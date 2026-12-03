import { useState } from 'react';
import type { Entry } from '../../../../shared/api.ts';
import {
	addDays,
	formatDayLong,
	formatDayShort,
	formatWeek,
	localToday,
	weekDays,
	weekStart
} from '../../../../shared/days.ts';
import {
	areaIn,
	areaTexts,
	consumedOn,
	daysOf,
	daySum,
	diaryOf,
	phasesOn,
	type DiaryData
} from '../../../../shared/tools/consumption-diary.ts';
import { PlannedActivities } from '../../core/PlannedActivities.tsx';
import { useI18n } from '../../host.ts';
import { Pill, useReveal, WeekNav } from '../../ui.tsx';
import type { CounsellorViewProps } from '../types.ts';
import { History } from './History.tsx';
import { PhaseSnippet } from './parts.tsx';

const entriesOn = (diary: DiaryData, day: string): Entry[] => [
	...diary.phases.filter((phase) => phase.day === day),
	...[...diary.summaries.values()].filter((summary) => summary.day === day),
	...[...diary.notes.values()].filter((note) => note.day === day)
];

/**
 * Read only (section 2.2, counsellors): a week of day tiles with the sums per area and the details
 * of a chosen day, and the "Verlauf" with its PDF.
 */
export function ConsumptionCounsellor({ entries, linked, isNew, download }: CounsellorViewProps) {
	const i18n = useI18n();
	const { m, t, lang } = i18n;
	const texts = m.consumptionDiary;
	const diary = diaryOf(entries);
	const today = localToday();
	const days = daysOf(diary);
	const [tab, setTab] = useState<'week' | 'history'>('week');
	const [monday, setMonday] = useState(() => weekStart(days[days.length - 1] ?? today));
	const [selected, setSelected] = useState<string | null>(null);

	if (diary.topics.length === 0) {
		return <p className="bt-muted">{texts.counsellor.noEntries}</p>;
	}

	return (
		<div className="bt-stack">
			<p className="bt-muted bt-small">
				{t(texts.counsellor.topics, {
					topics: (diary.chosen.length ? diary.chosen : diary.topics)
						.map((id) => areaTexts(areaIn(diary, id), i18n).label)
						.join(', ')
				})}
			</p>
			<nav className="bt-navtabs" aria-label={texts.counsellor.tabs}>
				{(['week', 'history'] as const).map((name) => (
					<button
						key={name}
						type="button"
						className="bt-navtab"
						aria-current={tab === name ? 'page' : undefined}
						onClick={() => setTab(name)}
					>
						{texts.counsellor[name]}
					</button>
				))}
			</nav>
			{tab === 'history' ? (
				<History diary={diary} today={today} download={download} />
			) : (
				<>
					<WeekNav
						label={formatWeek(monday, lang)}
						onPrevious={() => {
							setMonday(addDays(monday, -7));
							setSelected(null);
						}}
						onNext={() => {
							setMonday(addDays(monday, 7));
							setSelected(null);
						}}
						nextDisabled={addDays(monday, 7) > today}
					/>
					<div className="bt-daytiles">
						{weekDays(monday).map((day) => {
							const fresh = entriesOn(diary, day).some(isNew);
							const answered = diary.topics.filter((id) => consumedOn(diary, day, id) !== null);
							const note = diary.notes.get(day)?.data;
							const empty = answered.length === 0 && !note?.rating && !note?.plan;
							return (
								<button
									key={day}
									type="button"
									className={`bt-daytile${empty ? ' bt-daytile--empty' : ''}${fresh ? ' bt-daytile--new' : ''}`}
									aria-pressed={selected === day}
									disabled={empty}
									onClick={() => setSelected(selected === day ? null : day)}
								>
									<span className="bt-row bt-row--between">
										<strong>{formatDayShort(day, lang)}</strong>
										{fresh && <Pill tone="new">{texts.counsellor.new}</Pill>}
									</span>
									{empty ? (
										<span className="bt-muted bt-small">{texts.counsellor.noDayEntries}</span>
									) : (
										diary.topics.map((id) => {
											const area = areaIn(diary, id);
											const consumed = consumedOn(diary, day, id);
											return (
												<span key={id} className="bt-small">
													<strong>
														{t(texts.counsellor.tileTopic, { topic: areaTexts(area, i18n).label })}
													</strong>{' '}
													{consumed === null ? (
														<span className="bt-muted">{texts.counsellor.notAnswered}</span>
													) : consumed ? (
														daySum(
															area,
															phasesOn(diary, day, id).map((phase) => phase.data),
															i18n
														)
													) : (
														<span className="bt-none bt-none--inline">{texts.week.noneMark}</span>
													)}
												</span>
											);
										})
									)}
								</button>
							);
						})}
					</div>
					{selected && <DayDetails diary={diary} day={selected} isNew={isNew} />}
					<PlannedActivities linked={linked} monday={monday} />
				</>
			)}
		</div>
	);
}

function DayDetails({
	diary,
	day,
	isNew
}: {
	diary: DiaryData;
	day: string;
	isNew: (entry: Entry) => boolean;
}) {
	const i18n = useI18n();
	const { m, t, lang } = i18n;
	const texts = m.consumptionDiary;
	const ref = useReveal<HTMLElement>(day);
	const note = diary.notes.get(day);
	return (
		<section
			ref={ref}
			tabIndex={-1}
			className="bt-entry bt-stack"
			aria-label={t(texts.counsellor.entriesOf, { day: formatDayLong(day, lang) })}
		>
			<h3 className="bt-title">{formatDayLong(day, lang)}</h3>
			{diary.topics.map((id) => {
				const consumed = consumedOn(diary, day, id);
				if (consumed === null) {
					return null;
				}
				const area = areaIn(diary, id);
				const text = areaTexts(area, i18n);
				const phases = phasesOn(diary, day, id);
				return (
					<div key={id} className="bt-answer">
						<strong>
							{t(consumed ? texts.counsellor.answerYes : texts.counsellor.answerNo, { topic: text.label })}
						</strong>
						{!consumed && <p className="bt-none">{text.none}</p>}
						{phases.map((phase) => (
							<div key={phase.id} className="bt-stack bt-stack--tight" style={{ paddingLeft: 12 }}>
								<div
									className="bt-row bt-row--between"
									style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}
								>
									<PhaseSnippet phase={phase} area={area} />
									{isNew(phase) && <Pill tone="new">{texts.counsellor.new}</Pill>}
								</div>
								<dl className="bt-details">
									{phase.data.topic === 'media' && phase.data.device && (
										<>
											<dt>{texts.counsellor.device}</dt>
											<dd>{phase.data.device}</dd>
										</>
									)}
									<dt>{texts.counsellor.context}</dt>
									<dd>{phase.data.context ?? '–'}</dd>
									<dt>{texts.counsellor.trigger}</dt>
									<dd>{phase.data.trigger ?? '–'}</dd>
								</dl>
							</div>
						))}
					</div>
				);
			})}
			{note && (note.data.rating || note.data.plan) && (
				<div className="bt-answer">
					<strong>{texts.day.summary}</strong>
					<dl className="bt-details">
						<dt>{texts.counsellor.rating}</dt>
						<dd className="bt-pre">{note.data.rating ?? '–'}</dd>
						<dt>{texts.counsellor.plan}</dt>
						<dd className="bt-pre">{note.data.plan ?? '–'}</dd>
					</dl>
					{isNew(note) && (
						<div>
							<Pill tone="new">{texts.counsellor.summaryNew}</Pill>
						</div>
					)}
				</div>
			)}
		</section>
	);
}
