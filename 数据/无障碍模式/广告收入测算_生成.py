"""Rebuild the advertising model's CSV, JSON, report, and portable SVG chart."""
from pathlib import Path
from math import isclose
from html import escape
import csv
import json

ROOT = Path(__file__).resolve().parent
TIERS = [1000, 5000, 10000, 50000, 100000, 200000, 500000, 1000000]
SCENARIOS = [
    dict(name="保守", videos=2, imports=.5, ai=.2, exports=1, trigger=.60, fill=.75, show=.85, cap=6, ecpm=[10, 20, 25]),
    dict(name="基准", videos=5, imports=.7, ai=.4, exports=1, trigger=.75, fill=.85, show=.90, cap=10, ecpm=[20, 40, 50]),
    dict(name="乐观", videos=10, imports=1, ai=.6, exports=1, trigger=.85, fill=.95, show=.95, cap=12, ecpm=[30, 60, 80]),
]


def calculate(s, producing=1, eligible=1, settlement=1):
    ops = [s["imports"], s["ai"], s["exports"]]
    raw_requests = s["videos"] * sum(ops) * s["trigger"]
    cap_factor = min(1, s["cap"] / raw_requests) if raw_requests else 0
    impressions = [s["videos"] * op * s["trigger"] * cap_factor * s["fill"] * s["show"] for op in ops]
    revenues = [impression * ecpm / 1000 * producing * eligible * settlement for impression, ecpm in zip(impressions, s["ecpm"])]
    return dict(requests=min(raw_requests, s["cap"]), cap_factor=cap_factor,
                impressions=impressions, shown=sum(impressions), revenues=revenues,
                arpdau=sum(revenues), per_video=sum(revenues) / (s["videos"] * producing) if s["videos"] and producing else 0,
                weighted_ecpm=sum(op * ecpm for op, ecpm in zip(ops, s["ecpm"])) / sum(ops) if sum(ops) else 0)


RESULTS = [calculate(s) for s in SCENARIOS]
# Independent arithmetic checks, zero exposure, and frequency cap behavior.
assert isclose(RESULTS[0]["arpdau"], .02601)
assert isclose(RESULTS[1]["arpdau"], .2295)
assert isclose(RESULTS[1]["shown"], 6.024375)
assert isclose(RESULTS[1]["revenues"][2] / RESULTS[1]["arpdau"], .625)
assert isclose(RESULTS[2]["arpdau"], 12 * .95 * .95 * (146 / 2.6) / 1000)
assert calculate(SCENARIOS[1], producing=0)["arpdau"] == 0
assert calculate(SCENARIOS[1], eligible=0)["arpdau"] == 0
assert calculate({**SCENARIOS[1], "cap": 0})["arpdau"] == 0
assert isclose(calculate(SCENARIOS[1], producing=.6, eligible=.8)["arpdau"], .2295 * .6 * .8)
assert isclose(calculate({**SCENARIOS[1], "videos": 10})["arpdau"], calculate({**SCENARIOS[1], "videos": 20})["arpdau"])
for s, r in zip(SCENARIOS, RESULTS):
    assert r["requests"] <= s["cap"]
    assert isclose(sum(r["revenues"]), r["arpdau"])
    assert isclose(r["shown"] * r["weighted_ecpm"] / 1000, r["arpdau"])

SOURCES = [
    {"name": "穿山甲：数据指标含义", "url": "https://www.csjplatform.com/supportcenter/5430", "supports": "eCPM 公式、请求 / 填充 / 展示漏斗、预估收益口径"},
    {"name": "穿山甲：基础变现", "url": "https://www.csjplatform.com/basic-monetization", "supports": "激励视频由用户主动选择并取得奖励"},
    {"name": "穿山甲：用户条款的广告样式说明", "url": "https://www.csjplatform.com/en/terms", "supports": "全屏广告自然停顿场景及激励广告的自愿观看"},
    {"name": "穿山甲开发者：常见问题", "url": "https://www.csjdeveloper.com/en/supportcenter/28693", "supports": "特定 APP 的 eCPM 需接入后测试，无法提前保证"},
    {"name": "Taku：其他数据问题排查及优化", "url": "https://help.takuad.com/docs/SxzgbM", "supports": "产品间单价、填充差异；预加载、聚合多广告源与用户展示的口径"},
]
model = dict(date="2026-11-18", currency="CNY", audience="中国大陆", user_basis="DAU", days_per_month=30,
             producing_share=1, ad_eligible_share=1, settlement_factor=1, scenarios=SCENARIOS, results=RESULTS,
             tiers=TIERS, sources=SOURCES,
             qualification="经营假设；不是市场报价、平台保证收益或统计置信区间。尚未扣成本及税费。",
             frequency_method="按平均用户计算，触达请求上限时三个入口同比压缩；实际应按逐用户分布复算。")
