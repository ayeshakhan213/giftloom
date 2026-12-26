import session from 'express-session';

// Express owns cookie signing and session IDs. This adapter only persists sessions.
export class MySqlSessionStore extends session.Store {
  constructor(db, ttl) { super(); this.db = db; this.ttl = ttl; }
  get(sid, callback) {
    this.db('auth_sessions').where({ sid }).where('expires_at', '>', new Date()).first()
      .then(row => {
        if (!row) return callback(null, null);
        callback(null, typeof row.data === 'string' ? JSON.parse(row.data) : row.data);
      }).catch(callback);
  }
  set(sid, value, callback = () => {}) {
    const data = {
      sid, user_id: value.userId || null, data: JSON.stringify(value),
      expires_at: value.cookie.expires ? new Date(value.cookie.expires) : new Date(Date.now() + this.ttl),
      updated_at: new Date(),
    };
    this.db('auth_sessions').insert(data).onConflict('sid').merge(data).then(() => callback()).catch(callback);
  }
  destroy(sid, callback = () => {}) {
    this.db('auth_sessions').where({ sid }).delete().then(() => callback()).catch(callback);
  }
  touch(sid, value, callback = () => {}) {
    this.db('auth_sessions').where({ sid }).update({
      expires_at: new Date(value.cookie.expires || Date.now() + this.ttl), updated_at: new Date(),
    }).then(() => callback()).catch(callback);
  }
}
