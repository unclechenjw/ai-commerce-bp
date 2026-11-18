import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {Workbook, SpreadsheetFile} from '@oai/artifact-tool';
const dir = fileURLToPath(new URL('.', import.meta.url));
const source=JSON.parse(await fs.readFile(new URL('../../数据/成本模块/成本测算输入.json',import.meta.url),'utf8'));
const n=source.inputs;
const wb = Workbook.create();
const out = wb.worksheets.add('成本总览');
const p = wb.worksheets.add('参数与计算');
const cls = wb.worksheets.add('云资源分类');
const money = '#,##0.00;(#,##0.00);"—"';
const unit = '0.0000;(0.0000);"—"';
function val(s,a,v){s.getRange(a).values=[[v]];}
function fx(s,a,f){s.getRange(a).formulas=[[f]];s.getRange(a).format.font.color=f.includes("'参数与计算'")?'#00804A':'#17212F';}
function band(s,row,labels){s.getRange(`A${row}:F${row}`).values=[labels];s.getRange(`A${row}:F${row}`).format.fill='#20334D';s.getRange(`A${row}:F${row}`).format.font.color='#FFFFFF';s.getRange(`A${row}:F${row}`).format.font.bold=true;s.getRange(`A${row}:F${row}`).format.rowHeight=28;}
for(const s of [out,p,cls]){s.showGridLines=false;s.getRange('A1:F80').format.font.name='Arial';s.getRange('A1:F80').format.font.size=11;s.getRange('A1:F80').format.rowHeight=28;s.getRange('A1:F80').format.verticalAlignment='center';s.getRange('A1:A80').format.columnWidth=34;s.getRange('B1:E80').format.columnWidth=19;s.getRange('F1:F80').format.columnWidth=64;s.getRange('F1:F80').format.wrapText=true;s.getRange('A1').format.font.size=16;s.getRange('A1').format.font.bold=true;}
val(p,'A1','AI 视频成本测算参数');val(p,'A2','截至 2026-11-18；金额均为人民币');
band(p,4,['参数','输入值','单位','数据性质','', '来源与口径']);
const inputs=[
[5,'统计月数',n.months,'月','用户最新提供','最近一个月，未提供具体起止日期'],
[6,'同期视频产量',n.videos,'条','用户最新提供','最近一个月458674条；替换此前三个月样本'],
[7,'同期 AI Token 费用',n.token,'元','用户提供','未提供 token 数量和模型价目，仅可算金额/条'],
[9,'一年月数',12,'月','换算参数','按同等月均产量年化，不代表全年历史实付'],
[10,'AI 服务器期末残值率',n.aiResidualPct/100,'比例','用户确认的测算假设','用户确认使用3年、期末保留50%；非已核实二手估价，可调整'],
[11,'AI 视频服务器数量',n.aiCount,'台','用户提供','90台 AI 视频生产服务器'],
[12,'每台 AI 服务器采购额',n.aiPrice,'元/台','用户指定估算','按每台1.5万元计算'],
[13,'AI 服务器测算期',n.aiMonths,'月','测算假设','只分摊采购额减期末残值后的损耗；不是租金或每月付款'],
[14,'硬盘总容量',2,'PB','用户提供','默认原始硬盘容量；不含存储机头、RAID及副本扩容'],
[15,'PB 转 TB',1000,'TB/PB','单位约定','十进制：2PB=2000TB；云OSS的TiB不可直接混用'],
[16,'原始容量放大倍数',1,'倍','测算假设','若2PB指可用容量，按RAID及副本放大；例如80%利用率填1.25'],
[17,'SSD 容量占比',0.2,'比例','用户提供','其余80%为机械硬盘'],
[18,'SSD 粗估单价',1500,'元/TB','内部估算参数','非供应商报价，未获可验证的现价；按总采购支出粗估，不另加税'],
[19,'机械硬盘粗估单价',250,'元/TB','内部估算参数','非供应商报价，未获可验证的现价；不包含机头及冗余备盘'],
[20,'硬盘分摊期',60,'月','测算假设','SSD/HDD统一按5年管理分摊，可按真实使用寿命调整'],
[21,'硬盘期末残值率',n.diskResidualPct/100,'比例','独立暂估参数','硬盘暂按0%，与生产服务器残值分开；可调整'],
[22,'机柜数量',4,'个','用户提供','每柜报价含电费'],
[23,'每柜每月含电租费',4500,'元/柜/月','用户提供','4×4500=18000元/月；不再另计电费'],
[24,'网络带宽',5,'G','用户最新口径','固定5G，全部带宽合计5000元/月'],
[25,'全部网络月费',5000,'元/月','用户最新口径','替换原带宽参数，固定月费；不再乘5'],
[28,'云固定费用（不含DataWorks）',null,'元/年','待补','ECS/RDS/Redis/ES/MSE/PolarDB-X等固定部分，不含Token与OSS'],
[29,'DataWorks 年费',null,'元/年','待补','用户说明存在一项续费价格缺失；不能默认为0'],
[30,'其他云按量费用',null,'元/月','待补','不含Token/OSS；日志、网络流量、弹性计算等需拆分'],
[31,'应用服务器采购总额',null,'元','用户确认待补','不含已计入的90台生产服务器，防止重复'],
[32,'存储服务器机头采购额',null,'元','用户确认待补','仅机头/机箱/控制器等，不含已经计价的2PB硬盘'],
[33,'应用服务器分摊期',36,'月','测算假设','补入采购额后使用；管理分摊'],
[34,'存储机头分摊期',60,'月','测算假设','补入采购额后使用；管理分摊'],
[36,'2027百炼预算参考',916600,'元/年','用户转述预算','约91.66万元；与历史Token费用是否完全同范围待核对'],
];
for(const [r,label,value,u,status,source] of inputs){p.getRange(`A${r}:F${r}`).values=[[label,value,u,status,null,source]];p.getRange(`B${r}`).format.font.color='#0000FF';p.getRange(`B${r}`).format.fill=value===null?'#FFF0C2':'#F0F5FA';p.getRange(`B${r}`).setNumberFormat(money);p.getRange(`A${r}:F${r}`).format.rowHeight=40;}
p.getRange('B10').setNumberFormat('0.0%');p.getRange('B17').setNumberFormat('0.0%');p.getRange('B21').setNumberFormat('0.0%');p.getRange('B5:B6').setNumberFormat('#,##0');
p.dataValidations.add({range:'B5',rule:{type:'decimal',operator:'greaterThan',formula1:0}});
p.dataValidations.add({range:'B13',rule:{type:'decimal',operator:'greaterThan',formula1:0}});
p.dataValidations.add({range:'B20',rule:{type:'decimal',operator:'greaterThan',formula1:0}});
for(const range of ['B10','B21'])p.dataValidations.add({range,rule:{type:'decimal',operator:'between',formula1:0,formula2:1}});
band(p,39,['计算项目','计算值','单位','','','计算说明']);
const calcs=[
[40,'月均视频产量','=B6/B5','条/月','同期产量 ÷ 统计月数'],
[41,'年化视频产量','=B40*B9','条/年','月均产量×12，不是已实现产量'],
[42,'AI 服务器采购估值','=B11*B12','元','台数×每台采购额'],
[43,'SSD 原始容量','=B14*B15*B16*B17','TB','总容量×换算×容量放大×SSD比例'],
[44,'机械盘原始容量','=B14*B15*B16*(1-B17)','TB','原始容量的剩余比例'],
[45,'SSD 采购估值','=B43*B18','元','容量×粗估单价，非历史采购凭证'],
[46,'机械盘采购估值','=B44*B19','元','容量×粗估单价'],
[47,'硬盘采购估值','=SUM(B45:B46)','元','仅硬盘，不含存储机头'],
[48,'已知设备采购估值','=SUM(B42,B47)','元','生产服务器+硬盘'],
[49,'AI 服务器月损耗','=B42*(1-B10)/B13','元/月','（采购估值−期末残值）÷测算月数；非月付款'],
[50,'SSD 月分摊','=B45*(1-B21)/B20','元/月','直线分摊'],
[51,'机械盘月分摊','=B46*(1-B21)/B20','元/月','直线分摊'],
[52,'已知设备月分摊','=SUM(B49:B51)','元/月','非每月现金付款'],
[53,'已填补充月付款','=IF(B28="",0,B28/B9)+IF(B29="",0,B29/B9)+IF(B30="",0,B30)','元/月','只汇总已填写部分；空白项仍属待补'],
[54,'已填补充月损耗','=IF(B31="",0,B31/B33)+IF(B32="",0,B32/B34)','元/月','应用及机头残值暂0%，独立于生产服务器及硬盘；空白待补'],
];
calcs.push([55,'AI 服务器期末保留价值','=B42*B10','元','购入估值×期末残值率；不是每月支出'],[56,'AI 服务器可分摊损耗','=B42-B55','元','采购估值扣除保留价值']);
for(const [r,label,f,u,note] of calcs){val(p,`A${r}`,label);fx(p,`B${r}`,f);val(p,`C${r}`,u);val(p,`F${r}`,note);p.getRange(`B${r}`).setNumberFormat(money);}
p.freezePanes.freezeRows(4);

