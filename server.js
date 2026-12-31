require('dotenv').config();
const express = require('express');
const session = require('express-session');
const SQLiteStore = require('connect-sqlite3')(session);
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { marked } = require('marked');
const sanitizeHtml = require('sanitize-html');

const app = express();
const ROOT = __dirname;
const dataDir = path.join(ROOT, 'data');
const uploadDir = path.join(ROOT, 'uploads');
fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(uploadDir, { recursive: true });
const db = new Database(path.join(dataDir, 'portfolio.db'));
db.pragma('journal_mode = WAL');
db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, username TEXT UNIQUE, password_hash TEXT);
CREATE TABLE IF NOT EXISTS projects(id INTEGER PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL, tags TEXT DEFAULT '', image TEXT DEFAULT '', architecture TEXT DEFAULT '', challenges TEXT DEFAULT '', demo_url TEXT DEFAULT '', github_url TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS posts(id INTEGER PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, category TEXT DEFAULT 'General', views INTEGER DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS skills(id INTEGER PRIMARY KEY, name TEXT NOT NULL, level INTEGER NOT NULL DEFAULT 50);
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, message TEXT NOT NULL, is_read INTEGER DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS metrics(key TEXT PRIMARY KEY, value INTEGER DEFAULT 0);
`);
// Safe schema migration for databases created by an earlier version.
if (!db.prepare("PRAGMA table_info(projects)").all().some(c => c.name === 'views')) {
  db.exec('ALTER TABLE projects ADD COLUMN views INTEGER DEFAULT 0');
}
const adminUser = process.env.ADMIN_USERNAME || 'admin';
const adminPass = process.env.ADMIN_PASSWORD || 'ChangeMe123!';
if (!db.prepare('SELECT id FROM users WHERE username=?').get(adminUser)) {
  db.prepare('INSERT INTO users(username,password_hash) VALUES(?,?)').run(adminUser, bcrypt.hashSync(adminPass, 12));
}
if (db.prepare('SELECT COUNT(*) n FROM projects').get().n === 0) {
  const add = db.prepare('INSERT INTO projects(title,description,tags,architecture,challenges,demo_url,github_url) VALUES(?,?,?,?,?,?,?)');
  add.run('Portfolio Website', 'A responsive portfolio with an admin dashboard and content management.', 'Web,JavaScript,Node.js', 'Express API, SQLite database and responsive client interface.', 'Designing accessible layouts and secure admin workflows.', '#', 'https://github.com/');
  db.prepare('INSERT INTO skills(name,level) VALUES (?,?)').run('HTML & CSS', 85);
  db.prepare('INSERT INTO skills(name,level) VALUES (?,?)').run('JavaScript', 70);
  db.prepare('INSERT INTO skills(name,level) VALUES (?,?)').run('Node.js', 55);
  db.prepare('INSERT INTO posts(title,body,category) VALUES (?,?,?)').run('Welcome to my portfolio', '## Hello there\\n\\nThis is a sample article. You can edit it from the admin dashboard using **Markdown**.', 'Updates');
}
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(session({
  store: new SQLiteStore({ db: 'sessions.sqlite', dir: dataDir }),
  secret: process.env.SESSION_SECRET || 'development-secret-change-this',
  resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 1000*60*60*8 }
}));
app.use('/uploads', express.static(uploadDir));
app.use(express.static(path.join(ROOT, 'public')));
const upload = multer({ dest: uploadDir, limits: { fileSize: 4 * 1024 * 1024 }, fileFilter: (_req,file,cb) => cb(null, /^image\/(png|jpeg|webp|gif)$/.test(file.mimetype)) });
const auth = (req,res,next) => req.session.user ? next() : res.status(401).json({ error: 'Please sign in.' });
const safe = (s) => String(s || '').trim();
const metric = db.prepare("INSERT INTO metrics(key,value) VALUES(?,1) ON CONFLICT(key) DO UPDATE SET value=value+1");
app.get('/api/public', (_req,res) => {
  metric.run('page_views');
  const projects = db.prepare('SELECT * FROM projects ORDER BY id DESC').all().map(p => ({...p,tags:p.tags.split(',').filter(Boolean)}));
  const posts = db.prepare('SELECT id,title,body,category,views,created_at FROM posts ORDER BY id DESC').all();
  const skills = db.prepare('SELECT * FROM skills ORDER BY level DESC').all();
  res.json({ projects, posts: posts.map(p=>({...p, html:sanitizeHtml(marked.parse(p.body))})), skills });
});
app.get('/api/github', async (_req,res) => {
  const username = process.env.GITHUB_USERNAME || '';
  if (!username || username === 'your-github-username') return res.json({username:'',repos:[]});
  try {
    const response = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=6`, {headers:{'Accept':'application/vnd.github+json','User-Agent':'portfolio-assignment'}});
    if (!response.ok) throw new Error('GitHub API unavailable');
    const repos = await response.json();
    res.json({username,repos:repos.map(r=>({name:r.name,description:r.description,html_url:r.html_url,language:r.language,stargazers_count:r.stargazers_count}))});
  } catch { res.status(502).json({error:'Could not load GitHub repositories.'}); }
});
app.post('/api/contact', (req,res) => {
  const name=safe(req.body.name), email=safe(req.body.email), message=safe(req.body.message);
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || message.length < 5) return res.status(400).json({error:'Please provide a valid name, email and message.'});
  db.prepare('INSERT INTO messages(name,email,message) VALUES(?,?,?)').run(name,email,message);
  res.json({ok:true});
});
app.post('/api/posts/:id/view', (req,res) => { db.prepare('UPDATE posts SET views=views+1 WHERE id=?').run(Number(req.params.id)); res.json({ok:true}); });
app.post('/api/projects/:id/view', (req,res) => { db.prepare('UPDATE projects SET views=views+1 WHERE id=?').run(Number(req.params.id)); res.json({ok:true}); });
app.post('/api/login', (req,res) => {
  const user=db.prepare('SELECT * FROM users WHERE username=?').get(safe(req.body.username));
  if (!user || !bcrypt.compareSync(String(req.body.password || ''),user.password_hash)) return res.status(401).json({error:'Incorrect username or password.'});
  req.session.user={id:user.id,username:user.username}; res.json({ok:true});
});
app.post('/api/logout', auth, (req,res)=>req.session.destroy(()=>res.json({ok:true})));
app.get('/api/admin/me', auth, (req,res)=>res.json({username:req.session.user.username}));
app.get('/api/admin/data', auth, (_req,res)=>{
  res.json({
    projects:db.prepare('SELECT * FROM projects ORDER BY id DESC').all(),
    posts:db.prepare('SELECT * FROM posts ORDER BY id DESC').all(),
    skills:db.prepare('SELECT * FROM skills ORDER BY id DESC').all(),
    messages:db.prepare('SELECT * FROM messages ORDER BY id DESC').all(),
    analytics:{pageViews:db.prepare("SELECT value FROM metrics WHERE key='page_views'").get()?.value||0, projectViews:db.prepare('SELECT COALESCE(SUM(views),0) n FROM posts').get().n, unread:db.prepare('SELECT COUNT(*) n FROM messages WHERE is_read=0').get().n, mostViewedProject:db.prepare('SELECT title,views FROM projects ORDER BY views DESC LIMIT 1').get()||null}
  });
});
app.post('/api/admin/projects', auth, upload.single('image'), (req,res)=>{
  const b=req.body, image=req.file?'/uploads/'+req.file.filename:'';
  const info=db.prepare('INSERT INTO projects(title,description,tags,image,architecture,challenges,demo_url,github_url) VALUES(?,?,?,?,?,?,?,?)').run(safe(b.title),safe(b.description),safe(b.tags),image,safe(b.architecture),safe(b.challenges),safe(b.demo_url),safe(b.github_url));
  res.json({id:info.lastInsertRowid});
});
app.put('/api/admin/projects/:id', auth, upload.single('image'), (req,res)=>{
  const b=req.body, old=db.prepare('SELECT image FROM projects WHERE id=?').get(req.params.id);
  db.prepare("UPDATE projects SET title=?,description=?,tags=?,architecture=?,challenges=?,demo_url=?,github_url=?,image=COALESCE(NULLIF(?,''),image) WHERE id=?")
    .run(safe(b.title),safe(b.description),safe(b.tags),safe(b.architecture),safe(b.challenges),safe(b.demo_url),safe(b.github_url),req.file?'/uploads/'+req.file.filename:'',req.params.id);
  res.json({ok:true});
});
app.delete('/api/admin/projects/:id', auth,(req,res)=>{db.prepare('DELETE FROM projects WHERE id=?').run(req.params.id);res.json({ok:true});});
app.post('/api/admin/posts',auth,(req,res)=>{const b=req.body;const r=db.prepare('INSERT INTO posts(title,body,category) VALUES(?,?,?)').run(safe(b.title),safe(b.body),safe(b.category));res.json({id:r.lastInsertRowid});});
app.put('/api/admin/posts/:id',auth,(req,res)=>{const b=req.body;db.prepare('UPDATE posts SET title=?,body=?,category=? WHERE id=?').run(safe(b.title),safe(b.body),safe(b.category),req.params.id);res.json({ok:true});});
app.delete('/api/admin/posts/:id',auth,(req,res)=>{db.prepare('DELETE FROM posts WHERE id=?').run(req.params.id);res.json({ok:true});});
app.post('/api/admin/skills',auth,(req,res)=>{const r=db.prepare('INSERT INTO skills(name,level) VALUES(?,?)').run(safe(req.body.name),Math.max(0,Math.min(100,Number(req.body.level)||0)));res.json({id:r.lastInsertRowid});});
app.put('/api/admin/skills/:id',auth,(req,res)=>{db.prepare('UPDATE skills SET name=?,level=? WHERE id=?').run(safe(req.body.name),Math.max(0,Math.min(100,Number(req.body.level)||0)),req.params.id);res.json({ok:true});});
app.delete('/api/admin/skills/:id',auth,(req,res)=>{db.prepare('DELETE FROM skills WHERE id=?').run(req.params.id);res.json({ok:true});});
app.get('/api/admin/messages',auth,(_req,res)=>res.json(db.prepare('SELECT * FROM messages ORDER BY id DESC').all()));
app.patch('/api/admin/messages/:id/read',auth,(req,res)=>{db.prepare('UPDATE messages SET is_read=1-is_read WHERE id=?').run(req.params.id);res.json({ok:true});});
app.delete('/api/admin/messages/:id',auth,(req,res)=>{db.prepare('DELETE FROM messages WHERE id=?').run(req.params.id);res.json({ok:true});});
app.get('/admin',(_req,res)=>res.sendFile(path.join(ROOT,'public','admin.html')));
app.get('*',(_req,res)=>res.sendFile(path.join(ROOT,'public','index.html')));
const port=process.env.PORT||3000;
app.listen(port,()=>console.log(`Portfolio running at http://localhost:${port}`));
