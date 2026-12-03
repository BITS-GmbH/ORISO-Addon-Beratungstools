import { Button, Headline, Notice, Spinner } from '@oriso/web-kit';
import { useMemo, useState } from 'react';
import type { CaseTool } from '../../../shared/api.ts';
import { toolTexts } from '../../../shared/catalog.ts';
import type { I18n } from '../../../shared/i18n/index.ts';
import { ApiError, caseApi } from '../api.ts';
import { useHost, useI18n } from '../host.ts';
import { webTool } from '../tools/index.ts';
import { DangerButton, Pill, useLoad } from '../ui.tsx';
import { DemoView } from './DemoView.tsx';
import { EntriesView } from './EntriesView.tsx';
import { NotificationPrefsButton, NotificationPrefsPanel } from './NotificationPrefs.tsx';
import { PreviewApp } from './PreviewApp.tsx';
import { ToolIcon } from './ToolIcon.tsx';
import { ToolRow } from './ToolRow.tsx';

type View =
	| { type: 'overview' }
	| { type: 'detail'; tool: string }
	| { type: 'entries'; tool: string }
	| { type: 'demo'; tool: string };

/** The tools of a case (slot `consultant.session`): release, read shared entries, try the demo. */
export function CounsellorApp() {
	const host = useHost();
	const i18n = useI18n();
	const { m } = i18n;
	const api = useMemo(() => caseApi(host.api), [host.api]);
	const [view, setView] = useState<View>({ type: 'overview' });
	const [prefsOpen, setPrefsOpen] = useState(false);
	const [selected, setSelected] = useState<string[]>([]);
	const [releasing, setReleasing] = useState(false);
	const overview = useLoad(api.overview, [api]);
	const show = (next: View) => {
		setView(next);
		if (next.type === 'overview' || next.type === 'detail') {
			void overview.reload();
		}
	};

	if (view.type === 'demo') {
		return (
			<DemoView
				key={view.tool}
				toolId={view.tool}
				onClose={() => show({ type: 'detail', tool: view.tool })}
				onOpenTool={(tool) => show({ type: 'demo', tool })}
			/>
		);
	}
	if (view.type === 'entries') {
		return <EntriesView toolId={view.tool} onBack={() => show({ type: 'detail', tool: view.tool })} />;
	}
	if (overview.error && !overview.data) {
		if (overview.error instanceof ApiError && overview.error.status === 400) {
			return <PreviewApp />;
		}
		return (
			<Notice type="error" title={m.counsellor.loadError}>
				{m.common.tryLater}
			</Notice>
		);
	}
	if (!overview.data) {
		return <Spinner />;
	}

	const { tools } = overview.data;
	if (view.type === 'detail') {
		const tool = tools.find((candidate) => candidate.id === view.tool);
		if (tool) {
			return (
				<ToolDetail
					tool={tool}
					onBack={() => show({ type: 'overview' })}
					onChanged={overview.reload}
					onEntries={() => show({ type: 'entries', tool: tool.id })}
					onDemo={() => show({ type: 'demo', tool: tool.id })}
				/>
			);
		}
	}

	const released = tools.filter((tool) => tool.released);
	const notReleased = tools.filter((tool) => !tool.released);
	const chosen = selected.filter((id) => notReleased.some((tool) => tool.id === id));
	const toggle = (id: string, on: boolean) =>
		setSelected((previous) => (on ? [...previous, id] : previous.filter((other) => other !== id)));
	const releaseSelected = async () => {
		setReleasing(true);
		try {
			await api.releaseMany(chosen);
			setSelected([]);
			host.notify({
				type: 'success',
				text: i18n.t(m.counsellor.releasedManyNotice, { count: chosen.length })
			});
		} catch (error) {
			const dpa = error instanceof ApiError && error.status === 409;
			host.notify({ type: dpa ? 'warning' : 'error', text: dpa ? m.counsellor.dpa : m.common.tryAgain });
		} finally {
			setReleasing(false);
			await overview.reload();
		}
	};
	const row = (tool: CaseTool) => (
		<li key={tool.id}>
			<ToolRow
				toolId={tool.id}
				badges={newEntries(tool, i18n)}
				onOpen={() => show({ type: 'detail', tool: tool.id })}
			/>
		</li>
	);

	return (
		<div className="bt-stack">
			<div className="bt-row bt-row--between">
				<Headline level={2}>{m.counsellor.tools}</Headline>
				<NotificationPrefsButton open={prefsOpen} onToggle={() => setPrefsOpen(!prefsOpen)} />
			</div>
			{prefsOpen && <NotificationPrefsPanel onClose={() => setPrefsOpen(false)} />}
			{released.length > 0 && (
				<section className="bt-stack bt-stack--tight" aria-label={m.counsellor.releasedTools}>
					<Headline level={3}>{m.counsellor.released}</Headline>
					<ul className="bt-toollist">{released.map(row)}</ul>
				</section>
			)}
			{notReleased.length > 0 && (
				<section className="bt-stack bt-stack--tight" aria-label={m.counsellor.notReleasedTools}>
					<Headline level={3}>{m.counsellor.notReleasedYet}</Headline>
					<ul className="bt-toollist">
						{notReleased.map((tool) => (
							<li key={tool.id} className="bt-selectable">
								<input
									type="checkbox"
									checked={chosen.includes(tool.id)}
									aria-label={i18n.t(m.counsellor.select, { title: toolTexts(m, tool.id).title })}
									onChange={(event) => toggle(tool.id, event.target.checked)}
								/>
								<ToolRow toolId={tool.id} onOpen={() => show({ type: 'detail', tool: tool.id })} />
							</li>
						))}
					</ul>
					{chosen.length > 0 && (
						<div className="bt-row">
							<Button disabled={releasing} onClick={releaseSelected}>
								{i18n.t(m.counsellor.releaseSelected, { count: chosen.length })}
							</Button>
							<Button variant="secondary" disabled={releasing} onClick={() => setSelected([])}>
								{m.counsellor.clearSelection}
							</Button>
						</div>
					)}
				</section>
			)}
			{tools.length === 0 && <Notice type="info" title={m.counsellor.noTools} />}
		</div>
	);
}