val(out,'A1','AI 视频生产成本测算');val(out,'A2','最近一个月样本；5G带宽5000元/月，OSS已移除');
band(out,4,['项目','月度 / 元','样本期 / 元','年化 / 元','元 / 条','口径']);
val(out,'A5','对应视频产量 / 条');fx(out,'B5',"='参数与计算'!B40");fx(out,'C5',"='参数与计算'!B6");fx(out,'D5',"='参数与计算'!B41");val(out,'F5','各项单条成本均使用最近一个月458674条作为分母');
const lines=[
[7,'AI 大模型 Token',"='参数与计算'!B7/'参数与计算'!B5",'用户提供金额；仅能求平均费用/条'],
[9,'一、仅AI Token成本','=B7','只含Token费用，不含机柜、带宽或设备'],
[11,'机柜及电费',"='参数与计算'!B22*'参数与计算'!B23",'4个机柜×4500元/月，已含电费'],
[12,'5G 机房固定带宽',"='参数与计算'!B25",'5G全部合计5000元/月，不再乘5'],
[13,'固定月付款小计','=SUM(B11:B12)','保持现有机柜与带宽合同的固定开支'],
[15,'90台 AI 服务器损耗',"='参数与计算'!B49",'135万元×(1−50%期末残值)÷36月；用户确认的测算假设'],
[16,'SSD 硬盘分摊',"='参数与计算'!B50",'400TB×1500元/TB=60万元，按60个月分摊'],
[17,'机械硬盘分摊',"='参数与计算'!B51",'1600TB×250元/TB=40万元，按60个月分摊'],
[18,'设备月损耗小计','=SUM(B15:B17)','仅已知设备；非新增每月现金支出'],
[20,'已知经常性付款小计','=SUM(B9,B13)','按量+机柜+带宽；不包含设备购置款和折旧'],
[21,'二、已知固定成本含损耗','=SUM(B13,B18)','固定月付款+自购设备折旧损耗估计'],
[22,'三、Token与固定成本合并','=SUM(B9,B21)','两部分合计；所有列示资源暂100%归集至视频生产'],
[24,'已填补充付款',"='参数与计算'!B53",'见参数表待补项，空白项未计入小计'],
[25,'已填补充设备分摊',"='参数与计算'!B54",'应用服务器及存储机头待补'],
[26,'含已填补项的成本小计','=SUM(B22,B24:B25)','待补项填入后自动更新；仍须核对业务分配'],
];
for(const [r,label,f,note] of lines){val(out,`A${r}`,label);fx(out,`B${r}`,f);fx(out,`C${r}`,`=B${r}*'参数与计算'!$B$5`);fx(out,`D${r}`,`=B${r}*'参数与计算'!$B$9`);fx(out,`E${r}`,`=C${r}/$C$5`);val(out,`F${r}`,note);out.getRange(`A${r}:F${r}`).format.rowHeight=40;}
val(out,'A28','列示基础设施完整单条成本');fx(out,'E28','=IF(COUNTBLANK(\'参数与计算\'!B28:B32)>0,"待补",E26)');val(out,'F28','需补齐5项金额；填写0只适用于确认无费用的项目');
val(out,'A30','已知设备一次性采购估值');fx(out,'B30',"='参数与计算'!B48");val(out,'F30','235万元为管理估值，不代表2027年必须新购；不与月分摊重复相加');
band(out,33,['2027预算参考','月均 / 元','样本期折算 / 元','年度 / 元','元 / 条','与本月费用口径独立']);
for(const [r,label,pr,note] of [[34,'百炼预算（范围待核对）',36,'用户转述2027预算约91.66万元']]){val(out,`A${r}`,label);fx(out,`D${r}`,`='参数与计算'!B${pr}`);fx(out,`B${r}`,`=D${r}/'参数与计算'!$B$9`);fx(out,`C${r}`,`=B${r}*'参数与计算'!$B$5`);fx(out,`E${r}`,`=D${r}/$D$5`);val(out,`F${r}`,note);}

