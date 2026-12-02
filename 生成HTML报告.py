# -*- coding: utf-8 -*-
"""Build the research pages for offline reading or static web hosting."""
from pathlib import Path
from html import escape
import argparse
import json
import shutil

ROOT = Path(__file__).resolve().parent
TEMPLATES = ROOT / '页面模板'
MODES = json.loads((TEMPLATES / '板块配置.json').read_text(encoding='utf-8'))

# 只发布页面明确提供下载的文件，不将整个资料目录开放到 Web。
DOWNLOADS = {key: [Path(path) for path in config.get('downloads', [])]
             for key, config in MODES.items()}


def read(path):
    return path.read_text(encoding='utf-8')


def load_data(mode):
    """Each report loads only files owned by its business mode."""
    config = MODES[mode]
    folder = ROOT / '数据' / config['folder']
    data = {'mode': mode, 'name': config.get('display_name', config['name']), 'status': config['status']}
    if mode == 'finance':
        data['finance'] = json.loads(read(folder / '财务模型输入.json'))
        names = ['财务模型整理.md']
    elif mode == 'accessible':
        data['sharing'] = json.loads(read(folder / '广告分成设置.json'))
        data['ads'] = json.loads(read(ROOT / '数据' / '万域AI电商' / '广告经营模型.json'))
        names = ['方案整理.md']
        data['research'] = read(ROOT / '数据' / '万域AI电商' / '广告经营测算说明.md')
    elif mode == 'scale':
        data['costs'] = json.loads(read(folder / '成本测算输入.json'))
        data['scale'] = json.loads(read(folder / '规模成本假设.json'))
        names = ['规模成本说明.md']
    else:
        data['costs'] = json.loads(read(folder / '成本测算输入.json'))
        names = ['成本测算说明.md']
    data['originals'] = {name: read(folder / name) for name in names}
    return data


def document(title, description, body, mode=None, script=''):
    head = ''
    if MODES.get(mode, {}).get('layout') == 'deck':
        # 手绘汇报版使用独立样式与内嵌字体，不加载通用报告样式。
        head = "<script>document.documentElement.classList.add('js')</script>\n"
        style = read(TEMPLATES / 'BP字体.css') + read(TEMPLATES / 'BP样式.css')
    else:
        style = read(TEMPLATES / '报告样式.css')
        if mode == 'scale':
            style += read(TEMPLATES / '规模成本样式.css')
    mode_attr = f' data-mode="{mode}"' if mode else ''
    return f'''<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="description" content="{escape(description, quote=True)}">
<title>{escape(title)} · AI 电商商业研究</title>
{head}<style>{style}</style>
</head>
<body{mode_attr}>
{body}
{script}
</body>
</html>
'''



def mode_switch(mode=None):
    links = ''.join(
        f'<a href="{item["name"]}.html"' + (' aria-current="page"' if key == mode else '')
        + f'>{item.get("nav_label", item["name"])}</a>'
        for key, item in MODES.items()
    )
    return f'<nav class="mode-switch" aria-label="切换研究板块">{links}</nav>'


def deck(mode):
    """AI 电商 BP：用星迹财务输入与本板块假设计算三方收益，整页为手绘汇报版式。"""
    config = MODES[mode]
    name = config.get('display_name', config['name'])
    data = {'mode': mode, 'name': name, 'status': config['status'],
            'finance': json.loads(read(ROOT / '数据' / '当前模式' / '财务模型输入.json')),
            'bp': json.loads(read(ROOT / '数据' / config['folder'] / 'BP测算假设.json'))}
    body = f'''<noscript><div class="noscript">请启用 JavaScript 查看规模表与收益试算；其余内容可直接阅读，本页无需联网。</div></noscript>
<header class="topbar"><div class="topinner"><a class="brand" href="AI电商商业报告.html" aria-label="返回项目入口"><span class="brand-mark">AI</span> 电商商业研究</a>{mode_switch(mode)}<button class="btn" id="printBtn" type="button" title="打印 / 保存 PDF">打印 / 存 PDF</button></div></header>
<main>{read(TEMPLATES / (config['name'] + '.html'))}</main>
<nav class="dots" id="dots" aria-label="页面导航"></nav>
<div class="pager"><span id="pg"></span><small>← → 翻页 · R 重播</small></div>'''
    payload = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    js = read(ROOT / (config['name'] + '交互.js'))
    script = f'<script id="report-data" type="application/json">{payload}</script>\n<script>\n\'use strict\';\n{js}\n</script>'
    return document(name, config['description'], body, mode=mode, script=script)


