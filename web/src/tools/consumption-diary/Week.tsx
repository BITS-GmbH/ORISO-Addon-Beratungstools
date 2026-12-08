import { Card, Headline } from '@oriso/web-kit';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Entry } from '../../../../shared/api.ts';
import { addDays, formatDayLong, formatDayShort, formatWeek, weekDays } from '../../../../shared/days.ts';
import {
	areaIn,
	areaTexts,
	consumedOn,
	phasesOn,
	timeRange,
	type Area,
	type AreaId,
	type Phase
} from '../../../../shared/tools/consumption-diary.ts';
import { PlannedActivities } from '../../core/PlannedActivities.tsx';
import { useI18n } from '../../host.ts';
import { Icon, WeekNav } from '../../ui.tsx';
import type { ClientViewProps } from '../types.ts';
import type { DiaryActions } from './ConsumptionClient.tsx';
import { AreaAdd, DaySummary, EditPanel, EntryLine, type Edit } from './DayParts.tsx';
import { YesNo } from './parts.tsx';

const NARROW = 600;

/** The width of the element behind `ref`, 0 until measured. */
const useWidth = <T extends HTMLElement>() => {
	const ref = useRef<T>(null);
	const [width, setWidth] = useState(0);
	useLayoutEffect(() => {
		const element = ref.current;
		if (!element) {
			return;
		}
		setWidth(element.getBoundingClientRect().width);
		if (typeof ResizeObserver === 'undefined') {
			return;
		}
		const observer = new ResizeObserver(([entry]) => entry && setWidth(entry.contentRect.width));
		observer.observe(element);
		return () => observer.disconnect();
	}, []);
	return [ref, width] as const;
};

interface Slot {
	key: string;
	label: string;
	phases: Array<Entry<Phase>>;
}

const slotKey = ({ start, end }: Phase) => (start || end ? `${start || end}-${end ?? ''}` : '');

/** The day's entries of all areas by time, entries without a time last. */
const slotsOf = (phases: Array<Entry<Phase>>, noTime: string, label: (phase: Phase) => string): Slot[] => {
	const slots = new Map<string, Slot>();
	for (const phase of phases) {
		const key = slotKey(phase.data);
		const slot = slots.get(key) ?? { key, label: key ? label(phase.data) : noTime, phases: [] };
		slot.phases.push(phase);
		slots.set(key, slot);
	}
	return [...slots.values()].sort((a, b) =>
		!a.key || !b.key ? (a.key ? -1 : b.key ? 1 : 0) : a.key.localeCompare(b.key)
	);
};

/**
 * "Meine Woche": per day and area "nein / ja"; a day opens below its row with the entries by time
 * in the area's column, "+" or the area's answer per area and the "Resümee des Tages" as a block of its own. "ja" opens
 * the input right away.
 * Narrow containers show the days stacked with the entries grouped per area.
 */
