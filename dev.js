// Local server: npm start, then open http://localhost:3000
const http = require('http'),
  fs = require('fs'),
  path = require('path'),
  game = require('./api/game.js');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
};
http
  .createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/api/game') {
      let b = '';
      for await (const c of req) if ((b += c).length > 4e6) return req.destroy();
      req.query = Object.fromEntries(u.searchParams);
      try {
        req.body = b ? JSON.parse(b) : {};
      } catch {
        req.body = {};
      }
      res.status = (c) => ((res.statusCode = c), res);
      res.json = (o) => {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(o));
      };
      return game(req, res);
    }
    const root = path.join(__dirname, 'public'),
      f = path.join(
        root,
        u.pathname === '/' ? 'index.html' : u.pathname === '/play' ? 'play.html' : path.normalize(u.pathname),
      );
    if (!f.startsWith(root) || !fs.existsSync(f)) {
      res.statusCode = 404;
      return res.end('Not found');
    }
    res.setHeader('Content-Type', types[path.extname(f)] || 'application/octet-stream');
    fs.createReadStream(f).pipe(res);
  })
  .listen(process.env.PORT || 3000, () =>
    console.log('Stride Wars is on http://localhost:' + (process.env.PORT || 3000)),
  );
