import { DatabaseSync } from 'node:sqlite';

// Share the Worker's SQL and transactional behavior between tests and preview.
export function localDB() {
  const db = new DatabaseSync(':memory:');
  return {
    prepare(sql) {
      return { sql, args: [], bind(...args) { return { sql, args }; } };
    },
    async batch(queries) {
      db.exec('BEGIN');
      try {
        const rows = queries.map(({ sql, args }) => ({ results: db.prepare(sql).all(...args) }));
        db.exec('COMMIT');
        return rows;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    close: () => db.close(),
  };
}
