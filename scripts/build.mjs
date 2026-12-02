import { readFileSync, mkdirSync, writeFileSync, renameSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const escape = (text) => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#x27;');

export function renderSite(root = ROOT) {
  const read = (...parts) => readFileSync(join(root, ...parts), 'utf8');
  const json = (...parts) => JSON.parse(read(...parts));
  const modes = json('页面模板', '板块配置.json');
  const style = read('页面模板', '报告样式.css');
  const files = new Map();
  const switcher = (mode) => '<nav class="mode-switch" aria-label="切换研究板块">' +
    Object.entries(modes).map(([key, item]) => `<a href="${item.name}.html"${key === mode ? ' aria-current="page"' : ''}>${item.nav_label || item.name}</a>`).join('') + '</nav>';
  const document = (title, description, body, mode, script = '') => `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="description" content="${escape(description)}">
<title>${escape(title)} · AI 电商商业研究</title>
${modes[mode]?.layout === 'deck'
    // 手绘汇报版使用独立样式与内嵌字体，不加载通用报告样式。
    ? `<script>document.documentElement.classList.add('js')</script>\n<style>${read('页面模板', 'BP字体.css')}${read('页面模板', 'BP样式.css')}${modes[mode].style ? read('页面模板', modes[mode].style) : ''}</style>`
    : `<style>${style}${mode === 'scale' ? read('页面模板', '规模成本样式.css') : ''}</style>`}
</head>
<body${mode ? ` data-mode="${mode}"` : ''}>
${body}
${script}
</body>
</html>
`;
  const entrance = document('项目入口', 'AI 电商商业研究：星迹模式、万域 AI 电商与独立成本模块。',
    read('页面模板', '项目入口.html').replaceAll('{{MODE_SWITCH}}', switcher()));
  files.set('index.html', Buffer.from(entrance));
  files.set('AI电商商业报告.html', Buffer.from(entrance));
  for (const [mode, config] of Object.entries(modes)) {
    const folder = ['数据', config.folder];
    const data = { mode, name: config.display_name || config.name, status: config.status };
    if (config.layout === 'deck') {
      // 手绘汇报版式：各页自己的「…交互.js」后面接共用的翻页脚本「汇报版交互.js」。
      if (mode === 'bp') {
        // AI 电商 BP：用星迹财务输入与本板块假设计算三方收益。
        data.finance = json('数据', '当前模式', '财务模型输入.json');
        data.bp = json(...folder, 'BP测算假设.json');
      } else if (mode === 'strategy') {
        // 战略与文化：增长路径的人数目标与节点试算的示例假设。
        data.growth = json(...folder, '增长路径.json');
      } else {
        throw new Error(`未知汇报页：${mode}`);
      }
      const body = `<noscript><div class="noscript">请启用 JavaScript 查看${config.noscript_hint || '规模表与收益试算'}；其余内容可直接阅读，本页无需联网。</div></noscript>
<header class="topbar"><div class="topinner"><a class="brand" href="AI电商商业报告.html" aria-label="返回项目入口"><span class="brand-mark">AI</span> 电商商业研究</a>${switcher(mode)}<button class="btn" id="printBtn" type="button" title="打印 / 保存 PDF">打印 / 存 PDF</button></div></header>
<main>${read('页面模板', config.name + '.html')}</main>
<nav class="dots" id="dots" aria-label="页面导航"></nav>
<div class="pager"><span id="pg"></span><small>← → 翻页 · R 重播</small></div>`;
      const payload = JSON.stringify(data).replaceAll('</', '<\\/');
      const script = `<script id="report-data" type="application/json">${payload}</script>\n<script>\n'use strict';\n${read(config.name + '交互.js')}\n${read('汇报版交互.js')}\n</script>`;
      files.set(config.name + '.html', Buffer.from(document(config.display_name || config.name, config.description, body, mode, script)));
      continue;
    }
    let originals;
    if (mode === 'finance') {
      data.finance = json(...folder, '财务模型输入.json');
      originals = ['财务模型整理.md'];
    } else if (mode === 'accessible') {
      data.sharing = json(...folder, '广告分成设置.json');
      data.ads = json('数据', '万域AI电商', '广告经营模型.json');
      data.research = read('数据', '万域AI电商', '广告经营测算说明.md');
      originals = ['方案整理.md'];
    } else if (mode === 'costs') {
      data.costs = json(...folder, '成本测算输入.json');
      originals = ['成本测算说明.md'];
    } else if (mode === 'scale') {
      data.costs = json('数据', '成本模块', '成本测算输入.json');
      data.scale = json('数据', '成本模块', '规模成本假设.json');
      originals = ['规模成本说明.md'];
    } else {
      throw new Error(`未知板块：${mode}`);
    }
    data.originals = Object.fromEntries(originals.map((name) => [name, read(...folder, name)]));
    const nav = config.nav.map(([target, name]) => `<a href="#${target}">${name}</a>`).join('');
    const body = `<noscript><div class="noscript">请启用 JavaScript 查看图表与交互测算。资料可直接阅读，本报告无需联网。</div></noscript>
<header class="topbar"><div class="topinner"><a class="brand" href="AI电商商业报告.html" aria-label="返回项目入口"><span class="brand-mark">AI</span> 电商商业研究</a>${switcher(mode)}<button class="btn" id="printBtn" aria-label="打印 / 保存 PDF" title="打印 / 保存 PDF">打印 / 保存 PDF ↗</button></div><div class="modebar"><div class="mode-inner"><a class="mode-page-link" href="AI电商商业报告.html">← 项目入口</a><div class="mode-label">正在查看<b>${config.number} / ${config.status}</b></div><nav class="nav" aria-label="本板块章节">${nav}</nav></div></div><div class="progress" id="readProgress"></div></header>
<main class="shell" id="top">${read('页面模板', config.name + '.html')}</main>
<footer class="footer"><div class="shell footer-inner"><strong>AI 电商 · ${config.display_name || config.name}</strong><span>${config.number} · ${config.status} · 独立资料与模型</span><span>${['costs', 'scale'].includes(mode) ? data.costs.reviewed_at.replaceAll('-', '.') : mode === 'accessible' ? '2026.11.19' : '2026.11.18'} / CNY</span></div></footer><button class="back-top" id="backTop" aria-label="回到顶部">↑</button><div class="tooltip" id="tooltip" role="tooltip"></div>`;
    const payload = JSON.stringify(data).replaceAll('</', '<\\/');
    const js = read('报告交互.js') + '\n' + read(config.name + '交互.js');
    const script = `<script id="report-data" type="application/json">${payload}</script>\n<script>\n'use strict';\n${js}\n</script>`;
    files.set(config.name + '.html', Buffer.from(document(config.display_name || config.name, config.description, body, mode, script)));
    for (const asset of config.downloads || []) {
      files.set(asset, readFileSync(join(root, asset)));
    }
  }
  return files;
}

export function publishSite(files, outputDir = join(ROOT, 'dist')) {
  for (const [relative, content] of files) {
    const target = join(outputDir, relative);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target + '.tmp', content);
    renameSync(target + '.tmp', target);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || args[0] !== '--output-dir')) {
    throw new Error('用法：node scripts/build.mjs [--output-dir dist]');
  }
  const outputDir = args[1] ? resolve(args[1]) : join(ROOT, 'dist');
  const files = renderSite();
  publishSite(files, outputDir);
  console.log(`已生成 ${files.size} 个网站文件：${outputDir}`);
}
