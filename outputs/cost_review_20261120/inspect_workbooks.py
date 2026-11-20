import json, zipfile, xml.etree.ElementTree as ET
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
NS={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
R='{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id'
def extract(path):
    result={}
    with zipfile.ZipFile(path) as z:
        strings=[]
        if 'xl/sharedStrings.xml' in z.namelist():
            strings=[''.join(t.itertext()) for t in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('s:si',NS)]
        rels={r.attrib['Id']:r.attrib['Target'] for r in ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))}
        for sh in ET.fromstring(z.read('xl/workbook.xml')).findall('s:sheets/s:sheet',NS):
            target=rels[sh.attrib[R]]
            target=target.lstrip('/') if target.startswith('/') else 'xl/'+target
            cells={}
            for c in ET.fromstring(z.read(target)).findall('.//s:sheetData/s:row/s:c',NS):
                v=c.find('s:v',NS); f=c.find('s:f',NS)
                val=v.text if v is not None else None
                if c.attrib.get('t')=='s' and val is not None: val=strings[int(val)]
                elif c.attrib.get('t')=='inlineStr': val=''.join(c.find('s:is',NS).itertext())
                cells[c.attrib['r']]={'value':val,'formula':None if f is None else f.text,'type':c.attrib.get('t')}
            result[sh.attrib['name']]=cells
    return result
paths=[ROOT/'outputs/ai_video_cost_20261118/AI视频生产成本测算.xlsx',ROOT/'outputs/01a1f46f-36e5-72a3-b23d-b05461ee27af/AI视频生产_十档规模成本测算.xlsx']
all_data={str(p):extract(p) for p in paths}
results=json.loads((Path(__file__).parent/'复算结果.json').read_text())
summary={}
for path,sheets in all_data.items():
    errors=[{'sheet':name,'cell':k,'value':c['value']} for name,cells in sheets.items() for k,c in cells.items() if c['type']=='e']
    summary[path]={'sheets':list(sheets),'cachedErrors':errors}
    if '分档成本明细' in sheets:
        cells=sheets['分档成本明细']; comparisons=[]
        for i,tier in enumerate(results['tiers']):
            c=chr(68+i)
            for row,key in [(14,'servers'),(39,'monthlyCash'),(47,'depreciation'),(54,'interest'),(59,'total'),(62,'unitUsable'),(63,'unitExInterest'),(30,'equipment'),(31,'incrementalCapex')]:
                cell=cells[c+str(row)]; actual=float(cell['value']); expected=tier[key]
                assert abs(actual-expected)<1e-7*max(1,abs(expected)),(c,row,actual,expected)
                comparisons.append({'cell':c+str(row),'metric':key,'matches':True})
        summary[path]['matchingOutputs']=len(comparisons)
        summary[path]['sampleCells']={k:cells[k] for k in ['D14','D59','D62','M14','M59','M62']}
    else:
        cells=sheets['成本总览']
        summary[path]['sampleCells']={k:cells[k] for k in ['B20','B22','E22','B26','E26'] if k in cells}
Path(__file__).with_name('工作簿核查.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2))
print(json.dumps(summary,ensure_ascii=False,indent=2))
