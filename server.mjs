import { createServer } from 'node:http';
import { watch as watchFiles, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { ROOT, renderSite, publishSite } from './scripts/build.mjs';

const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

export function startSiteServer({ root = ROOT, host = '127.0.0.1', port = 8081, watch = true } = {}) {
  let files = renderSite(root);
  publishSite(files, join(root, 'dist'));
  let revision = randomUUID();
  const clients = new Set();
  const pending = new Set();
  let debounce;
  const notify = () => {
    revision = randomUUID();
    for (const client of clients) client.write(`data: ${JSON.stringify({ revision })}\n\n`);
  };
  const refresh = () => {
    const changed = [...pending];
    pending.clear();
    try {
      // 直接修改根目录 HTML 时即时预览；模板、脚本或数据修改时完整重建。
      const directHtml = changed.every((path) => files.has(path) && path.endsWith('.html'));
      const next = directHtml ? new Map(files) : renderSite(root);
      if (directHtml) {
        for (const path of changed) next.set(path, readFileSync(join(root, path)));
      }
      publishSite(next, join(root, 'dist'));
      files = next;
      notify();
      console.log(`页面已更新：${changed.join('、')}`);
    } catch (error) {
      console.error(`页面生成失败，继续显示上次成功的版本：${error.message}`);
    }
  };
  const watcher = watch ? watchFiles(root, { recursive: true }, (_event, filename) => {
    if (!filename) return;
    const path = String(filename).replaceAll('\\', '/');
    const relevant = path.startsWith('页面模板/') || path.startsWith('数据/') ||
      (files.has(path)) || /^[^/]+交互\.js$/.test(path);
    if (!relevant || path.endsWith('.tmp') || path.split('/').some((part) => part.startsWith('.'))) return;
    pending.add(path);
    clearTimeout(debounce);
    debounce = setTimeout(refresh, 150);
  }) : null;

  const server = createServer((request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405, { Allow: 'GET, HEAD' });
      response.end();
      return;
    }
    let path;
    try {
      path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    } catch {
      response.writeHead(400).end('Bad request');
      return;
    }
    if (path === '/healthz') {
      response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end(request.method === 'HEAD' ? undefined : 'ok\n');
      return;
    }
    if (watch && path === '/__dev/events') {
      response.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'X-Accel-Buffering': 'no',
      });
      if (request.method === 'HEAD') { response.end(); return; }
      response.write(`data: ${JSON.stringify({ revision })}\n\n`);
      clients.add(response);
      response.on('close', () => clients.delete(response));
      return;
    }
    const relative = path === '/' ? 'index.html' : path.slice(1);
    let content = files.get(relative);
    if (!content) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end(request.method === 'HEAD' ? undefined : 'Not found\n');
      return;
    }
    const extension = relative.slice(relative.lastIndexOf('.'));
    if (watch && extension === '.html') {
      const client = `<script data-live-reload>(()=>{const revision=${JSON.stringify(revision)};let events;const connect=()=>{events=new EventSource(new URL('./__dev/events',location.href));events.onmessage=event=>{if(JSON.parse(event.data).revision!==revision)location.reload()}};connect();addEventListener('pagehide',()=>{events.close();events=null});addEventListener('pageshow',()=>{if(!events)connect()})})();</script>`;
      content = Buffer.from(content.toString('utf8').replace(/<\/body\s*>/i, client + '\n</body>'));
    }
    response.writeHead(200, {
      'Content-Type': contentTypes[extension] || 'application/octet-stream',
      'Content-Length': content.length,
    });
    response.end(request.method === 'HEAD' ? undefined : content);
  });
  const heartbeat = setInterval(() => {
    for (const client of clients) client.write(': keepalive\n\n');
  }, 15000);
  heartbeat.unref();
  const close = () => {
    clearTimeout(debounce);
    clearInterval(heartbeat);
    watcher?.close();
    for (const client of clients) client.end();
    server.closeAllConnections();
    return new Promise((done) => server.close(done));
  };
  server.on('error', () => { void close(); });
  server.listen(port, host);
  return { server, close };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT || 8081);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT 必须是 1–65535 的整数');
  const site = startSiteServer({ host, port, watch: !process.argv.includes('--no-watch') });
  site.server.on('listening', () => console.log(`Node.js 网站已启动：http://${host}:${port}/\n监听模板、数据、交互脚本和根目录 HTML 修改；浏览器自动刷新。`));
  site.server.on('error', (error) => {
    console.error(`服务启动失败：${error.message}`);
    process.exitCode = 1;
  });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => { void site.close(); });
  }
}
