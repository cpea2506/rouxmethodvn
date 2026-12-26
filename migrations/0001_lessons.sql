-- Every save adds a row here and none is changed, so any earlier text can be brought back.
CREATE TABLE revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  path TEXT NOT NULL,
  author TEXT NOT NULL,
  created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  content TEXT NOT NULL
);

CREATE INDEX revisions_by_path ON revisions (path, id);

-- The lessons of the menu. The site shows the published revision and Studio opens the draft.
CREATE TABLE lessons (
  path TEXT PRIMARY KEY,
  position INTEGER NOT NULL,
  draft INTEGER NOT NULL REFERENCES revisions (id),
  published INTEGER REFERENCES revisions (id)
);

CREATE TABLE pictures (
  file TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  author TEXT NOT NULL,
  created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  bytes BLOB NOT NULL
);

-- Signing in happens before Studio. A person who is not listed here is an editor.
CREATE TABLE people (
  email TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('editor', 'publisher'))
);
