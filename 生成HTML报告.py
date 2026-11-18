# -*- coding: utf-8 -*-
"""Build an offline research entrance, business reports and a cost module."""
from pathlib import Path
from html import escape
import argparse
import json

ROOT = Path(__file__).resolve().parent
TEMPLATES = ROOT / '页面模板'
MODES = {
    'finance': {
        'name': '当前模式', 'nav_label': '星迹模式', 'number': '第一板块', 'folder': '当前模式',
        'status': '现有业务',
        'description': '沿用现有 AI 电商视频售卖业务，查看独立财务数据、三方收益与定价模型。',
        'nav': [('overview', '业务模式'), ('finance', '财务模型'), ('pricing', '定价边界'),
                ('actions', '验证计划'), ('sources', '口径与资料')],
    },
    'accessible': {
        'name': '无障碍模式', 'nav_label': '万域 AI 电商模式', 'number': '第二板块', 'folder': '无障碍模式',
        'status': '仅广告收益分成',
        'description': '仅按约定比例参与广告收益分成，独立填写广告收入和比例。',
        'nav': [('overview', '合作模式'), ('simulator', '分成试算'), ('sources', '结算口径')],
    },
    'costs': {
        'name': '成本模块', 'number': '第三板块', 'folder': '成本模块',
        'status': '生产成本与设备分摊',
        'description': '分别测算仅AI Token、固定月费与设备分摊，并展示含固定5G机房带宽的合并成本。',
        'nav': [('overview', '成本拆分'), ('equipment', '设备分摊'), ('simulator', '参数测算'),
                ('cloud', '云资源分类'), ('sources', '口径与资料')],
    },
}


def read(path):
    return path.read_text(encoding='utf-8')


def load_data(mode):
    """Each report loads only files owned by its business mode."""
    config = MODES[mode]
    folder = ROOT / '数据' / config['folder']
    data = {'mode': mode, 'name': config['name'], 'status': config['status']}
    if mode == 'finance':
        data['finance'] = json.loads(read(folder / '财务模型输入.json'))
        names = ['财务模型整理.md']
    elif mode == 'accessible':
        data['sharing'] = json.loads(read(folder / '广告分成设置.json'))
        names = ['方案整理.md']
    else:
        data['costs'] = json.loads(read(folder / '成本测算输入.json'))
        names = ['成本测算说明.md']
    data['originals'] = {name: read(folder / name) for name in names}
    return data


def document(title, description, body, mode=None, script=''):
    style = read(TEMPLATES / '报告样式.css')
    mode_attr = f' data-mode="{mode}"' if mode else ''
    return f'''<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="description" content="{escape(description, quote=True)}">
<title>{escape(title)} · AI 电商商业研究</title>
<style>{style}</style>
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


def report(mode):
    config = MODES[mode]
    nav = ''.join(f'<a href="#{target}">{name}</a>' for target, name in config['nav'])
    switch = mode_switch(mode)
    body = f'''<noscript><div class="noscript">请启用 JavaScript 查看图表与交互测算。资料可直接阅读，本报告无需联网。</div></noscript>
<header class="topbar"><div class="topinner"><a class="brand" href="AI电商商业报告.html" aria-label="返回项目入口"><span class="brand-mark">AI</span> 电商商业研究</a>{switch}<button class="btn" id="printBtn" aria-label="打印 / 保存 PDF" title="打印 / 保存 PDF">打印 / 保存 PDF ↗</button></div><div class="modebar"><div class="mode-inner"><a class="mode-page-link" href="AI电商商业报告.html">← 项目入口</a><div class="mode-label">正在查看<b>{config['number']} / {config['status']}</b></div><nav class="nav" aria-label="本板块章节">{nav}</nav></div></div><div class="progress" id="readProgress"></div></header>
<main class="shell" id="top">{read(TEMPLATES / (config['name'] + '.html'))}</main>
<footer class="footer"><div class="shell footer-inner"><strong>AI 电商 · {config['name']}</strong><span>{config['number']} · {config['status']} · 独立资料与模型</span><span>2026.11.18 / CNY</span></div></footer><button class="back-top" id="backTop" aria-label="回到顶部">↑</button><div class="tooltip" id="tooltip" role="tooltip"></div>'''
    payload = json.dumps(load_data(mode), ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    js = read(ROOT / '报告交互.js') + '\n' + read(ROOT / (config['name'] + '交互.js'))
    script = f'<script id="report-data" type="application/json">{payload}</script>\n<script>\n\'use strict\';\n{js}\n</script>'
    return document(config['name'], config['description'], body, mode=mode, script=script)


def write(name, output):
    target = ROOT / name
    target.write_text(output, encoding='utf-8')
    print(f'已生成：{target.name} ({target.stat().st_size:,} bytes)')


def build(mode='all'):
    if mode == 'all':
        entrance = document('项目入口', 'AI 电商商业研究：当前模式、无障碍模式与独立成本模块。', read(TEMPLATES / '项目入口.html').replace('{{MODE_SWITCH}}', mode_switch()))
        write('AI电商商业报告.html', entrance)
        write('index.html', entrance)
    for key in MODES if mode == 'all' else [mode]:
        write(MODES[key]['name'] + '.html', report(key))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--mode', choices=['all', *MODES], default='all', help='可单独重建任一板块')
    build(parser.parse_args().mode)
