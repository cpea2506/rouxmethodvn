-- What the site shows beside its lessons, such as the home page, with its revisions like a lesson.
CREATE TABLE settings (
  path TEXT PRIMARY KEY,
  draft INTEGER NOT NULL REFERENCES revisions (id),
  published INTEGER REFERENCES revisions (id)
);