export function Week({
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
	const { m, lang } = useI18n();
	const texts = m.consumptionDiary;
	const { diary, today } = actions;
	const [edit, setEdit] = useState<Edit | null>(null);
	const returnFocus = useRef<HTMLElement | null>(null);
	const [ref, width] = useWidth<HTMLDivElement>();
	const narrow = width > 0 && width < NARROW;

	const start = (next: Edit) => {
		returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		onOpenDay(next.day);
		setEdit(next);
	};
	const close = () => {
		setEdit(null);
		const target = returnFocus.current;
		returnFocus.current = null;
		if (target?.isConnected) {
			target.focus();
		}
	};
	const toggleDay = (day: string) => {
		setEdit(null);
		onOpenDay(openDay === day ? null : day);
	};

	const choose = (day: string, area: AreaId, consumed: boolean) => {
		if (consumed) {
			if (consumedOn(diary, day, area) !== true) {
				actions.answer(day, area, true);
			}
			start({ kind: 'phase', day, area });
			return;
		}
		if (phasesOn(diary, day, area).length > 0) {
			start({ kind: 'askNo', day, area });
			return;
		}
		if (consumedOn(diary, day, area) !== false) {
			actions.answer(day, area, false);
		}
		if (edit && edit.day === day && 'area' in edit && edit.area === area) {
			setEdit(null);
		}
	};

	const props: DaysProps = {
		actions,
		monday,
		openDay,
		edit,
		onToggleDay: toggleDay,
		onChoose: choose,
		onEdit: start,
		onClose: close
	};
	return (
		<Card>
			<div className="bt-stack" ref={ref}>
				<Headline level={3}>{texts.week.title}</Headline>
				<WeekNav
					label={formatWeek(monday, lang)}
					onPrevious={() => onWeek(addDays(monday, -7))}
					onNext={() => onWeek(addDays(monday, 7))}
					nextDisabled={addDays(monday, 7) > today}
				/>
				{narrow ? <WeekList {...props} /> : <WeekTable {...props} />}
				<PlannedActivities linked={linked} monday={monday} onPlan={onPlan} />
			</div>
		</Card>
	);
}

interface DaysProps {
	actions: DiaryActions;
	monday: string;
	openDay: string | null;
	edit: Edit | null;
	onToggleDay: (day: string) => void;
	onChoose: (day: string, area: AreaId, consumed: boolean) => void;
	onEdit: (edit: Edit) => void;
	onClose: () => void;
}

function DayButton({
	day,
	open,
	future,
	onToggle
}: {
	day: string;
	open: boolean;
	future: boolean;
	onToggle: () => void;
}) {
	const { m, t, lang } = useI18n();
	return (
		<button
			type="button"
			className="bt-daybtn"
			aria-expanded={open}
			aria-label={t(m.consumptionDiary.week.openDay, { day: formatDayShort(day, lang) })}
			disabled={future}
			onClick={onToggle}
		>
			{formatDayShort(day, lang)}
			{!future && <Icon name="expand" />}
		</button>
	);
}

function Answer({
	actions,
	area,
	day,
	onChoose
}: {
	actions: DiaryActions;
	area: Area;
	day: string;
	onChoose: DaysProps['onChoose'];
}) {
	const i18n = useI18n();
	const consumed = consumedOn(actions.diary, day, area.id);
	const texts = areaTexts(area, i18n);
	const cell = i18n.t(i18n.m.consumptionDiary.week.cell, {
		area: texts.label,
		day: formatDayShort(day, i18n.lang)
	});
	const question = day === actions.today ? texts.dayQuestion : texts.pastDayQuestion;
	return (
		<YesNo
			label={area.kind === 'behaviour' ? `${question} ${cell}` : cell}
			value={consumed}
			empty={consumed === null && day <= actions.today}
			disabled={day > actions.today}
			onChange={(value) => onChoose(day, area.id, value)}
		/>
	);
}

function WeekTable({ actions, monday, openDay, edit, onToggleDay, onChoose, onEdit, onClose }: DaysProps) {
	const i18n = useI18n();
	const { m, t, lang } = i18n;
	const texts = m.consumptionDiary;
	const { diary, today } = actions;
	const areas = diary.chosen.map((id) => areaIn(diary, id));
	const columns = areas.length + 1;

	return (
		<table className="bt-weektable">
			<caption className="bt-visually-hidden">
				{texts.week.title}, {formatWeek(monday, lang)}
			</caption>
			<thead>
				<tr>
					<th scope="col">
						<span className="bt-visually-hidden">{texts.week.day}</span>
					</th>
					{areas.map((area) => (
						<th
							key={area.id}
							scope="col"
							title={area.kind === 'behaviour' ? areaTexts(area, i18n).dayQuestion : undefined}
						>
							{areaTexts(area, i18n).weekQuestion}
						</th>
					))}
				</tr>
			</thead>
			{weekDays(monday).map((day) => {
				const open = openDay === day;
				const future = day > today;
				const dayEdit = edit?.day === day ? edit : null;
				const phases = diary.phases.filter(
					(phase) => phase.day === day && diary.chosen.includes(phase.data.topic)
				);
				const slots = slotsOf(phases, texts.week.noTime, (phase) => timeRange(phase, i18n));
				const panel = (target: Exclude<Edit, { kind: 'summary' }> | null) =>
					target && (
						<tr className="bt-weektable__panel">
							<td colSpan={columns}>
								<EditPanel edit={target} actions={actions} onClose={onClose} />
							</td>
						</tr>
					);
				const editsEntry = dayEdit && 'id' in dayEdit && dayEdit.id ? dayEdit : null;
				return (
					<tbody
						key={day}
						className={open ? 'is-open' : undefined}
						aria-label={open ? t(texts.counsellor.entriesOf, { day: formatDayLong(day, lang) }) : undefined}
					>
						<tr className="bt-weektable__day">
							<th scope="row" className={day === today ? 'is-today' : undefined}>
								<DayButton day={day} open={open} future={future} onToggle={() => onToggleDay(day)} />
							</th>
							{areas.map((area) => (
								<td key={area.id}>
									<Answer actions={actions} area={area} day={day} onChoose={onChoose} />
								</td>
							))}
						</tr>
						{open &&
							slots.map((slot) => (
								<SlotRows
									key={slot.key}
									slot={slot}
									areas={areas}
									onEdit={onEdit}
									panel={
										editsEntry && slot.phases.some((phase) => phase.id === editsEntry.id)
											? panel(editsEntry)
											: null
									}
								/>
							))}
						{open && (
							<>
								<tr className="bt-weektable__add">
									<th scope="row">
										<span className="bt-visually-hidden">{texts.week.newEntry}</span>
									</th>
									{areas.map((area) => (
										<td key={area.id}>
											<AreaAdd
												area={area}
												consumed={consumedOn(diary, day, area.id)}
												active={dayEdit?.kind === 'phase' && !dayEdit.id && dayEdit.area === area.id}
												onAdd={() => onEdit({ kind: 'phase', day, area: area.id })}
												onAnswerYes={() => onChoose(day, area.id, true)}
											/>
										</td>
									))}
								</tr>
								{!editsEntry && dayEdit?.kind !== 'summary' && panel(dayEdit)}
								<tr className="bt-weektable__summary">
									<td colSpan={columns}>
										<DaySummary
											day={day}
											actions={actions}
											open={dayEdit?.kind === 'summary'}
											onOpen={() => onEdit({ kind: 'summary', day })}
											onClose={onClose}
										/>
									</td>
								</tr>
							</>
						)}
					</tbody>
				);
			})}
		</table>
	);
}

function SlotRows({
	slot,
	areas,
	onEdit,
	panel
}: {
	slot: Slot;
	areas: Area[];
	onEdit: (edit: Edit) => void;
	panel: ReactNode;
}) {
	return (
		<>
			<tr className="bt-weektable__slot">
				<th scope="row">{slot.label}</th>
				{areas.map((area) => (
					<td key={area.id}>
						<ul className="bt-cdentries">
							{slot.phases
								.filter((phase) => phase.data.topic === area.id)
								.map((phase) => (
									<EntryLine key={phase.id} phase={phase} area={area} onEdit={onEdit} />
								))}
						</ul>
					</td>
				))}
			</tr>
			{panel}
		</>
	);
}

function WeekList({ actions, monday, openDay, edit, onToggleDay, onChoose, onEdit, onClose }: DaysProps) {
	const i18n = useI18n();
	const { m, t, lang } = i18n;
	const texts = m.consumptionDiary;
	const { diary, today } = actions;
	const areas = diary.chosen.map((id) => areaIn(diary, id));

	return (
		<ul className="bt-weeklist">
			{weekDays(monday).map((day) => {
				const open = openDay === day;
				const future = day > today;
				const dayEdit = edit?.day === day ? edit : null;
				return (
					<li key={day} className={`bt-weeklist__day${open ? ' is-open' : ''}`}>
						<div className={`bt-weeklist__head${day === today ? ' is-today' : ''}`}>
							<DayButton day={day} open={open} future={future} onToggle={() => onToggleDay(day)} />
						</div>
						<div className="bt-weeklist__answers">
							{areas.map((area) => (
								<div key={area.id} className="bt-weeklist__answer">
									<span
										aria-hidden
										title={area.kind === 'behaviour' ? areaTexts(area, i18n).dayQuestion : undefined}
									>
										{area.kind === 'behaviour'
											? areaTexts(area, i18n).weekQuestion
											: areaTexts(area, i18n).label}
									</span>
									<Answer actions={actions} area={area} day={day} onChoose={onChoose} />
								</div>
							))}
						</div>
						{open && (
							<section
								className="bt-weeklist__detail bt-stack bt-stack--tight"
								aria-label={t(texts.counsellor.entriesOf, { day: formatDayLong(day, lang) })}
							>
								{areas.map((area) => {
									const phases = phasesOn(diary, day, area.id);
									const areaEdit = dayEdit && 'area' in dayEdit && dayEdit.area === area.id ? dayEdit : null;
									return (
										<div key={area.id} className="bt-weeklist__area">
											<div className="bt-weeklist__areahead">
												<strong>{areaTexts(area, i18n).label}</strong>
												<AreaAdd
													area={area}
													consumed={consumedOn(diary, day, area.id)}
													active={areaEdit?.kind === 'phase' && !areaEdit.id}
													onAdd={() => onEdit({ kind: 'phase', day, area: area.id })}
													onAnswerYes={() => onChoose(day, area.id, true)}
												/>
											</div>
											{phases.length > 0 && (
												<ul className="bt-cdentries">
													{phases.map((phase) => (
														<EntryLine key={phase.id} phase={phase} area={area} onEdit={onEdit} withTime />
													))}
												</ul>
											)}
											{areaEdit && <EditPanel edit={areaEdit} actions={actions} onClose={onClose} />}
										</div>
									);
								})}
								<div className="bt-weeklist__summary">
									<DaySummary
										day={day}
										actions={actions}
										open={dayEdit?.kind === 'summary'}
										onOpen={() => onEdit({ kind: 'summary', day })}
										onClose={onClose}
									/>
								</div>
							</section>
						)}
					</li>
				);
			})}
		</ul>
	);
}
