#!/usr/bin/env node
'use strict';
/*
 * ============================================================
 *  内网文件服务（零依赖）：把当前目录共享给内网同事访问
 * ============================================================
 * 这个脚本做什么：
 *   - 启动一个网页服务，同事用浏览器打开 http://你的IP:8080/ 即可
 *     浏览/下载 data\ 的 JSON、img\ 的图片、excal\ 的源文件
 *   - 根路径默认返回 tool-index.html（工具导航首页，与 Vite 应用入口 index.html 区分）
 *
 * 常见问题排查（看运行窗口或 run_log.txt）：
 *   Q: 提示端口被占用？
 *      A: 换端口启动：node scripts\server.cjs 9090（BAT 里改最后一行的 8080）
 *   Q: 同事打不开网页？
 *      A: 确认防火墙允许 8080 端口；确认同事与你在同一内网；
 *         run_log.txt 里会记录每个访问请求，可确认对方是否连进来了
 *
 * 用法（在 public 根执行）: node scripts\server.cjs [端口]  （默认 8080）
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const child = require('child_process');

const ROOT = process.cwd(); // 静态服务根目录 = public 根（data/img/excal/ppt 在此）
// 端口可能被占用：重复双击时复用已有服务，被其他程序占用时自动顺延，故用 let
let PORT = parseInt(process.argv[2], 10) || 8080;
const LOG_FILE = path.join(__dirname, 'run_log.txt'); // 日志跟随脚本所在 scripts 目录
// 工具导航首页：刻意不叫 index.html，避免 Vite 构建时 public/index.html 覆盖应用入口
const TOOL_INDEX = 'index.html';
// kiosk 浏览器使用独立 user-data-dir：关闭时据此精确匹配进程，避免误杀其他浏览器窗口
const KIOSK_PROFILE_KEY = 'screen-kiosk-profile';

// 写日志：屏幕 + run_log.txt
function nowStr() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
    ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
}
function slog(msg) {
  console.log(msg);
  try { fs.appendFileSync(LOG_FILE, '[' + nowStr() + '] ' + msg + '\n', 'utf8'); } catch (e) {}
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.xlsm': 'application/vnd.ms-excel.sheet.macroEnabled.12',
  '.zip': 'application/zip', '.pdf': 'application/pdf',
  '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8'
};

function safeJoin(base, sub) {
  const p = path.normalize(path.join(base, sub));
  if (p !== base && !p.startsWith(base + path.sep)) return null; // 防目录穿越
  return p;
}

function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

function listPage(dirPath, urlPath, res) {
  let items;
  try { items = fs.readdirSync(dirPath, { withFileTypes: true }); }
  catch (e) { res.writeHead(500); res.end('Error: ' + e.message); return; }
  items.sort((a, b) => (b.isDirectory() - a.isDirectory()) || a.name.localeCompare(b.name, 'zh'));
  const parent = path.posix.dirname(urlPath.replace(/\/$/, '')) || '/';
  const up = urlPath !== '/' ? '<tr><td colspan="3"><a href="' + esc(parent === '/' ? '/' : parent + '/') + '">&#128193; ../（上一级）</a></td></tr>' : '';
  const rows = items.map(it => {
    const href = path.posix.join(urlPath, encodeURIComponent(it.name)) + (it.isDirectory() ? '/' : '');
    const icon = it.isDirectory() ? '&#128449;' : '&#128196;';
    const full = path.join(dirPath, it.name);
    let size = '';
    if (!it.isDirectory()) {
      try {
        const st = fs.statSync(full);
        size = st.size < 1024 ? st.size + ' B'
          : st.size < 1048576 ? (st.size / 1024).toFixed(1) + ' KB'
          : (st.size / 1048576).toFixed(2) + ' MB';
      } catch (e) {}
    }
    return '<tr><td>' + icon + '</td><td><a href="' + esc(href) + '">' + esc(it.name) + '</a></td><td style="color:#888">' + size + '</td></tr>';
  }).join('\n');
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end('<!DOCTYPE html><html><head><meta charset="utf-8"><title>文件服务 - ' + esc(urlPath) +
    '</title><style>body{font-family:"Microsoft YaHei",sans-serif;max-width:900px;margin:30px auto;padding:0 16px;color:#333}' +
    'h1{font-size:20px}table{width:100%;border-collapse:collapse}td{padding:6px 8px;border-bottom:1px solid #eee}' +
    'a{color:#2563eb;text-decoration:none}a:hover{text-decoration:underline}</style></head><body>' +
    '<h1>&#128231; 文件服务' + esc(urlPath) + '</h1><p style="color:#888">JSON 在 data/ 目录，图片在 img/ 目录，Excel 源文件在 excal/ 目录</p>' +
    '<table><tr><th></th><th style="text-align:left">名称</th><th style="text-align:left">大小</th></tr>' + up + rows + '</table>' +
    '</body></html>');
}

// 自动生成工具导航首页 index.html（仅当不存在时）
function ensureIndexHtml() {
  const idx = path.join(ROOT, TOOL_INDEX);
  if (fs.existsSync(idx)) return;
  const ip = (localIPs()[0]) || 'localhost';
  const html = '<!DOCTYPE html><html lang="zh"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Excel 转 JSON 文件服务</title>' +
    '<style>body{font-family:"Microsoft YaHei",sans-serif;max-width:860px;margin:0 auto;padding:40px 16px;color:#333;background:#f6f7fb}' +
    'h1{font-size:24px}p.sub{color:#888}' +
    '.grid{display:flex;gap:16px;flex-wrap:wrap;margin-top:24px}' +
    '.card{flex:1;min-width:220px;background:#fff;border-radius:10px;padding:20px;box-shadow:0 1px 4px rgba(0,0,0,.08)}' +
    '.card h2{font-size:17px;margin:0 0 8px}.card p{color:#666;font-size:13px;margin:0 0 12px}' +
    'a.btn{display:inline-block;background:#2563eb;color:#fff;padding:8px 18px;border-radius:6px;text-decoration:none;font-size:14px}' +
    'a.btn:hover{background:#1d4ed8}</style></head><body>' +
    '<h1>&#128231; Excel 转 JSON 文件服务</h1>' +
    '<p class="sub">转换结果与源文件均可在线浏览、下载。本页由文件服务自动生成。</p>' +
    '<div class="grid">' +
    '<div class="card"><h2>&#128196; JSON 数据</h2><p>每个 Excel 转出的同名 .json 文件</p><a class="btn" href="/data/">打开 data/</a></div>' +
    '<div class="card"><h2>&#128444; 图片</h2><p>从 Excel 中提取的全部图片</p><a class="btn" href="/img/">打开 img/</a></div>' +
    '<div class="card"><h2>&#128202; Excel 源文件</h2><p>待转换 / 已转换的原始 .xlsx</p><a class="btn" href="/excal/">打开 excal/</a></div>' +
    '</div></body></html>';
  try { fs.writeFileSync(idx, html); console.log('  已自动生成工具导航首页 ' + TOOL_INDEX); } catch (e) {}
}

function requestHandler(req, res) {
  let urlPath;
  try { urlPath = decodeURIComponent(req.url.split('?')[0]); }
  catch (e) { res.writeHead(400); res.end('Bad request'); return; }
  const finish = (code) => slog('访问 ' + req.socket.remoteAddress + ' ' + req.method + ' ' + urlPath + ' -> ' + code);

  // 关闭大屏浏览器：只接受本机 POST，避免内网其他机器误触
  if (urlPath === '/__close_browser') {
    const remote = req.socket.remoteAddress || '';
    const isLocal = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
    if (!isLocal || req.method !== 'POST') {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      finish(403);
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end('{"ok":true}');
    slog('收到关闭浏览器请求');
    // 让响应先回到页面，再终止浏览器进程
    setTimeout(closeKioskBrowser, 120);
    return;
  }

  // 健康检查：供启动时判断端口上是否已有本服务在运行（仅本机）
  if (urlPath === '/__ping') {
    const remote = req.socket.remoteAddress || '';
    const isLocal = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
    res.writeHead(isLocal ? 200 : 403, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(isLocal ? '{"app":"screen-static-server"}' : '{"error":"Forbidden"}');
    return;
  }

  // 防目录穿越：把 ../ 之类路径限制在服务根目录内
  const fp = safeJoin(ROOT, urlPath);
  if (!fp) { res.writeHead(403); res.end('Forbidden'); finish(403); return; }
  let st;
  try { st = fs.statSync(fp); }
  catch (e) {
    // 兜底：路径不存在时区分目录/文件给出友好页面
    if (urlPath.endsWith('/')) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<!DOCTYPE html><html><head><meta charset="utf-8"><title>404</title></head><body style="font-family:sans-serif;max-width:600px;margin:60px auto">' +
        '<h2>&#128681; 文件夹 "' + esc(urlPath) + '" 还不存在</h2>' +
        '<p>该文件夹会在转换完成或放入文件后出现。请返回 <a href="/">首页</a>。</p></body></html>');
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
    }
    finish(404);
    return;
  }
  if (st.isDirectory()) {
    if (!urlPath.endsWith('/')) { res.writeHead(301, { Location: urlPath + '/' }); res.end(); finish(301); return; }
    // 根路径：固定返回工具导航首页（index.html）
    if (urlPath === '/' && fs.existsSync(path.join(fp, TOOL_INDEX))) {
      const tf = path.join(fp, TOOL_INDEX);
      if (fs.statSync(tf).isFile()) {
        const ist = fs.statSync(tf);
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': ist.size });
        fs.createReadStream(tf).pipe(res);
        finish(200 + ' (' + TOOL_INDEX + ')');
        return;
      }
    }
    // 子目录默认文档：目录下有 index.html 则直接转发
    const idxFile = path.join(fp, 'index.html');
    if (fs.existsSync(idxFile) && fs.statSync(idxFile).isFile()) {
      const ist = fs.statSync(idxFile);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': ist.size });
      fs.createReadStream(idxFile).pipe(res);
      finish(200 + ' (index.html)');
      return;
    }
    // 没有默认文档时显示目录列表页
    listPage(fp, urlPath, res);
    finish(200 + ' (列表)');
    return;
  }
  res.writeHead(200, {
    'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream',
    'Content-Length': st.size
  });
  fs.createReadStream(fp).pipe(res);
  finish(200 + ' ' + (st.size / 1024).toFixed(0) + 'KB');
}

function localIPs() {
  const out = [];
  const ifs = os.networkInterfaces();
  for (const name in ifs) {
    for (const it of ifs[name] || []) {
      if (it.family === 'IPv4' && !it.internal) out.push(it.address);
    }
  }
  return out;
}

// 关闭本服务拉起的 kiosk 浏览器。
// 前端 window.close() 受浏览器安全策略限制，只能关脚本自己打开的窗口，
// 对 --kiosk 直接启动的页面无效，因此由服务按独立 profile 精确终止浏览器进程。
function closeKioskBrowser() {
  if (process.platform !== 'win32') {
    slog('当前平台不支持自动关闭浏览器，请手动关闭');
    return;
  }
  const ps = [
    '$procs = Get-CimInstance Win32_Process | Where-Object {',
    "  ($_.Name -eq 'chrome.exe' -or $_.Name -eq 'msedge.exe') -and",
    "  $_.CommandLine -like '*" + KIOSK_PROFILE_KEY + "*'",
    '};',
    'foreach ($p in $procs) { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue }'
  ].join(' ');
  try {
    child.exec('powershell -NoProfile -ExecutionPolicy Bypass -Command "' + ps + '"', { stdio: 'ignore' });
    slog('已发送关闭 kiosk 浏览器命令（匹配 ' + KIOSK_PROFILE_KEY + '）');
  } catch (e) {
    slog('关闭 kiosk 浏览器失败: ' + e.message);
  }
}

// 自动打开浏览器（大屏展台模式）：优先用 Edge/Chrome 的 --kiosk 全屏打开，
// 隐藏地址栏/导航栏/标签栏；找不到 Edge/Chrome 才退回系统默认浏览器。
// 调试时可用环境变量 NO_KIOSK=1 退回普通窗口。
function openBrowser(url) {
  try {
    if (process.platform !== 'win32') {
      child.exec('xdg-open "' + url + '"', { stdio: 'ignore' });
      return;
    }
    const pf = process.env.ProgramFiles || 'C:\\Program Files';
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const lad = process.env.LOCALAPPDATA || '';

    // 1) 环境变量直接指定（最高优先级，装任意盘都可在此指定）
    //    例：set "CHROME_PATH=D:\Program Files\Google\Chrome\Application\chrome.exe"
    const envChrome = (process.env.CHROME_PATH || '').replace(/^"|"$/g, '');
    const envEdge = (process.env.EDGE_PATH || '').replace(/^"|"$/g, '');

    // 2) 注册表 App Paths 反查（HKLM + HKCU），兼容自定义安装目录
    const regAppPath = name => {
      for (const hive of ['HKLM', 'HKCU']) {
        try {
          const out = child.execSync(
            'reg query "' + hive + '\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\' + name + '" /ve',
            { encoding: 'utf8' });
          const m = out && out.match(/REG_SZ\s+(.+)$/m);
          if (m) {
            const p = m[1].trim().replace(/^"|"$/g, '');
            if (fs.existsSync(p)) return p;
          }
        } catch (e) {}
      }
      return '';
    };

    // 3) 扫描所有本地盘符的常见安装子路径（兼容 D/E/F 盘自定义安装）
    const driveRoots = [];
    for (let c = 67; c <= 90; c++) { // C..Z
      const root = String.fromCharCode(c) + ':\\';
      try { if (fs.existsSync(root)) driveRoots.push(root); } catch (e) {}
    }
    const chromeSubs = [
      'Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      'Google\\Chrome\\Application\\chrome.exe',
      'Google\\Chrome\\Bin\\chrome.exe',
      'Chrome\\Application\\chrome.exe'
    ];
    const edgeSubs = [
      'Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
      'Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      'Microsoft\\Edge\\Application\\msedge.exe'
    ];
    const scanDrives = subs => {
      const found = [];
      for (const root of driveRoots) for (const s of subs) {
        const p = root + s;
        try { if (fs.existsSync(p)) found.push(p); } catch (e) {}
      }
      return found;
    };

    // 优先 Chrome（谷歌），再 Edge
    const candidates = [
      envChrome,
      regAppPath('chrome.exe'),
      ...scanDrives(chromeSubs),
      pf86 + '\\Google\\Chrome\\Application\\chrome.exe',
      pf + '\\Google\\Chrome\\Application\\chrome.exe',
      lad + '\\Google\\Chrome\\Application\\chrome.exe',
      lad + '\\Google\\Chrome\\Bin\\chrome.exe',
      envEdge,
      regAppPath('msedge.exe'),
      ...scanDrives(edgeSubs),
      pf86 + '\\Microsoft\\Edge\\Application\\msedge.exe',
      pf + '\\Microsoft\\Edge\\Application\\msedge.exe',
      lad + '\\Microsoft\\Edge\\Application\\msedge.exe'
    ];
    const exe = candidates.find(p => p && fs.existsSync(p));
    const noKiosk = /^(1|true|yes)$/i.test(process.env.NO_KIOSK || '');

    if (exe && !noKiosk) {
      // 独立配置目录：确保浏览器已有普通窗口在运行时，--kiosk 仍能独立生效
      const profile = path.join(os.tmpdir(), KIOSK_PROFILE_KEY);
      const args = '--kiosk --new-window --no-first-run --no-default-browser-check' +
        ' --disable-infobars --disable-session-crashed-bubble' +
        ' --user-data-dir="' + profile + '"';
      child.exec('"' + exe + '" ' + args + ' "' + url + '"', { stdio: 'ignore' });
      slog('已以全屏展台模式打开（无地址栏/导航栏/标签栏）: ' + url);
      slog('（使用: ' + exe + '；按 Esc 或 Alt+F4 退出全屏）');
      return;
    }
    if (exe) {
      child.exec('"' + exe + '" "' + url + '"', { stdio: 'ignore' });
      slog('已打开浏览器: ' + url);
      return;
    }
    // 未找到 Edge/Chrome：退回系统默认浏览器
    child.exec('start "" "' + url + '"', { stdio: 'ignore' });
    slog('未找到 Edge/Chrome，已用系统默认浏览器打开: ' + url);
  } catch (e) {
    slog('自动打开浏览器失败（不影响服务）: ' + e.message);
    slog('请手动访问: ' + url);
  }
}

function startService(port) {
  const server = http.createServer((req, res) => requestHandler(req, res));
  server.on('error', e => {
    if (e.code !== 'EADDRINUSE') {
      slog('[错误] ' + e.message);
      process.exit(1);
      return;
    }
    const next = port + 1;
    if (port - BASE_PORT >= MAX_PORT_TRY - 1) {
      slog('[错误] 端口 ' + BASE_PORT + ' ~ ' + port + ' 均被占用（已尝试 ' + MAX_PORT_TRY + ' 个）。');
      slog('       请关闭占用端口的程序，或把 BAT 最后一行改为其它端口，例如: node scripts\\server.cjs 9090');
      process.exit(1);
      return;
    }
    slog('[提示] 端口 ' + port + ' 被占用，自动改用 ' + next + ' ...');
    startService(next);
  });
  server.listen(port, () => {
    PORT = port;
    ensureIndexHtml();
    // 自动化测试可用 NO_BROWSER=1 只起服务、不弹浏览器
    const noBrowser = /^(1|true|yes)$/i.test(process.env.NO_BROWSER || '');
    slog('==============================================');
    slog('文件服务已启动（端口 ' + PORT + '）');
    slog('本机访问:   http://localhost:' + PORT + '/');
    const ips = localIPs();
    if (ips.length) {
      slog('内网同事请访问:');
      ips.forEach(ip => slog('    http://' + ip + ':' + PORT + '/'));
    }
    slog('按 Ctrl+C 停止服务');
    slog('==============================================');
    if (!noBrowser) openBrowser('http://localhost:' + PORT + '/');
  });
}

// 探测指定端口是否已有本服务在跑：重复双击 bat 时直接复用，不再起第二个服务。
function pingPort(port) {
  return new Promise(resolve => {
    const req = http.get({ host: '127.0.0.1', port, path: '/__ping', timeout: 800 }, res => {
      let body = '';
      res.on('data', c => { body += c; });
      res.on('end', () => resolve(res.statusCode === 200 && body.indexOf('screen-static-server') !== -1));
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

const BASE_PORT = PORT;
const MAX_PORT_TRY = 20;
pingPort(BASE_PORT).then(alive => {
  const noBrowser = /^(1|true|yes)$/i.test(process.env.NO_BROWSER || '');
  if (alive) {
    slog('端口 ' + BASE_PORT + ' 已有大屏服务在运行，直接复用，不重复启动。');
    if (!noBrowser) openBrowser('http://localhost:' + BASE_PORT + '/');
    return;
  }
  startService(BASE_PORT);
});
