import { Button, Headline, Notice, Spinner } from '@oriso/web-kit';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { isNewSince, type CaseEntries, type Entry } from '../../../shared/api.ts';
import { toolTexts } from '../../../shared/catalog.ts';
import { localToday } from '../../../shared/days.ts';
import { ApiError, caseApi, type EntriesSource } from '../api.ts';
import { useHost, useI18n } from '../host.ts';
import { webTool } from '../tools/index.ts';
import { BackButton, downloadBlob, useLoad } from '../ui.tsx';
import { DateRangePicker, type DayRange } from './DateRangePicker.tsx';

const latest = (entries: Entry[]) =>
	entries.reduce<string | undefined>((max, e) => (!max || e.updatedAt > max ? e.updatedAt : max), undefined);

/** Downloads one of a tool's PDFs for counsellors (`clientExports` with `counsellors`). */
export const useCaseDownload = (toolId: string) => {
	const host = useHost();
	const { m, lang } = useI18n();
	return useCallback(
		async (format: string, params: Record<string, string> = {}) => {
			try {
				const { blob, fileName } = await caseApi(host.api).exportFormat(toolId, format, { ...params, lang });
				downloadBlob(blob, fileName);
			} catch (error) {
				const revoked = error instanceof ApiError && error.status === 403;
				host.notify({
					type: revoked ? 'warning' : 'error',
					text: revoked ? m.entries.exportRevoked : m.entries.exportFailed
				});
			}
		},
		[host, toolId, m, lang]
	);
};

interface EntriesViewProps {
	toolId: string;
	onBack: () => void;
	/**
	 * Outside the case: where the entries come from. Exports stay in the case, where they are
	 * audited for the client; `onOpenCase` leads there.
	 */
	outside?: { source: EntriesSource; onOpenCase: () => void };
}

/** The shared entries of one tool, read only; the server checks the access on every request. */
export function EntriesView({ toolId, onBack, outside }: EntriesViewProps) {
	const host = useHost();
	const api = useMemo(() => outside?.source ?? caseApi(host.api), [host.api, outside?.source]);
	const { data, error } = useLoad(() => api.entries(toolId), [api, toolId]);
	const { m } = useI18n();
	const title = toolTexts(m, toolId).title;

	if (error && !data) {
		return (
			<div className="bt-stack">
				<BackButton onClick={onBack}>{m.entries.back}</BackButton>
				<Notice
					type="warning"
					title={error instanceof ApiError && error.status === 403 ? m.entries.noAccess : m.entries.loadError}
				>
					{error instanceof ApiError && error.status === 403 ? m.entries.revoked : m.common.tryLater}
				</Notice>
			</div>
		);
	}
	if (!data) {
		return <Spinner />;
	}
	return <Loaded data={data} title={title} onBack={onBack} source={api} outside={outside} />;
}

function Loaded({
	data,
	title,
	onBack,
	source,
	outside
}: {
	data: CaseEntries;
	title: string;
	onBack: () => void;
	source: EntriesSource;
	outside: EntriesViewProps['outside'];
}) {
	const host = useHost();
	const i18n = useI18n();
	const { m, t } = i18n;
	const api = useMemo(() => caseApi(host.api), [host.api]);
	const module = webTool(data.id);
	const caseDownload = useCaseDownload(data.id);
	const download = useCallback(
		async (format: string, params?: Record<string, string>) => {
			if (outside) {
				host.notify({ type: 'info', text: m.overview.exportInCase });
				return;
			}
			await caseDownload(format, params);
		},
		[outside, host, m, caseDownload]
	);
	const [exporting, setExporting] = useState(false);
	const [range, setRange] = useState<DayRange>({ from: '', to: '' });
	const { exportRange } = data;
	const lastChange = latest(data.entries);

	useEffect(() => {
		void source.seen(data.id, latest(data.entries)).catch(() => undefined);
	}, [source, data]);

	const exportPdf = async () => {
		setExporting(true);
		try {
			const { blob, fileName } = await api.exportPdf(data.id, {
				...(exportRange ? range : {}),
				lang: i18n.lang
			});
			downloadBlob(blob, fileName);
		} catch (error) {
			host.notify({
				type: error instanceof ApiError && error.status === 403 ? 'warning' : 'error',
				text:
					error instanceof ApiError && error.status === 403 ? m.entries.exportRevoked : m.entries.exportFailed
			});
		} finally {
			setExporting(false);
		}
	};

	return (
		<div className="bt-stack">
			<BackButton onClick={onBack}>{m.entries.back}</BackButton>
			<div>
				<p className="bt-overline">{m.entries.readOnly}</p>
				<Headline level={2}>{title}</Headline>
				<p className="bt-muted bt-small">
					{[
						lastChange
							? t(m.entries.lastChangedOn, { date: i18n.date(lastChange, { withTime: true }) })
							: m.entries.noEntries,
						data.sharedSince ? t(m.entries.sharedSince, { date: i18n.date(data.sharedSince) }) : null
					]
						.filter(Boolean)
						.join(', ')}
				</p>
			</div>
			{outside ? (
				<div className="bt-row">
					<span className="bt-muted bt-small">{m.overview.exportInCase}</span>
					<Button variant="secondary" onClick={outside.onOpenCase}>
						{m.overview.openCase}
					</Button>
				</div>
			) : (
				<div className="bt-row" style={{ alignItems: 'flex-end' }}>
					{exportRange && <DateRangePicker value={range} onChange={setRange} today={localToday()} />}
					<Button variant="secondary" disabled={exporting} onClick={exportPdf}>
						{exporting ? m.entries.exporting : exportRange ? m.entries.createExport : m.entries.exportPdf}
					</Button>
				</div>
			)}
			{module ? (
				<module.CounsellorView
					entries={data.entries}
					options={data.options}
					locale={host.locale}
					isNew={(entry) => isNewSince(entry.updatedAt, data.seenAt)}
					linked={data.linked ?? {}}
					download={download}
				/>
			) : (
				<Notice type="info" title={m.entries.noView} />
			)}
		</div>
	);
}