def report(mode):
    config = MODES[mode]
    if config.get('layout') == 'deck':
        return deck(mode)
    nav = ''.join(f'<a href="#{target}">{name}</a>' for target, name in config['nav'])
    switch = mode_switch(mode)
    body = f'''<noscript><div class="noscript">请启用 JavaScript 查看图表与交互测算。资料可直接阅读，本报告无需联网。</div></noscript>
<header class="topbar"><div class="topinner"><a class="brand" href="AI电商商业报告.html" aria-label="返回项目入口"><span class="brand-mark">AI</span> 电商商业研究</a>{switch}<button class="btn" id="printBtn" aria-label="打印 / 保存 PDF" title="打印 / 保存 PDF">打印 / 保存 PDF ↗</button></div><div class="modebar"><div class="mode-inner"><a class="mode-page-link" href="AI电商商业报告.html">← 项目入口</a><div class="mode-label">正在查看<b>{config['number']} / {config['status']}</b></div><nav class="nav" aria-label="本板块章节">{nav}</nav></div></div><div class="progress" id="readProgress"></div></header>
<main class="shell" id="top">{read(TEMPLATES / (config['name'] + '.html'))}</main>
<footer class="footer"><div class="shell footer-inner"><strong>AI 电商 · {config.get('display_name', config['name'])}</strong><span>{config['number']} · {config['status']} · 独立资料与模型</span><span>{'2026.11.19' if mode in ('accessible', 'costs', 'scale') else '2026.11.18'} / CNY</span></div></footer><button class="back-top" id="backTop" aria-label="回到顶部">↑</button><div class="tooltip" id="tooltip" role="tooltip"></div>'''
    payload = json.dumps(load_data(mode), ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    js = read(ROOT / '报告交互.js') + '\n' + read(ROOT / (config['name'] + '交互.js'))
    script = f'<script id="report-data" type="application/json">{payload}</script>\n<script>\n\'use strict\';\n{js}\n</script>'
    return document(config.get('display_name', config['name']), config['description'], body, mode=mode, script=script)


def write(name, output, output_dir=ROOT):
    target = output_dir / name
    target.write_text(output, encoding='utf-8')
    print(f'已生成：{target.name} ({target.stat().st_size:,} bytes)')


def build(mode='all', output_dir=None):
    output_dir = Path(output_dir).resolve() if output_dir is not None else ROOT
    output_dir.mkdir(parents=True, exist_ok=True)
    if mode == 'all':
        entrance = document('项目入口', 'AI 电商商业研究：星迹模式、万域 AI 电商与独立成本模块。', read(TEMPLATES / '项目入口.html').replace('{{MODE_SWITCH}}', mode_switch()))
        write('AI电商商业报告.html', entrance, output_dir)
        write('index.html', entrance, output_dir)
    for key in MODES if mode == 'all' else [mode]:
        write(MODES[key]['name'] + '.html', report(key), output_dir)
        for relative_path in DOWNLOADS.get(key, []):
            source = ROOT / relative_path
            target = output_dir / relative_path
            if target.resolve() != source.resolve():
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(source, target)
                print(f'已复制下载文件：{relative_path}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--mode', choices=['all', *MODES], default='all', help='可单独重建任一板块')
    parser.add_argument('--output-dir', type=Path, help='网站输出目录，例如 dist；默认仍生成到项目根目录')
    args = parser.parse_args()
    build(args.mode, args.output_dir)