(ROOT / "广告收入测算_参数.json").write_text(json.dumps(model, ensure_ascii=False, indent=2), encoding="utf-8")
with (ROOT / "广告收入测算.csv").open("w", encoding="utf-8-sig", newline="") as f:
    writer = csv.writer(f)
    writer.writerow(["日活用户_人", "保守_日收入_元", "基准_日收入_元", "乐观_日收入_元", "保守_30天月收入_元", "基准_30天月收入_元", "乐观_30天月收入_元", "保守_365天年收入_元", "基准_365天年收入_元", "乐观_365天年收入_元"])
    for n in TIERS:
        writer.writerow([n] + [round(n * r["arpdau"] * d, 2) for d in [1, 30, 365] for r in RESULTS])

lines = ["# 电商直播剪辑 APP：广告收入测算", "", "测算日期：2026 年 11 月 18 日。金额均为人民币。用户量已由用户确认是日活用户（DAU）。", "",
"## 先看结果", "", "在基准情景下，每个日活用户每天产生约 **0.2295 元**广告收入，每条制作视频对应约 **0.0459 元**。1 万日活约 **6.885 万元/月**，10 万日活约 **68.85 万元/月**，100 万日活约 **688.5 万元/月**。", "",
"这是尚未扣除 AI、带宽、存储、人工、研发、获客及税费的广告收入。三档是经营假设，不是实际账单或平台保证单价；保守也不是收入下限，实际收益可以更低。", "",
"## 八档日活的收入", "", "下列每项依次为保守 / 基准 / 乐观。月收入按 30 天，期间日活与使用强度保持稳定。", ""]
for n in TIERS:
    m = [n * r["arpdau"] * 30 for r in RESULTS]
    d = [n * r["arpdau"] for r in RESULTS]
    lines += [f"- **{n:,} 日活**：月收入 **{m[0]:,.0f} / {m[1]:,.0f} / {m[2]:,.0f} 元**；日收入 {d[0]:,.2f} / {d[1]:,.2f} / {d[2]:,.2f} 元。"]
lines += ["", "## 三档参数", "", "默认所有 DAU 当天制作视频，且都可展示广告。若只有 60% 的 DAU 制作，收入先乘 60%；若这些制作用户又有 20% 免广告，再乘 80%。视频数量是每个制作用户的日均产量，不能以少数高产用户替代全体均值。", ""]
for s, r in zip(SCENARIOS, RESULTS):
    lines += [f"### {s['name']}", "", f"每天 {s['videos']} 条；每条视频平均素材导入 {s['imports']} 批、AI 抠像 {s['ai']} 次、导出 {s['exports']} 次。每批约 10 段素材只算一批，素材复用会减少导入批数。", "",
              f"广告触发 / 接受率 {s['trigger']:.0%}，填充率 {s['fill']:.0%}，已填充后的成功展示率 {s['show']:.0%}；每日每个可变现制作用户最多请求 {s['cap']} 次。导入 / AI / 导出 eCPM 分别假设为 {s['ecpm'][0]} / {s['ecpm'][1]} / {s['ecpm'][2]} 元。", "",
              f"计算结果：每人实际展示 {r['shown']:.2f} 次/日，加权 eCPM {r['weighted_ecpm']:.2f} 元，广告 ARPDAU {r['arpdau']:.4f} 元。", ""]
