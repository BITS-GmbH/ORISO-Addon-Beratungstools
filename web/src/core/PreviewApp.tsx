import { Headline, Notice, Spinner } from '@oriso/web-kit';
import { previewTools } from '../api.ts';
import { useHost, useI18n } from '../host.ts';
import type { AppRoute } from '../route.ts';
import { useLoad } from '../ui.tsx';
import { DemoView } from './DemoView.tsx';
import { ToolRow } from './ToolRow.tsx';

/** "Tool-Vorschau" for counsellors outside a case: every offered tool on their own test data. */
export function PreviewApp({ route }: { route: AppRoute }) {
	const host = useHost();
	const { m } = useI18n();
	const { data, error } = useLoad(() => previewTools(host.api), [host.api]);
	const [page, open] = route.segments;
	const openTool = (id: string) => route.go(['tool', id]);

	if (page === 'tool' && open) {
		return <DemoView key={open} toolId={open} onClose={() => route.go([])} onOpenTool={openTool} />;
	}
	if (error && !data) {
		return <Notice type="error" title={m.preview.loadError} />;
	}
	if (!data) {
		return <Spinner />;
	}
	return (
		<div className="bt-stack">
			<div>
				<Headline level={2}>{m.preview.title}</Headline>
				<p className="bt-muted">{m.preview.intro}</p>
			</div>
			{data.tools.length === 0 ? (
				<Notice type="info" title={m.counsellor.noTools} />
			) : (
				<ul className="bt-toollist">
					{data.tools.map((id) => (
						<li key={id}>
							<ToolRow toolId={id} onOpen={() => openTool(id)} />
						</li>
					))}
				</ul>
			)}
			<p className="bt-muted bt-small">{m.preview.releaseHint}</p>
		</div>
	);
}
