CREATE TABLE case_sessions (
	tenant_id BIGINT NOT NULL,
	session_id BIGINT NOT NULL,
	asker_id VARCHAR(80) NOT NULL,
	recorded_at DATETIME(3) NOT NULL,
	PRIMARY KEY (tenant_id, session_id),
	KEY case_sessions_asker (asker_id)
);

CREATE TABLE client_names (
	tenant_id BIGINT NOT NULL,
	asker_id VARCHAR(80) NOT NULL,
	username VARCHAR(255) NULL,
	display_name VARCHAR(255) NULL,
	profile_at DATETIME(3) NULL,
	updated_at DATETIME(3) NOT NULL,
	PRIMARY KEY (tenant_id, asker_id),
	KEY client_names_asker (asker_id)
);