function stateOf(tool: CaseTool, { m }: I18n) {
	if (!tool.released) {
		return null;
	}
	if (tool.shared) {
		return <Pill tone="shared">{m.counsellor.shared}</Pill>;
	}
	return (
		<Pill tone="neutral">{tool.hasEntries ? m.counsellor.entriesNotShared : m.counsellor.noEntries}</Pill>
	);
}

function newEntries(tool: CaseTool, { m, t }: I18n) {
	if (tool.newCount <= 0) {
		return null;
	}
	return <Pill tone="new">{t(m.counsellor.newEntries, { count: tool.newCount })}</Pill>;
}

interface DetailProps {
	tool: CaseTool;
	onBack: () => void;
	onChanged: () => Promise<void>;
	onEntries: () => void;
	onDemo: () => void;
}

function ToolDetail({ tool, onBack, onChanged, onEntries, onDemo }: DetailProps) {
	const host = useHost();
	const i18n = useI18n();
	const { m, t } = i18n;
	const api = useMemo(() => caseApi(host.api), [host.api]);
	const [busy, setBusy] = useState(false);
	const [confirmWithdraw, setConfirmWithdraw] = useState(false);
	const info = toolTexts(m, tool.id);
	const { title } = info;

	const act = async (action: () => Promise<unknown>, success: string) => {
		setBusy(true);
		try {
			await action();
			host.notify({ type: 'success', text: success });
		} catch (error) {
			host.notify({
				type: error instanceof ApiError && error.status === 409 ? 'warning' : 'error',
				text: error instanceof ApiError && error.status === 409 ? m.counsellor.dpa : m.common.tryAgain
			});
		} finally {
			setBusy(false);
			setConfirmWithdraw(false);
			await onChanged();
		}
	};

	const dates = [
		tool.released && tool.releasedAt
			? t(m.counsellor.releasedOn, { date: i18n.date(tool.releasedAt) })
			: null,
		tool.lastChangedAt
			? t(m.counsellor.lastChangedOn, { date: i18n.date(tool.lastChangedAt, { withTime: true }) })
			: null
	].filter(Boolean);

	return (
		<div className="bt-stack">
			<button type="button" className="bt-linkbtn" onClick={onBack}>
				‹ {m.counsellor.allTools}
			</button>
			<div className="bt-tile__head">
				<ToolIcon icon={webTool(tool.id)?.icon} />
				<div className="bt-stack bt-stack--tight">
					<Headline level={2}>{title}</Headline>
					<div className="bt-row">
						<Pill tone={tool.released ? 'on' : 'off'}>
							{tool.released ? m.counsellor.released : m.counsellor.notReleased}
						</Pill>
						{stateOf(tool, i18n)}
						{newEntries(tool, i18n)}
					</div>
				</div>
			</div>
			{dates.length > 0 && <p className="bt-muted bt-small">{dates.join(', ')}</p>}
			<p>{info.description}</p>
			<div className="bt-tile__actions">
				{!tool.released && (
					<Button
						disabled={busy}
						onClick={() => act(() => api.release(tool.id), t(m.counsellor.releasedNotice, { title }))}
					>
						{m.counsellor.release}
					</Button>
				)}
				{tool.released && tool.shared && (
					<Button disabled={busy} onClick={onEntries}>
						{m.counsellor.viewEntries}
					</Button>
				)}
				<Button variant="secondary" onClick={onDemo}>
					{m.counsellor.preview}
				</Button>
				{tool.released && !confirmWithdraw && (
					<Button variant="secondary" disabled={busy} onClick={() => setConfirmWithdraw(true)}>
						{m.counsellor.withdraw}
					</Button>
				)}
			</div>
			<p className="bt-muted bt-small">{m.counsellor.previewHint}</p>
			{confirmWithdraw && (
				<div className="bt-confirm" role="group" aria-label={m.counsellor.withdraw}>
					<span style={{ flex: '1 1 220px' }}>{m.counsellor.withdrawConfirm}</span>
					<DangerButton
						disabled={busy}
						onClick={() => act(() => api.withdraw(tool.id), m.counsellor.withdrawn)}
					>
						{m.counsellor.withdrawButton}
					</DangerButton>
					<Button variant="secondary" onClick={() => setConfirmWithdraw(false)}>
						{m.common.cancel}
					</Button>
				</div>
			)}
		</div>
	);
}
