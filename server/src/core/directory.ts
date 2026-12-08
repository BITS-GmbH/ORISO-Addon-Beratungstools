import type { Claims } from '../auth.ts';
import { isAsker, isCounsellor } from '../auth.ts';
import type { Host } from '../host.ts';
import type { Store } from '../store.ts';

/** A case of the counsellor: the session, its agency and, once known, its client. */
export interface CaseRef {
	sessionId: number;
	agencyId?: number;
	askerId?: string;
}

const NOTE_EVERY_MS = 60 * 60_000;
const PROFILE_EVERY_MS = 24 * 60 * 60_000;
const CASES_TTL_MS = 30_000;

const text = (value: unknown): string | null =>
	typeof value === 'string' && value.trim() ? value.trim().slice(0, 255) : null;

/** Username and display name of the client profile, only when it is the profile of this session. */
export const profileName = (
	value: unknown,
	sessionId: number
): { username: string | null; displayName: string | null } | null => {
	if (typeof value !== 'object' || value === null) {
		return null;
	}
	const profile = value as Record<string, unknown>;
	if (profile.sessionId !== sessionId) {
		return null;
	}
	const name = { username: text(profile.username), displayName: text(profile.displayName) };
	return name.username || name.displayName ? name : null;
};

/**
 * The counsellor's cases outside a case. The host context of a counsellor lists their sessions
 * but not the clients, so the add-on learns which client a session belongs to from verified
 * tokens: a counsellor's token in a case (`sessionId` and `askerId`, checked by the AddonService)
 * and a client's own context. Names are snapshots of the client profile, taken in the case.
 */
export const createDirectory = ({
	store,
	host,
	now,
	log = console
}: {
	store: Store;
	host: Host;
	now: () => Date;
	log?: Pick<Console, 'warn'>;
}) => {
	const running = new Set<Promise<void>>();
	const noted = new Map<string, number>();
	const cases = new Map<string, { until: number; value: CaseRef[] }>();

	const inBackground = (key: string, task: () => Promise<void>) => {
		const at = now().getTime();
		const last = noted.get(key);
		if (last !== undefined && at - last < NOTE_EVERY_MS) {
			return;
		}
		noted.set(key, at);
		const job = task()
			.catch((error: Error) => {
				noted.delete(key);
				log.warn(`case directory not updated: ${error.message}`);
			})
			.finally(() => running.delete(job));
		running.add(job);
	};

	const noteCase = (claims: Claims, sessionId: number, askerId: string) =>
		inBackground(`case:${claims.tenantId}:${sessionId}:${askerId}`, async () => {
			await store.recordSession(claims.tenantId, sessionId, askerId, now());
			const known = (await store.clientNames(claims.tenantId, [askerId])).get(askerId);
			if (known?.profileAt && now().getTime() - known.profileAt.getTime() < PROFILE_EVERY_MS) {
				return;
			}
			const context = await host.context(claims, 'asker');
			const name = profileName(context?.clientProfile, sessionId);
			if (name) {
				await store.saveProfileName(claims.tenantId, askerId, name, now());
			}
		});

	const noteClient = (claims: Claims) =>
		inBackground(`client:${claims.tenantId}:${claims.sub}`, async () => {
			if (claims.username) {
				await store.saveUsername(claims.tenantId, claims.sub, claims.username, now());
			}
			const context = await host.context(claims, 'self');
			for (const session of context?.sessions ?? []) {
				if (typeof session.id === 'number') {
					await store.recordSession(claims.tenantId, session.id, claims.sub, now());
				}
			}
		});

	return {
		/** Learns from every request, without making it wait. */
		note(claims: Claims): void {
			if (isCounsellor(claims) && claims.sessionId !== undefined && claims.askerId) {
				noteCase(claims, claims.sessionId, claims.askerId);
			} else if (isAsker(claims)) {
				noteClient(claims);
			}
		},

		/**
		 * The sessions the host lists for the counsellor in the token right now (cached briefly), with
		 * their client where known. Null when the host cannot tell.
		 */
		async casesOf(claims: Claims): Promise<CaseRef[] | null> {
			const key = `${claims.tenantId}:${claims.sub}:${claims.agencyId ?? ''}`;
			const cached = cases.get(key);
			if (cached && cached.until > now().getTime()) {
				return cached.value;
			}
			const context = await host.context(claims, 'self');
			if (!context) {
				return null;
			}
			const sessions = (context.sessions ?? []).filter(
				(session): session is typeof session & { id: number } =>
					typeof session.id === 'number' && session.consultantId === claims.sub
			);
			const askers = await store.askersOfSessions(
				claims.tenantId,
				sessions.map((session) => session.id)
			);
			const value = sessions.map((session) => ({
				sessionId: session.id,
				agencyId: typeof session.agencyId === 'number' ? session.agencyId : undefined,
				askerId: askers.get(session.id)
			}));
			cases.set(key, { until: now().getTime() + CASES_TTL_MS, value });
			return value;
		},

		async settled(): Promise<void> {
			await Promise.all([...running]);
		}
	};
};

export type Directory = ReturnType<typeof createDirectory>;
