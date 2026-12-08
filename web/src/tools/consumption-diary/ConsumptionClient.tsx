import { Card } from '@oriso/web-kit';
import { useState } from 'react';
import { localToday, weekStart } from '../../../../shared/days.ts';
import {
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
import { ToolIntro } from '../../core/ToolIntro.tsx';
import { useI18n } from '../../host.ts';
import type { ClientViewProps } from '../types.ts';
import { AreaSettings } from './AreaSettings.tsx';
import { History } from './History.tsx';
import { Week } from './Week.tsx';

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
 * The consumption diary (section 2.2): "Meine Woche" with the entries of a day below its row, the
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
