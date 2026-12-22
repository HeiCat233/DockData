import { DatabaseService } from './shared/database.service';

const db = new DatabaseService();
db.open();
const counts = {
  users: db.get<{ count: number }>('SELECT COUNT(*) AS count FROM users')?.count,
  videos: db.get<{ count: number }>('SELECT COUNT(*) AS count FROM videos')?.count,
  events: db.get<{ count: number }>('SELECT COUNT(*) AS count FROM events')?.count,
  aggregates: db.get<{ count: number }>('SELECT COUNT(*) AS count FROM daily_aggregates')?.count,
};
console.log('[seed]', counts);
db.onModuleDestroy();
