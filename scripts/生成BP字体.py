# -*- coding: utf-8 -*-
"""生成手绘汇报页（AI 电商 BP、战略与文化）共用的内嵌字体：页面模板/BP字体.css。

页面文字有较大改动（出现新的汉字）后重新运行；不运行也不影响构建，缺的字会回退到系统楷体。

准备（仅本脚本需要，网站构建本身不依赖它们）：
    pip install fonttools brotli
    npm pack @fontsource/zcool-kuaile lxgw-wenkai-webfont   # 下载两个 .tgz
    mkdir kuaile wenkai
    tar -xzf fontsource-zcool-kuaile-*.tgz -C kuaile
    tar -xzf lxgw-wenkai-webfont-*.tgz -C wenkai

运行：
    python scripts/生成BP字体.py --kuaile kuaile/package/files --wenkai wenkai/package/files

两款字体（站酷快乐体 ZCOOL KuaiLe、霞鹜文楷 LXGW WenKai）均为 SIL OFL 1.1 授权，可嵌入分发。
"""
from pathlib import Path
import argparse
import base64
import io
import tempfile

from fontTools import subset
from fontTools.merge import Merger
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
# 页面上会出现文字的来源文件；交互脚本里的提示语也要算进去。
SOURCES = ['页面模板/AI电商BP.html', 'AI电商BP交互.js', '页面模板/板块配置.json', '数据/AI电商BP/BP测算假设.json',
           '页面模板/战略与文化.html', '战略与文化交互.js', '数据/战略与文化/增长路径.json']
EXTRA = ('电商商业研究打印存返回项目入口翻页重播请启用查看规模表与收益试算示意图节点其余内容可直接阅读本页无需联网'
         '，。、；：？！「」『』（）《》—–−·…→←↑↓↻×÷≈≠％%‰＋+¥￥〜~“”万元亿千百十零一二三四五六七八九个条次天月年人每')


def needed_chars():
    text = ''.join((ROOT / rel).read_text(encoding='utf-8') for rel in SOURCES) + EXTRA
    text += ''.join(chr(code) for code in range(0x20, 0x7f))
    return sorted({ord(ch) for ch in text if ch not in '\n\r\t'})


def build(files, chars, label):
    """字体包按 unicode-range 拆成多个文件：逐个取子集，再合并成一个 woff2。"""
    parts, covered = [], set()
    for path in files:
        font = TTFont(path)
        hit = [code for code in chars if code in font.getBestCmap() and code not in covered]
        if not hit:
            continue
        covered.update(hit)
        options = subset.Options()
        options.layout_features = []
        options.name_IDs = [1, 2]
        options.notdef_outline = True
        options.hinting = False
        options.drop_tables += ['DSIG', 'GSUB', 'GPOS', 'GDEF', 'vhea', 'vmtx', 'VORG', 'FFTM', 'feat', 'morx']
        subsetter = subset.Subsetter(options)
        subsetter.populate(unicodes=hit)
        subsetter.subset(font)
        font.flavor = None
        buffer = io.BytesIO()
        font.save(buffer)
        parts.append(buffer.getvalue())
    if not parts:
        raise SystemExit(f'{label}：没有找到可用的字体文件')
    missing = ''.join(chr(code) for code in chars if code not in covered)
    print(f'{label}：覆盖 {len(covered)} / {len(chars)} 个字符' + (f'，缺：{missing}（回退到系统字体）' if missing else ''))
    with tempfile.TemporaryDirectory() as folder:
        paths = []
        for index, content in enumerate(parts):
            target = Path(folder) / f'{index}.ttf'
            target.write_bytes(content)
            paths.append(str(target))
        merged = TTFont(paths[0]) if len(paths) == 1 else Merger().merge(paths)
        merged.flavor = 'woff2'
        output = io.BytesIO()
        merged.save(output)
    return base64.b64encode(output.getvalue()).decode()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--kuaile', type=Path, required=True, help='@fontsource/zcool-kuaile 的 files 目录')
    parser.add_argument('--wenkai', type=Path, required=True, help='lxgw-wenkai-webfont 的 files 目录')
    args = parser.parse_args()
    chars = needed_chars()
    kuaile = build(sorted(args.kuaile.glob('*-400-normal.woff2')), chars, 'Kuaile')
    wenkai = build(sorted(args.wenkai.glob('lxgwwenkai-regular-subset-*.woff2')), chars, 'WenKai')
    css = ('/* 由 scripts/生成BP字体.py 生成：站酷快乐体（ZCOOL KuaiLe）与霞鹜文楷（LXGW WenKai）的页面用字子集，'
           '均为 SIL OFL 1.1 授权。请勿手工编辑。 */\n'
           f"@font-face{{font-family:'Kuaile';src:url(data:font/woff2;base64,{kuaile}) format('woff2');font-display:block}}\n"
           f"@font-face{{font-family:'WenKai';src:url(data:font/woff2;base64,{wenkai}) format('woff2');font-display:block}}\n")
    target = ROOT / '页面模板' / 'BP字体.css'
    target.write_text(css, encoding='utf-8')
    print(f'已生成：{target.relative_to(ROOT)} ({len(css):,} bytes)')
