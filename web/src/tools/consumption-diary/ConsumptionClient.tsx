import { Card, Headline } from '@oriso/web-kit';
import { Fragment, useState } from 'react';
import {
	addDays,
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
	DAY_NOTE_KIND,
	diaryOf,
	phasesOn,
	SUMMARY_KIND,
	summaryKey,
	TOPICS_KEY,
	TOPICS_KIND,
	type AreaId,
	type DayNote,
	type DiaryData,
	type Topics
} from '../../../../shared/tools/consumption-diary.ts';
import { PlannedActivities } from '../../core/PlannedActivities.tsx';
import { ToolIntro } from '../../core/ToolIntro.tsx';
import { useI18n } from '../../host.ts';
import { Icon, WeekNav } from '../../ui.tsx';
import type { ClientViewProps } from '../types.ts';
import { AreaSettings } from './AreaSettings.tsx';
import { DayPanel } from './DayPanel.tsx';
import { History } from './History.tsx';
import { YesNo } from './parts.tsx';

type Tab = 'week' | 'history' | 'settings';

export interface DiaryActions {
	diary: DiaryData;
	store: ClientViewProps['store'];
	today: string;
	answer(day: string, area: AreaId, consumed: boolean): void;
	/** "Nein" on a day with entries: deletes them, then answers no. */
	deletePhases(day: string, area: AreaId): Promise<void>;
	saveNote(day: string, note: DayNote): void;
}

/**
 * The consumption diary (section 2.2): "Meine Woche" with the day view below a date, the
 * "Verlauf" as chart and the settings with own areas.
 */
export function ConsumptionClient({ tool, entries, store, openTool, download }: ClientViewProps) {
	const { m } = useI18n();
	const texts = m.consumptionDiary;
	const diary = diaryOf(entries);
	const today = localToday();
	const [tab, setTab] = useState<Tab>(() => (diary.chosen.length ? 'week' : 'settings'));
	const [monday, setMonday] = useState(() => weekStart(today));
	const [openDay, setOpenDay] = useState<string | null>(null);

	const actions: DiaryActions = {
		diary,
		store,
		today,
		answer(day, area, consumed) {
			void store.putKeyed(SUMMARY_KIND, summaryKey(day, area), { topic: area, consumed }, day);
		},
		async deletePhases(day, area) {
			for (const phase of phasesOn(diary, day, area)) {
				await store.remove(phase.id);
			}
			actions.answer(day, area, false);
		},
		saveNote(day, note) {
			void store.putKeyed(DAY_NOTE_KIND, day, note, day);
		}
	};

	const saveTopics = (topics: Topics) => void store.putKeyed(TOPICS_KIND, TOPICS_KEY, topics);
	const firstUse = diary.chosen.length === 0;
	return (
		<div className="bt-stack">
			<ToolIntro />
			{!firstUse && (
				<nav className="bt-navtabs" aria-label={texts.nav.label}>
					{(['week', 'history', 'settings'] as const).map((name) => (
						<button
							key={name}
							type="button"
							className="bt-navtab"
							aria-current={tab === name ? 'page' : undefined}
							onClick={() => setTab(name)}
						>
							{texts.nav[name]}
						</button>
					))}
				</nav>
			)}
			{tab === 'settings' || firstUse ? (
				<AreaSettings
					diary={diary}
					onChange={saveTopics}
					onStart={(topics) => {
						saveTopics(topics);
						setTab('week');
					}}
				/>
			) : tab === 'history' ? (
				<Card>
					<History diary={diary} today={today} download={download} />
				</Card>
			) : (
				<Week
					actions={actions}
					monday={monday}
					onWeek={(next) => {
						setMonday(next);
						setOpenDay(null);
					}}
					openDay={openDay}
					onOpenDay={setOpenDay}
					linked={tool.linked ?? {}}
					onPlan={openTool && (() => openTool('active'))}
				/>
			)}
		</div>
	);
}

function Week({
	actions,
	monday,
	onWeek,
	openDay,
	onOpenDay,
	linked,
	onPlan
}: {
	actions: DiaryActions;
	monday: string;
	onWeek: (monday: string) => void;
	openDay: string | null;
	onOpenDay: (day: string | null) => void;
	linked: NonNullable<ClientViewProps['tool']['linked']>;
	onPlan?: () => void;
}) {
	const i18n = useI18n();
	const { m, t, lang } = i18n;
	const texts = m.consumptionDiary;
	const { diary, today } = actions;
	const areas = diary.chosen.map((id) => areaIn(diary, id));
	const [askNo, setAskNo] = useState<{ day: string; area: AreaId } | null>(null);

	const choose = (day: string, area: AreaId, consumed: boolean) => {
		if (!consumed && phasesOn(diary, day, area).length > 0) {
			setAskNo({ day, area });
			onOpenDay(day);
			return;
		}
		if (consumedOn(diary, day, area) !== consumed) {
			actions.answer(day, area, consumed);
		}
	};

	return (
		<Card>
			<div className="bt-stack">
				<Headline level={3}>{texts.week.title}</Headline>
				<WeekNav
					label={formatWeek(monday, lang)}
					onPrevious={() => onWeek(addDays(monday, -7))}
					onNext={() => onWeek(addDays(monday, 7))}
					nextDisabled={addDays(monday, 7) > today}
				/>
				<div className="bt-week" style={{ ['--bt-cols' as string]: areas.length }}>
					<div className="bt-week__row bt-week__row--head" aria-hidden>
						<span />
						{areas.map((area) => (
							<span key={area.id}>{areaTexts(area, i18n).weekQuestion}</span>
						))}
					</div>
					{weekDays(monday).map((day) => {
						const open = openDay === day;
						const future = day > today;
						return (
							<Fragment key={day}>
								<div className={`bt-week__row${open ? ' is-open' : ''}`}>
									<button
										type="button"
										className={`bt-week__day bt-week__daybtn${day === today ? ' is-today' : ''}`}
										aria-expanded={open}
										aria-controls={`bt-day-${day}`}
										aria-label={t(texts.week.openDay, { day: formatDayShort(day, lang) })}
										disabled={future}
										onClick={() => onOpenDay(open ? null : day)}
									>
										{formatDayShort(day, lang)}
										{!future && <Icon name="expand" />}
									</button>
									{areas.map((area) => {
										const text = areaTexts(area, i18n);
										const consumed = consumedOn(diary, day, area.id);
										return (
											<div
												key={area.id}
												className={`bt-week__cell${consumed === null && !future ? ' is-empty' : ''}`}
											>
												<span className="bt-week__topic">{text.weekQuestion}</span>
												<YesNo
													label={t(texts.week.cell, {
														day: formatDayShort(day, lang),
														question: text.weekQuestion
													})}
													value={consumed}
													disabled={future}
													onChange={(value) => choose(day, area.id, value)}
												/>
											</div>
										);
									})}
								</div>
								{open && (
									<DayPanel
										key={day}
										id={`bt-day-${day}`}
										day={day}
										actions={actions}
										askNo={askNo?.day === day ? askNo.area : null}
										onAskNo={(area) => setAskNo(area ? { day, area } : null)}
										onChoose={(area, value) => choose(day, area, value)}
									/>
								)}
							</Fragment>
						);
					})}
				</div>
				<PlannedActivities linked={linked} monday={monday} onPlan={onPlan} />
			</div>
		</Card>
	);
}