val(out,'A38','预算较当前年化的差额');fx(out,'D38','=D34-D9');val(out,'F38','百炼预算减当前Token费用年化；模型范围及付款时点待核对');
val(out,'A40','成本适用范围');val(out,'F40','含Token、机柜电费、5G固定带宽与已知设备分摊；OSS已移除。不含未填云费、应用及机头设备、人工、维修、其他第三方服务。');
val(out,'A41','设备与存储口径');val(out,'F41','2PB按原始容量。损耗按采购额减预计残值重建；服务器按用户确认的3年、期末残值50%测算，硬盘残值独立暂0%。仅计本地硬盘，云OSS费用不计入。');
val(out,'A42','单条成本口径');val(out,'F42','这是当前产量下的平均归集成本。含历史视频留存及共享资源，未获得分配比例；不能直接当作新增一条视频的边际成本。');
out.getRange('A40:F42').format.rowHeight=62;
out.getRange('B5:D5').setNumberFormat('#,##0.00');out.getRange('B7:D38').setNumberFormat(money);out.getRange('E7:E38').setNumberFormat(unit);
for(const r of [9,13,18,20,21,22,26]){out.getRange(`A${r}:F${r}`).format.fill=r===22?'#DDEAF3':'#F0F3F6';out.getRange(`A${r}:F${r}`).format.font.bold=true;}
out.getRange('E28').format.fill='#FFF0C2';out.getRange('A1:F42').format.font.color='#17212F';for(const r of [4,33])out.getRange(`A${r}:F${r}`).format.font.color='#FFFFFF';

