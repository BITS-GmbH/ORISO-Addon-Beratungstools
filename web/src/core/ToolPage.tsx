import { Headline, Notice, Spinner } from '@oriso/web-kit';
import { useCallback, useMemo, useState } from 'react';
import type { ClientTool } from '../../../shared/api.ts';
import { type ToolId, toolTexts } from '../../../shared/catalog.ts';
import { ApiError, ownerApi } from '../api.ts';
import { useHost, useI18n } from '../host.ts';
import { webTool } from '../tools/index.ts';
import {
	BackButton,
	BackTarget,
	Disclosure,
	downloadBlob,
	Pill,
	SaveStatus,
	Switch,
	useLoad,
	type Back
} from '../ui.tsx';
import { useEntryStore } from './entryStore.ts';
import { IntroProvider } from './ToolIntro.tsx';

interface Props {
	toolId: string;
	mode: 'client' | 'demo';
	onBack: () => void;
	backLabel: string;
	onOpenTool?: (id: ToolId) => void;
}

/** A tool as its user sees it: header with autosave status, the share switch and the tool itself. */
export function ToolPage({ toolId, mode, onBack, backLabel, onOpenTool }: Props) {
	const host = useHost();
	const { m, t, lang } = useI18n();
	const api = useMemo(
		() => ownerApi(host.api, mode === 'client' ? '/me' : '/demo', toolId, lang),
		[host.api, mode, toolId, lang]
	);
	const { data, error } = useLoad(api.load, [api]);
	const title = toolTexts(m, toolId).title;

	if (error && !data) {
		return (
			<div className="bt-stack">
				<BackButton onClick={onBack}>{backLabel}</BackButton>
				<Notice type="error" title={t(m.toolPage.loadError, { title })}>
					{error instanceof ApiError && error.status === 403 ? m.toolPage.notReleased : m.common.tryLater}
				</Notice>
			</div>
		);
	}
	if (!data || data.id !== toolId) {
		return <Spinner />;
	}
	return (
		<LoadedTool
			key={`${toolId}:${mode}`}
			tool={data}
			api={api}
			title={title}
			onBack={onBack}
			backLabel={backLabel}
			onOpenTool={onOpenTool}
		/>
	);
}

function LoadedTool({
	tool,
	api,
	title,
	onBack,
	backLabel,
	onOpenTool
}: {
	tool: ClientTool;
	api: ReturnType<typeof ownerApi>;
	title: string;
	onBack: () => void;
	backLabel: string;
	onOpenTool?: (id: ToolId) => void;
}) {
	const host = useHost();
	const { m, lang } = useI18n();
	const [shared, setShared] = useState(tool.shared);
	const [inner, setInner] = useState<Back | null>(null);
	const onError = useCallback(
		(error: Error) =>
			host.notify({
				type: 'error',
				text:
					error instanceof ApiError && error.status === 403
						? m.toolPage.notReleasedNotSaved
						: m.toolPage.saveFailed
			}),
		[host, m]
	);
	const { entries, store } = useEntryStore(api, tool.entries, onError);
	const module = webTool(tool.id);

	const download = useCallback(
		async (format: string, params?: Record<string, string>) => {
			try {
				const { blob, fileName } = await api.exportPdf(format, { ...params, lang });
				downloadBlob(blob, fileName);
			} catch {
				host.notify({ type: 'error', text: m.toolPage.pdfFailed });
			}
		},
		[api, host, m, lang]
	);

	const changeShare = async (next: boolean) => {
		setShared(next);
		try {
			await api.share(next);
			host.notify({
				type: 'success',
				text: next ? m.toolPage.sharedNow : m.toolPage.privateAgain
			});
		} catch (error) {
			setShared(!next);
			onError(error as Error);
		}
	};

	return (
		<div className="bt-stack">
			<div className="bt-row bt-row--between">
				<BackButton onClick={inner?.onClick ?? onBack}>{inner?.label ?? backLabel}</BackButton>
				<SaveStatus state={store.saveState} />
			</div>
			<Headline level={2}>{title}</Headline>
			{tool.allowSharing && <ShareSetting shared={shared} onChange={changeShare} />}
			{module ? (
				<BackTarget.Provider value={setInner}>
					<IntroProvider
						toolId={tool.id}
						custom={typeof tool.options.intro === 'string' ? tool.options.intro.trim() : ''}
						firstVisit={Boolean(tool.firstVisit)}
					>
						<module.ClientView
							tool={tool}
							entries={entries}
							store={store}
							informal={host.informal}
							locale={host.locale}
							onDone={onBack}
							download={download}
							openTool={onOpenTool}
						/>
					</IntroProvider>
				</BackTarget.Provider>
			) : (
				<Notice type="info" title={m.toolPage.notAvailable} />
			)}
		</div>
	);
}

/** "Sichtbarkeit für Berater/in": open at first, closes after a choice and keeps the state readable. */
function ShareSetting({ shared, onChange }: { shared: boolean; onChange: (shared: boolean) => void }) {
	const { m } = useI18n();
	const [open, setOpen] = useState(true);
	return (
		<Disclosure
			open={open}
			onToggle={() => setOpen(!open)}
			summary={
				<>
					<span className="bt-overline">{m.toolPage.shareOverline}</span>
					{!open && (
						<Pill tone={shared ? 'shared' : 'neutral'}>
							{shared ? m.toolPage.sharedState : m.toolPage.privateState}
						</Pill>
					)}
				</>
			}
		>
			<Switch
				label={m.toolPage.shareLabel}
				description={shared ? m.toolPage.shareOn : m.toolPage.shareOff}
				checked={shared}
				onChange={(next) => {
					onChange(next);
					setOpen(false);
				}}
			/>
		</Disclosure>
	);
}
