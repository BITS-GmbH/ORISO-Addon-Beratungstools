import { Headline } from '@oriso/web-kit';
import { useId } from 'react';
import { useI18n } from '../host.ts';
import { subRoute, useAppRoute } from '../route.ts';
import { ClientsView } from './ClientsView.tsx';
import { PreviewApp } from './PreviewApp.tsx';

type Tab = 'clients' | 'preview';

/** "Tools" outside a case (slot `consultant.navigation`): the counsellor's clients and the preview. */
export function ToolsHome() {
	const { m } = useI18n();
	const route = useAppRoute();
	const tab: Tab = route.segments[0] === 'preview' ? 'preview' : 'clients';
	const id = useId();
	const tabs: Array<[Tab, string]> = [
		['clients', m.overview.tabClients],
		['preview', m.overview.tabPreview]
	];
	return (
		<div className="bt-stack">
			<Headline level={2}>{m.overview.title}</Headline>
			<div className="bt-tabs" role="tablist" aria-label={m.overview.title}>
				{tabs.map(([value, label]) => (
					<button
						key={value}
						type="button"
						role="tab"
						id={`${id}-${value}`}
						aria-selected={tab === value}
						aria-controls={`${id}-panel`}
						className="bt-tab bt-tab--large"
						onClick={() => route.go(value === 'preview' ? ['preview'] : [])}
					>
						{label}
					</button>
				))}
			</div>
			<div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tab}`}>
				{tab === 'clients' ? (
					<ClientsView route={route} />
				) : (
					<PreviewApp route={subRoute(route, ['preview'])} />
				)}
			</div>
		</div>
	);
}
