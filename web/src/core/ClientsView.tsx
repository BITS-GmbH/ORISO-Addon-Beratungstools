import { Button, Checkbox, Notice, Select, Spinner, TextField } from '@oriso/web-kit';
import { useMemo, useState } from 'react';
import type { CaseTool, CounsellorClient } from '../../../shared/api.ts';
import { CATALOG, toolTexts } from '../../../shared/catalog.ts';
import type { I18n } from '../../../shared/i18n/index.ts';
import { clientCaseApi, counsellorClients } from '../api.ts';
import { useHost, useI18n } from '../host.ts';
import { type AppRoute, useOnRouteChange } from '../route.ts';
import { Icon, Pill, useLoad } from '../ui.tsx';
import { caseLink } from './caseLink.ts';
import { EntriesView } from './EntriesView.tsx';
import { ToolRow } from './ToolRow.tsx';

const labelOf = (client: CounsellorClient, { m, t }: I18n) =>
	client.name ?? t(m.overview.unnamed, { id: String(client.sessionId) });

/** `client/<sessionId>/tool/<toolId>`: the shared entries of a client's tool. */
const openedTool = ([page, session, part, tool]: string[]) => {
	const sessionId = Number(session);
	return page === 'client' && Number.isSafeInteger(sessionId) && sessionId > 0 && part === 'tool' && tool
		? { sessionId, tool }
		: null;
};

/** "Meine Ratsuchenden": the counsellor's clients with released tools and what they share. */
export function ClientsView({ route }: { route: AppRoute }) {
	const host = useHost();
	const i18n = useI18n();
	const { m } = i18n;
	const { data, error, reload } = useLoad(() => counsellorClients(host.api), [host.api]);
	const [query, setQuery] = useState('');
	const [toolFilter, setToolFilter] = useState('');
	const [onlyNew, setOnlyNew] = useState(false);
	const [expanded, setExpanded] = useState<number[]>([]);
	const open = openedTool(route.segments);
	const openSession = open?.sessionId;
	const source = useMemo(
		() => (openSession === undefined ? null : clientCaseApi(host.api, openSession)),
		[host.api, openSession]
	);

	useOnRouteChange(route.segments.join('/'), () => {
		if (!open) {
			void reload();
		}
	});

	if (open && source) {
		return (
			<EntriesView
				key={`${open.sessionId}:${open.tool}`}
				toolId={open.tool}
				onBack={() => route.go([])}
				outside={{ source, onOpenCase: () => host.navigate(caseLink(open.sessionId)) }}
			/>
		);
	}
	if (error && !data) {
		return (
			<Notice type="error" title={m.overview.loadError}>
				{m.common.tryLater}
			</Notice>
		);
	}
	if (!data) {
		return <Spinner />;
	}
	if (data.clients.length === 0) {
		return (
			<Notice type="info" title={m.overview.empty}>
				{m.overview.emptyHint}
			</Notice>
		);
	}

	const released = new Set(data.clients.flatMap((client) => client.tools.map((tool) => tool.id)));
	const toolOptions = CATALOG.filter((tool) => released.has(tool.id)).map((tool) => ({
		value: tool.id,
		label: toolTexts(m, tool.id).title
	}));
	const needle = query.trim().toLocaleLowerCase();
	const shown = data.clients.filter(
		(client) =>
			(!onlyNew || client.newCount > 0) &&
			(!toolFilter || client.tools.some((tool) => tool.id === toolFilter)) &&
			(!needle || labelOf(client, i18n).toLocaleLowerCase().includes(needle))
	);
	const toggle = (sessionId: number) =>
		setExpanded((previous) =>
			previous.includes(sessionId) ? previous.filter((id) => id !== sessionId) : [...previous, sessionId]
		);

	return (
		<div className="bt-stack">
			<p className="bt-muted">{m.overview.intro}</p>
			<div className="bt-filters">
				<TextField label={m.overview.search} value={query} onChange={setQuery} />
				<Select
					label={m.overview.toolFilter}
					value={toolFilter}
					onChange={setToolFilter}
					options={[{ value: '', label: m.overview.allTools }, ...toolOptions]}
				/>
				<Checkbox label={m.overview.onlyNew} checked={onlyNew} onChange={setOnlyNew} />
			</div>
			{shown.length === 0 ? (
				<p className="bt-muted">{m.overview.noMatch}</p>
			) : (
				<ul className="bt-clients">
					{shown.map((client) => (
						<li key={client.sessionId}>
							<ClientCard
								client={client}
								open={expanded.includes(client.sessionId)}
								onToggle={() => toggle(client.sessionId)}
								onOpenTool={(tool) => route.go(['client', String(client.sessionId), 'tool', tool])}
							/>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}

function toolPill(tool: CaseTool, { m, t }: I18n) {
	const title = toolTexts(m, tool.id).title;
	const state = tool.shared
		? m.counsellor.shared
		: tool.hasEntries
			? m.counsellor.entriesNotShared
			: m.counsellor.noEntries;
	return (
		<span key={tool.id} title={`${title}: ${state}`}>
			<Pill tone={tool.shared ? 'shared' : 'neutral'}>
				{tool.shared && <Icon name="view" label={m.counsellor.shared} />}
				{title}
				{tool.newCount > 0 && ` (${t(m.profile.newCount, { count: tool.newCount })})`}
			</Pill>
		</span>
	);
}

function ClientCard({
	client,
	open,
	onToggle,
	onOpenTool
}: {
	client: CounsellorClient;
	open: boolean;
	onToggle: () => void;
	onOpenTool: (tool: string) => void;
}) {
	const host = useHost();
	const i18n = useI18n();
	const { m, t } = i18n;
	const shared = client.tools.filter((tool) => tool.shared);
	return (
		<div className="bt-client">
			<button type="button" className="bt-client__head" aria-expanded={open} onClick={onToggle}>
				<span className="bt-client__text">
					<span className="bt-toolrow__title">
						<span className="bt-title">{labelOf(client, i18n)}</span>
						{client.newCount > 0 && (
							<Pill tone="new">{t(m.counsellor.newEntries, { count: client.newCount })}</Pill>
						)}
					</span>
					{client.name === null && <span className="bt-muted bt-small">{m.overview.unnamedHint}</span>}
					{client.lastActivityAt && (
						<span className="bt-muted bt-small">
							{t(m.overview.lastActivity, { date: i18n.date(client.lastActivityAt) })}
						</span>
					)}
					<span className="bt-client__tools">{client.tools.map((tool) => toolPill(tool, i18n))}</span>
				</span>
				<Icon name="expand" />
			</button>
			{open && (
				<div className="bt-client__body bt-stack bt-stack--tight">
					{shared.length === 0 ? (
						<p className="bt-muted">{m.overview.noneShared}</p>
					) : (
						<section className="bt-stack bt-stack--tight" aria-label={m.overview.sharedTools}>
							<ul className="bt-toollist">
								{shared.map((tool) => (
									<li key={tool.id}>
										<ToolRow
											toolId={tool.id}
											badges={
												tool.newCount > 0 ? (
													<Pill tone="new">{t(m.counsellor.newEntries, { count: tool.newCount })}</Pill>
												) : null
											}
											onOpen={() => onOpenTool(tool.id)}
										/>
									</li>
								))}
							</ul>
						</section>
					)}
					<div>
						<Button variant="secondary" onClick={() => host.navigate(caseLink(client.sessionId))}>
							{m.overview.openCase}
						</Button>
					</div>
				</div>
			)}
		</div>
	);
}