lines += ["## 计数与计算方法", "", "eCPM 是每 1,000 次展示对应的收入，不是每个用户或每分钟的收入。使用开发者后台的收入 eCPM，模型不再次扣联盟分成；结算调整系数默认 100%。", "",
"1. 每人原始请求 = 制作量 ×（导入批数 + AI 次数 + 导出次数）× 广告触发率。", "2. 每人实际请求 = min（原始请求，每日请求上限）。达到上限时三个入口按原占比同比缩减。", "3. 各入口有效展示 = 该入口请求 × 填充率 × 成功展示率。", "4. 日收入 = DAU × 当天制作比例 × 可展示广告比例 × Σ（入口有效展示 × 入口 eCPM / 1,000）× 结算调整系数。", "5. 月收入 = 日收入 × 30；年收入 = 日收入 × 365。", "",
"展示率并非完播率，不在 eCPM 后再次乘一个完播折扣。未成功展示的请求已在展示漏斗扣除。用实际数据时须确保展示分母与 eCPM 一致。本模型的请求指一次用户场景的展示尝试，每次最多一条广告；SDK 预加载、过期重试和聚合多广告源请求不直接作为额外广告机会相加。", "",
"15 秒、45～60 秒是任务等待时间，并不直接决定广告价格。一次导出本轮只计一条广告，不按 1 分钟拆成 4 条 15 秒广告。素材的 100 多 MB 大小主要影响下载时长与带宽成本，不直接增加 eCPM。", "",
"对激励广告，应把观看与明确的权益相连接，例如 AI 次数、素材领取或高清导出额度。普通全屏广告应在广告联盟允许的自然停顿展示，不能自动把所有下载或导出加载页都当成可强制播放的场景。", "",
"频控在本轮按平均用户近似计算；真实制作量存在分布，逐用户触达上限的比例可能不同。规模越大、广告越密，单价和填充率未必保持，本表是稳定参数下的规模测算。", "",
"## 对经营最有用的两个判断", "", "基准下，导入 / AI / 导出分别贡献 **17.5% / 20.0% / 62.5%** 的广告收入。建议优先验证导出权益，再验证 AI 次数奖励。这个排序是本模型的计算结果，实际应按各广告位的数据更新。", "",
"基准每条视频广告收入约 **0.046 元**。如果每条视频的综合可变成本高于它，广告无法独立覆盖成本。不能因为有 15～60 秒等待，就推断可以通过广告无限补贴 AI。频控到顶后，多制作视频还会降低每条视频能分摊到的广告收入。", "",
"## 可增加的广告入口（均未计入主表）", "", "- AI 字幕、翻译、配音：观看一次获得一次或一批任务额度。", "- AI 去噪、超分、防抖：解锁增强功能前用户自选；先测广告收入与算力成本。", "- 自动找高光、智能切片、批量处理：按一次任务或任务批次配置权益。", "- 模板、字体、特效、音乐、封面：单次或限时使用权益。", "- 导出成功页、项目列表、素材广场：适量原生信息流广告，使用其自身实测单价。", "- 云存储、下载加速、高清导出：提供可兑现的额度或时效权益。", "",
"新增入口应共享频次上限，不能把每个广告位收益直接无条件相加。建议避免在精细剪辑、拖拽、预览时高频弹窗；任务已完成后及时展示结果，不为广告故意延长等待。以上为产品建议。", "",
"## 上线后的校准方法", "", "按广告位记录 DAU、制作人数、视频量、导入批数、AI 调用、广告触发、请求、填充、展示、奖励回调、预估收入和最终结算收入；同时看导出完成率、次日与 7 日留存、每条视频的 AI / 带宽 / 存储成本。", "",
"先以真实数据替换 eCPM、触发率、填充率、展示率及制作人数比例，再决定预算。每日持续使用 2～10 条需要用全体 DAU 的数据验证；乐观档更适合观察上行空间，不能直接当作固定预算。", "",
"## 资料与数据来源", "", "业务流程、等待时长、制作频次范围、8 档 DAU 来自本次用户输入。单价与各项转化率为模型假设。以下官方资料用于定义和广告形态，不证明本模型中的单价。查阅于 2026 年 11 月 18 日。", ""]
for src in SOURCES:
    lines += [f"- [{src['name']}]({src['url']})：{src['supports']}。"]
(ROOT / "广告收入测算说明.md").write_text("\n".join(lines) + "\n", encoding="utf-8")

# A portable, print-friendly chart with the same calculations as the canvas.
W, H = 1560, 1440
colors = ["#8794A2", "#2463B6", "#277A5B"]
svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" role="img" aria-label="电商直播剪辑 APP 八档日活的月广告收入测算">', '<rect width="1560" height="1440" fill="white"/>', '<g font-family="PingFang SC, Microsoft YaHei, sans-serif" fill="#1C2938">']
def text(x, y, value, size=20, fill="#1C2938", anchor="start", weight="400"):
    svg.append(f'<text x="{x}" y="{y}" font-size="{size}" fill="{fill}" text-anchor="{anchor}" font-weight="{weight}">{escape(str(value))}</text>')