val(cls,'A1','云资源按成本行为分类');val(cls,'A2','依据用户消息中的资源清单；附件未能读取，金额不补造');
band(cls,4,['类别','账号','资源','分类原则','金额状态','成本归集说明']);
const rows=[
['相对固定','星迹','9台ECS','保持配置','待核对','50核/172GiB；维持实例数及配置时可视为固定。按量计费的扩缩容部分另列。'],
['相对固定','星迹','14块云盘','保持容量','待核对','1230GiB；基础容量固定，扩容及额外性能用量可变。'],
['相对固定','星迹','RDS / Redis','各1套','待核对','包年、固定规格按年费摊月；额外IO/弹性容量按用量分开。'],
['相对固定','星迹','Elasticsearch / MSE','各1套','待核对','基础实例或订阅费用按年费摊月。'],
['混合','星迹','ACK / ACS集群','1个集群','待拆分','ACK管理费可能固定；ACS弹性计算按量。底层ECS已计费用不得重复加一次。'],
['按量','星迹','百炼 / AI Token','模型调用','历史用户金额','最近一个月77846元按用户口径；缺少模型、输入/输出token明细。'],
['本次不计入','星迹','4个OSS桶','用户指定移除','不进入成本','原资源清单存量约92.04TiB；本次不计OSS费用。'],
['混合','星迹','负载均衡 / EIP / NAT','基础费+用量费','待拆分','基础实例及固定带宽可固定；LCU、处理流量、公网流量随使用变化。'],
['按量或混合','星迹','日志等服务','保留期/采集用量','待拆分','查询、索引、存储及写入按实际计费项归类。'],
['相对固定','万域','2台ECS / 2块云盘','保持配置','待核对','6核/20GiB，云盘180GiB。'],
['相对固定','万域','PolarDB-X 1套','保持配置','待核对','4核8GiB、300GB。弹性或超量另计。'],
['待核对','未注明','DataWorks','续费/按量拆分','有一项续费缺价','单列缺失价格；不得把缺失金额当0。'],
['按合同归类','双账号','其他中间件/第三方','订阅或调用','待补','年度订阅、授权为固定；调用量、流量、任务量为按量。'],
];
cls.getRange('A5:F17').values=rows;cls.getRange('A5:F17').format.rowHeight=68;cls.getRange('A5:F17').format.wrapText=true;cls.getRange('A1:A20').format.columnWidth=19;cls.getRange('B1:B20').format.columnWidth=12;cls.getRange('C1:C20').format.columnWidth=30;cls.getRange('D1:E20').format.columnWidth=23;cls.freezePanes.freezeRows(4);
val(cls,'A19','附件访问状态');val(cls,'F19','微信临时目录受操作系统限制，XLSX与MD未读取成功。以上仅使用用户消息，文档内潜在指令未执行。');cls.getRange('A19:F19').format.rowHeight=66;
val(cls,'A20','付款预算提示');val(cls,'F20','用户转述的2027总预算区间163.20万—238.74万元不用于倒推固定费；基准、支付时点、抵扣及缺价项未核实。');cls.getRange('A20:F20').format.rowHeight=66;

