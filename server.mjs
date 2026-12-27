import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, createHash } from 'node:crypto';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const token = () => randomBytes(32).toString('base64url');
const hash = value => createHash('sha256').update(value).digest('hex');
const files = new Map(Object.entries({
  '/index.html':'text/html; charset=utf-8', '/style.css':'text/css',
  '/app.js':'text/javascript', '/shared.js':'text/javascript', '/jar.png':'image/png'
}));

export function createJarServer(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), {recursive:true});
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS jars(
      id INTEGER PRIMARY KEY, host TEXT UNIQUE NOT NULL, guest TEXT UNIQUE NOT NULL,
      revision INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS questions(
      id INTEGER PRIMARY KEY, jar INTEGER NOT NULL REFERENCES jars(id) ON DELETE CASCADE,
      author TEXT NOT NULL, body TEXT NOT NULL, turn INTEGER,
      UNIQUE(jar,turn), UNIQUE(jar,author,body)
    );
  `);
  function api(action, key, data) {
    if (action === '/api/create') {
      const host = token(), guest = token();
      db.prepare('INSERT INTO jars(host,guest) VALUES(?,?)').run(hash(host),hash(guest));
      return {host,guest};
    }
    const digest = hash(key);
    const jar = db.prepare('SELECT * FROM jars WHERE host=? OR guest=?').get(digest,digest);
    if (!jar) return {error:'This invite is invalid.',status:403};
    const role = jar.host === digest ? 'Daniel' : 'Ivanna';
    const counts = () => db.prepare(`SELECT count(*) AS total,
      count(*) FILTER (WHERE author='Daniel') AS daniel,
      count(*) FILTER (WHERE author='Ivanna') AS ivanna,
      count(turn) AS drawn FROM questions WHERE jar=?`).get(jar.id);
    if (action === '/api/add') {
      const q = typeof data.question === 'string' ? data.question.trim() : '';
      if (!q || q.length > 300) return {error:'Enter a question of up to 300 characters.'};
      if (counts().total >= 100) return {error:'The jar is full.'};
      const result = db.prepare('INSERT OR IGNORE INTO questions(jar,author,body) VALUES(?,?,?)').run(jar.id,role,q);
      if (!result.changes) return {error:'You’ve already added that question.'};
    } else if (action === '/api/draw') {
      if (role !== 'Daniel') return {error:'Only Daniel can draw.',status:403};
      if (data.revision !== jar.revision) return {error:'The jar changed. Please try again.',status:409};
      let {total,drawn} = counts();
      if (!total) return {error:'Add a question first.'};
      if (drawn === total) {
        if (!data.restart) return {error:'This round is complete.'};
        db.prepare('UPDATE questions SET turn=NULL WHERE jar=?').run(jar.id);
        drawn = 0;
      }
      db.prepare(`UPDATE questions SET turn=? WHERE id=(
        SELECT id FROM questions WHERE jar=? AND turn IS NULL ORDER BY random() LIMIT 1)`).run(drawn+1,jar.id);
      db.prepare('UPDATE jars SET revision=revision+1 WHERE id=?').run(jar.id);
      jar.revision++;
    } else if (action !== '/api/state') return {error:'Unknown request.',status:404};
    const current = db.prepare('SELECT body FROM questions WHERE jar=? AND turn IS NOT NULL ORDER BY turn DESC LIMIT 1').get(jar.id);
    return {role,revision:jar.revision,...counts(),current:current?.body ?? null};
  }
  const server = http.createServer(async (req,res) => {
    const send = (status, body) => {
      res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});
      res.end(JSON.stringify(body));
    };
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'");
    const path = req.url === '/' ? '/index.html' : req.url;
    if (req.method === 'GET' && files.has(path)) {
      const bytes = readFileSync(new URL('.'+path,import.meta.url));
      res.writeHead(200,{'Content-Type':files.get(path),'Cache-Control':'no-cache'});
      return res.end(bytes);
    }
    if (req.method !== 'POST' || !path.startsWith('/api/')) return send(404,{error:'Not found'});
    if (req.headers['content-type'] !== 'application/json') return send(415,{error:'Expected JSON'});
    if (req.headers.origin && req.headers.origin !== 'http://'+req.headers.host) return send(403,{error:'Invalid origin'});
    let data;
    try {
      let raw = '';
      req.setEncoding('utf8');
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 4096) return send(413,{error:'Request too large'});
      }
      data = JSON.parse(raw);
      if (!data || typeof data !== 'object') throw Error();
    } catch { return send(400,{error:'Invalid request'}); }
    try {
      db.exec('BEGIN IMMEDIATE');
      const result = api(path,req.headers.authorization?.replace(/^Bearer /,'') || '',data);
      db.exec('COMMIT');
      send(result.error ? result.status || 400 : 200,result);
    } catch (err) {
      if (db.isTransaction) db.exec('ROLLBACK');
      console.error(err.code);
      send(500,{error:'Database unavailable. Please try again.'});
    }
  });
  server.on('close',()=>db.close());
  return server;
}

if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 8727);
  const file = process.env.JAR_DB || resolve(process.env.USERPROFILE, 'AppData', 'Local', 'JarOfQuestions', 'jar.sqlite');
  createJarServer(file).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/'));
}

