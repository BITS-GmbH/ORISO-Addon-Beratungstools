const CASE_VIEW = '/sessions/consultant/sessionView/session';

/** The case view of a session with this add-on's tools open, for the host's `navigate`. */
export const caseLink = (sessionId: number): string =>
	`${CASE_VIEW}/${sessionId}?${new URLSearchParams({ addon: 'beratungstools/tools/consultant.session' })}`;