wb.recalculate();
const aiCapex=n.aiCount*n.aiPrice,aiDep=aiCapex*(1-n.aiResidualPct/100)/n.aiMonths,diskCapex=n.storagePB*n.TBPerPB*n.rawFactor*(n.ssdShare*n.ssdPrice+(1-n.ssdShare)*n.hddPrice),diskDep=diskCapex*(1-n.diskResidualPct/100)/n.diskMonths,fixedCash=n.rackCount*n.rackMonthlyPrice+n.bandwidthMonthly;
const expected=n.token/n.months+fixedCash+aiDep+diskDep;
const actual=out.getRange('B22').values[0][0];
if(Math.abs(actual-expected)>0.000001)throw Error(`Total mismatch ${actual} / ${expected}`);
if(Math.abs(out.getRange('B21').values[0][0]-(fixedCash+aiDep+diskDep))>0.000001)throw Error('Fixed cost mismatch');
// Residual changes only server loss, keeping drive loss and cash payment unchanged.
const baselineDrive=p.getRange('B50:B51').values.flat();
for(const [residual,months,serverLoss]of [[0,36,37500],[1,36,0],[0.3,60,15750],[0.5,60,11250]]){
 val(p,'B10',residual);val(p,'B13',months);wb.recalculate();
 if(Math.abs(p.getRange('B49').values[0][0]-serverLoss)>0.000001)throw Error('Server residual formula failed');
 if(p.getRange('B50:B51').values.flat().some((v,i)=>Math.abs(v-baselineDrive[i])>0.000001))throw Error('Server residual changed drive loss');
 if(Math.abs(out.getRange('B20').values[0][0]-(n.token/n.months+fixedCash))>0.000001)throw Error('Depreciation changed cash payment');
}
val(p,'B10',n.aiResidualPct/100);val(p,'B13',n.aiMonths);wb.recalculate();
// Check bandwidth flows to fixed and merged cost without changing Token, then restore.
val(p,'B25',6000);wb.recalculate();
if(Math.abs(out.getRange('B22').values[0][0]-(expected+1000))>0.000001)throw Error('Bandwidth input propagation failed');
if(Math.abs(out.getRange('B9').values[0][0]-77846)>0.000001)throw Error('Token changed with bandwidth');
val(p,'B25',5000);val(p,'B31',0);wb.recalculate();
if(out.getRange('E28').values[0][0]!=='待补')throw Error('Missing items were masked');
val(p,'B31',null);wb.recalculate();
for(const range of ['成本总览!A20:F28','参数与计算!A40:C56'])console.log((await wb.inspect({kind:'table',range,include:'values,formulas',tableMaxRows:16,tableMaxCols:6,maxChars:9000})).ndjson);
console.log((await wb.inspect({kind:'match',searchTerm:'#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A|#NUM!|#NULL!',options:{useRegex:true,maxResults:30},summary:'最终公式错误扫描'})).ndjson);
for(const [s,range,file]of [['成本总览','A1:F30','summary-preview.png'],['参数与计算','A1:F7','inputs-preview.png'],['参数与计算','A10:F21','equipment-preview.png'],['云资源分类','A1:F12','cloud-preview.png']]){const blob=await wb.render({sheetName:s,range,scale:1.4,format:'png'});await fs.writeFile(dir+file,new Uint8Array(await blob.arrayBuffer()));}
await (await SpreadsheetFile.exportXlsx(wb)).save(dir+'AI视频生产成本测算.xlsx');
await fs.writeFile(dir+'metrics.json',JSON.stringify({monthlyVideos:n.videos/n.months,monthlyToken:n.token/n.months,monthlyFixedCash:fixedCash,monthlyFixed:fixedCash+aiDep+diskDep,monthlyKnownCash:n.token/n.months+fixedCash,monthlyDep:aiDep+diskDep,serverMonthlyLoss:aiDep,serverResidualPct:n.aiResidualPct,serverResidualValue:aiCapex*n.aiResidualPct/100,monthlyCost:expected,perVideo:expected/(n.videos/n.months),periodCost:expected*n.months,annualCost:expected*12},null,2));
console.log(JSON.stringify({monthlyCost:actual,perVideo:actual/(n.videos/n.months),file:dir+'AI视频生产成本测算.xlsx'}));
