// pullFiles.cjs —— 逐文件实时拉取：每拉取一个文件，立即在 CMD 打印一行并写入 run_log.txt
// 用法（在 public 根执行）: node scripts\pullFiles.cjs <源路径(文件夹或单个文件)> <目标文件夹> <扩展名,逗号分隔>
// 例:   node scripts\pullFiles.cjs "D:\共享\报表" excal xlsx,xlsm
//       node scripts\pullFiles.cjs "D:\共享\报表" ppt   ppt,pptx,pptm
// 说明：先清空目标文件夹（保留目录本身），再逐个复制并实时打印进度，不集中罗列清单。
const fs = require('fs');
const path = require('path');

const srcArg = process.argv[2] || '';
const dstName = process.argv[3] || '';
const exts = (process.argv[4] || '')
  .split(',').map(s => s.trim().toLowerCase().replace(/^\./, '')).filter(Boolean);

const LOG_FILE = path.join(__dirname, 'run_log.txt'); // 日志跟随脚本所在 scripts 目录

function ts() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
    ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
}
function log(msg) {
  console.log(msg);
  try { fs.appendFileSync(LOG_FILE, '[' + ts() + '] ' + msg + '\n', 'utf8'); } catch (e) {}
}
function clearDir(dir) {
  if (!fs.existsSync(dir)) return 0;
  let n = 0;
  for (const e of fs.readdirSync(dir)) {
    fs.rmSync(path.join(dir, e), { recursive: true, force: true });
    n++;
  }
  return n;
}
function collect(dir, out) {
  let ents;
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
  ents.sort((a, b) => a.name.localeCompare(b.name, 'zh'));
  for (const it of ents) {
    if (it.name.startsWith('~$') || it.name.startsWith('.')) continue;
    const full = path.join(dir, it.name);
    if (it.isDirectory()) collect(full, out);
    else if (exts.includes(path.extname(it.name).toLowerCase().replace(/^\./, ''))) out.push(full);
  }
}

(async () => {
  if (!srcArg) { log('[提示] 源路径为空，跳过拉取。'); process.exit(0); }
  if (!fs.existsSync(srcArg)) {
    log('[ERROR] 源路径不存在: ' + srcArg);
    process.exit(2);
  }

  const dst = path.resolve(dstName);
  const isFile = fs.statSync(srcArg).isFile();
  let files = [];
  if (isFile) {
    if (exts.length && !exts.includes(path.extname(srcArg).toLowerCase().replace(/^\./, ''))) {
      log('[提示] 单文件扩展名不匹配，跳过: ' + srcArg);
      process.exit(0);
    }
    files = [srcArg];
  } else {
    collect(srcArg, files);
  }

  fs.mkdirSync(dst, { recursive: true });
  const removed = clearDir(dst);
  log('拉取: 目标 ' + dstName + '\\ 已清空旧内容 ' + removed + ' 项');
  log('拉取: 从 ' + srcArg + ' 发现 ' + files.length + ' 个待拉取文件');

  const total = files.length;
  let ok = 0, fail = 0;
  for (let i = 0; i < total; i++) {
    const f = files[i];
    const rel = isFile ? path.basename(f) : path.relative(srcArg, f);
    const target = path.join(dst, rel);
    try {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(f, target);
      ok++;
      log('[' + (i + 1) + '/' + total + '] 拉取 OK: ' + rel);
    } catch (e) {
      fail++;
      log('[' + (i + 1) + '/' + total + '] 拉取 FAIL: ' + rel + ' - ' + (e && e.message ? e.message : e));
    }
  }
  log('拉取完成: 成功 ' + ok + ' / 失败 ' + fail);
  process.exit(fail > 0 ? 2 : 0);
})().catch(e => {
  log('[致命] ' + (e && e.stack ? e.stack : String(e)));
  process.exit(1);
});