def rect(x, y, w, h, fill):
    svg.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{fill}"/>')
text(64, 66, "电商直播剪辑 APP：广告收入测算", 36, weight="600")
text(64, 108, "8 档日活 × 保守 / 基准 / 乐观经营假设 · 人民币 · 每月按 30 天", 22, "#5C6878")
text(64, 154, "基准：每个日活每天 0.2295 元；每条制作视频平均 0.0459 元广告收入。", 23, colors[1], weight="500")
for i, name in enumerate(["保守", "基准", "乐观"]):
    rect(1080+i*135, 139, 18, 18, colors[i])
    text(1106+i*135, 156, name, 20)

def plot(x, y, width, height, tiers, ymax, title):
    text(x, y, title, 24, weight="500")
    text(x, y+32, "月广告收入（万元）", 17, "#5C6878")
    left, top, pw, ph = x+72, y+58, width-94, height-112
    for i in range(5):
        value = ymax*i/4
        yy = top+ph-ph*i/4
        svg.append(f'<line x1="{left}" y1="{yy}" x2="{left+pw}" y2="{yy}" stroke="#E4E8EE"/>')
        text(left-13, yy+6, f"{value:,.0f}", 16, "#647182", "end")
    group = pw/len(tiers)
    bw = min(25, group*.19)
    for j, n in enumerate(tiers):
        center = left+group*(j+.5)
        for i, r in enumerate(RESULTS):
            val = n*r["arpdau"]*30/10000
            bh=val/ymax*ph
            xx=center+(i-1)*bw*1.15-bw/2
            rect(xx, top+ph-bh, bw, bh, colors[i])
        label = f"{n//10000}万" if n>=10000 else f"{n:,}"
        text(center, top+ph+29, label, 18, anchor="middle")
    text(left+pw/2, top+ph+60, "日活用户（人；分类等距）", 17, "#5C6878", "middle")

plot(64, 218, 680, 380, TIERS[:3], 20, "小规模：1,000～1 万日活")
plot(804, 218, 690, 380, TIERS[3:], 2000, "规模化：5 万～100 万日活")
text(64, 657, "月收入明细（元 / 30 天）", 24, weight="500")
col_x=[84, 720, 1080, 1440]
table_y=690
rect(64,table_y,1430,48,"#F1F4F7")
for x,label in zip(col_x,["日活用户（人）","保守","基准","乐观"]):
    text(x,table_y+31,label,21,anchor="start" if x==84 else "end",weight="500")
for j,n in enumerate(TIERS):
    yy=table_y+48+j*49
    if j%2==1: rect(64,yy,1430,49,"#F8F9FB")
    text(col_x[0],yy+32,f"{n:,}",21)
    for i,r in enumerate(RESULTS):
        text(col_x[i+1],yy+32,f"{n*r['arpdau']*30:,.0f}",22,colors[i],"end", "500" if i==1 else "400")
    svg.append(f'<line x1="64" x2="1494" y1="{yy+49}" y2="{yy+49}" stroke="#E8EBF0"/>')
text(64,1181,"三档对应每日制作 2 / 5 / 10 条，实际展示约 1.30 / 6.02 / 10.83 次；单价与转化均为模型假设。",20,"#5C6878")
text(64,1218,"默认所有日活当天制作且可看广告；每日请求上限为 6 / 10 / 12 次。每批素材、每次导出均先计一次机会。",20,"#5C6878")
text(64,1255,"仅含导入、AI 抠像、导出三个入口；等待 1 分钟不等于可计多条广告，新增入口未计入。",20,"#5C6878")
text(64,1292,"广告收入尚未扣 AI、带宽、存储、人工、获客及税费。三档不是置信区间，实际收入可能低于保守档。",20,"#5C6878")
text(64,1338,"来源：用户业务输入 + 可调整经营模型；计费定义参考穿山甲 / Taku 官方资料。测算日期：2026-11-18。",18,"#728092")
text(64,1372,"图表按稳定日活、稳定单价外推；规模增长后应重新检验填充率、广告密度与实际结算单价。",18,"#728092")
svg.append("</g></svg>")
(ROOT/"广告收入测算图.svg").write_text("\n".join(svg),encoding="utf-8")
print(json.dumps(dict(checks="passed", results=RESULTS, files=["广告收入测算.csv", "广告收入测算_参数.json", "广告收入测算说明.md", "广告收入测算图.svg"]), ensure_ascii=False, indent=2))
