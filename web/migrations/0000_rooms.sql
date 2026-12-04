CREATE TABLE rooms (
  code TEXT PRIMARY KEY,
  host_key TEXT NOT NULL,
  state TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX rooms_expiry ON rooms(expires_at);
--> statement-breakpoint
CREATE TABLE room_members (
  code TEXT NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
  member TEXT NOT NULL,
  name TEXT NOT NULL,
  seen_at INTEGER NOT NULL,
  PRIMARY KEY (code, member)
);
