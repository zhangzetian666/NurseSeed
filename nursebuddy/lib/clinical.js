// Clinical reading cards, original bibliographies and worked research designs.
const nursingClinical = (() => {
const packaged = typeof module !== 'undefined';
const core = packaged ? require('./clinical-library') : nursingCore;
const more = packaged ? require('./clinical-more') : nursingMore;
const scales = packaged ? require('./clinical-scales') : nursingScales;
const forms = packaged ? require('./clinical-forms') : nursingForms;
const retrieval = packaged ? require('./retrieval') : nursingSearch;
const topic = (id, name, abbr, intro, points, title, pmid) => ({
  id, type: 'theory', name, abbr, group: '护理理论', intro,
  sections: points.map((body, i) => ({ title: ['核心构念', '概念辨析', '病区应用示例', '研究变量示例'][i], body })),
  refs: [{ title: title + ' · PMID ' + pmid, url: 'https://pubmed.ncbi.nlm.nih.gov/' + pmid + '/' }],
});
const extra = [
  topic('ct07','转衔理论','Afaf Meleis','关注患者或照护者在身份、健康及生活场景改变时，怎样逐渐学会新的角色。',
    ['需了解转衔的性质、促进和阻碍因素、过程与结果。出院到居家还可能同时发生工作角色和家庭角色转变。',
     '出院是一个时点。接手照护、识别支持资源和适应新作息则是持续的过程。研究者需要分别界定起点和观察窗口。',
     '一位家属在病房能按清单说出要做的事，回家后却发现只能在晚间联系亲友。随访可记录实际分工、支持空缺和首次独立完成任务的时间。',
     '在出院前、回家首周与第四周分别记录照护准备、资源使用及角色适应。失访和未达到目标分开统计。'],
    'Meleis AI 等（2000）· Experiencing transitions: an emerging middle-range theory · ANS Adv Nurs Sci 23(1), 12–28','10970036'),
  topic('ct08','慢性病自我照护中域理论','Barbara Riegel','把日常维持、状态监测和变化后的管理分开研究，避免只用一个总分描述自护。',
    ['维持关注规律行为，监测关注觉察变化，管理关注发现变化后如何选择应对和评估效果。三者可以分别观察。',
     '记录次数多只说明一种行为发生了。是否能辨认变化，是否知道怎样寻求帮助，需要分别询问。',
     '随访时请参与者回忆上一次发现异常变化的经过。记录当时观察到什么、曾与谁联系、后来如何判断问题是否解决。',
     '按周记录计划内观察的完成比例。对报告变化者，另按次统计有无后续行动及反馈。没有出现变化者不纳入后一项分母。'],
    'Riegel B, Jaarsma T, Strömberg A（2012）· A middle-range theory of self-care of chronic illness · ANS Adv Nurs Sci 35(3), 194–204','22739426'),
  topic('ct09','自我效能理论','Albert Bandura','能否完成某一具体任务的信念，可能影响是否尝试、投入程度和遇到障碍时的坚持。',
    ['成功经验、观察他人、言语反馈和生理情绪体验可影响能力信念。需要把信念落到特定任务和情境。',
     '“这样做有用”表达结果预期，“即使忙我也能做到”表达效能信念。实际行为还受资源、环境等条件影响。',
     '随访中一位患者认同居家记录很重要，却担心夜班后忘记。可把常规日和夜班后的信心分开观察，并核对接下来一周的行为。',
     '预先定义具体任务，用经核准的任务匹配工具记录基线信心，随访统计实际完成天数。自评信心与观察行为不能互换。'],
    'Bandura A（1977）· Self-efficacy: toward a unifying theory of behavioral change · Psychological Review','847061'),
  topic('ct10','社会支持缓冲假说','Sheldon Cohen · Thomas Wills','比较压力程度不同时，支持资源与健康结局之间的关联是否发生变化。',
    ['支持可能在多种情境中普遍有益，也可能在高压力时发挥更明显的缓冲作用。两种假说对应不同的统计问题。',
     '支持的主效应并不说明存在缓冲作用。检验缓冲假说需要考察压力与支持的交互，并确保资源能回应具体需求。',
     '照护研究中分别询问照护压力、可获得的替班帮助和过去一周实际替班次数。不要以共同居住人数直接代替支持。',
     '预先指定结局和协变量，报告压力、支持及交互项的估计和区间，绘制不同支持水平的预测曲线。横断面资料不能确定时间顺序。'],
    'Cohen S, Wills TA（1985）· Stress, social support, and the buffering hypothesis · Psychological Bulletin','3901065'),
];
// Each framework is a study-specific example, not a causal claim from an original paper.
const models = [
 ['自我照护','奥瑞姆自护缺陷护理理论','自护任务要求','独立完成与协助需求之间的差距','随访时能独立完成的任务比例','造口术后居家照护','ct08','cc02 cc07 cc08 cs04'],
 ['适应与应对','罗伊适应模式','术后角色变化及支持条件','生理、自我概念、角色及相互依赖反应','首次复工后四周的角色适应体验','乳腺手术后重返工作','ct07','cc01 cc04 cc11 cc19'],
 ['关怀照护','华生人性关怀理论','患者表达的核心关切','护士回应与患者感知到的尊重','当次访谈中被理解的体验','肿瘤病区沟通体验','ct04','cc04 cc13 cc15'],
 ['护患沟通','佩普劳人际关系理论','入院时的主要疑问','关系建立、共同解决问题与结束','转区时未解决的沟通问题数','首次入住重症监护病房的家属沟通','ct03','cc08 cc10 cc19'],
 ['行为与健康','彭德健康促进模式','过去活动经验及现实障碍','行动信心、他人支持与计划承诺','事先约定的活动计划完成比例','慢病随访中的活动计划','ct09','cc02 cc04 cc22'],
 ['共同决策','金目标达成理论','护患双方对优先问题的认识','共同商定具体目标和分工','双方对目标是否达成的一致率','康复病区目标协商','ct04','cc10 cc20 cc22'],
 ['出院延续','转衔理论','出院时照护责任的变化','获得支持和掌握新任务的过程','出院四周后照护角色适应','主要照护者首次接手居家照护','ct02','cc03 cc04 cc20 cf05'],
 ['自我照护','慢性病自我照护中域理论','常规自护习惯','识别状态变化并作出回应','变化后有后续反馈的事件比例','慢性病居家自护','ct01','cc02 cc07 cc22'],
 ['行为与健康','自我效能理论','既往成功经验与遇到的障碍','完成特定任务的信心','随访一周内实际完成天数','出院后自主记录','ct05','cc02 cc14 cc22'],
 ['适应与应对','社会支持缓冲假说','家庭照护压力','可获得的替班支持及其与压力的交互','家庭照护者报告的负担','家庭照护压力与支持','ct02','cc01 cc03 cc04 cc16'],
];
const related = [
 'ct02 ct10 cc14 cc23','ct09 ct05 cc22','ct07 ct10 cc15','ct10 ct07 cc03','cs05 cf02 cc12','cs06 cf01 cc12',
 'ct01 cc08 cf05','cc07 cf05 ct04','cc17 cc16','ct04 cf08 cc12','ct02 cs08 cc21','cc10 cf01 cc06',
 'cc23 cc14 ct03','cc02 cc13 ct09','cc03 ct03 cc13','ct10 cc17 cc09','cc09 cc16 ct03','cc03 cc04 ct07',
 'ct02 ct04 cc16','ct07 cc03 cf05','cs07 cs03 cf04','ct09 ct08 cc02','cc01 cc13 ct02','cc12 cf08 cc10',
];
const examples = [
 '如拟投“患者出院后自护任务完成情况”，先按纳入标准给出随访流程图，再列首次回访时间、完成任务人数、需他人协助人数和失访原因，方便读者判断结局是否可比。',
 '如研究情境模拟教学，区分班级分配与个人考核。附上评分维度、评分者培训和一致性检验方法，并交代是否由授课教师参与打分。',
 '如报送病区交班改进，按月展示纳入的班次和完成交接的班次。标出制度调整、人员变更与观察者变化，讨论记录完整性改善是否等于交接质量改善。',
 '如用访谈研究家庭照护者的出院准备，说明访谈者与受访者的关系、取样停止的理由和分析分歧如何处理。摘录原话前检查罕见经历是否可能暴露身份。',
 '如用转衔理论解释首次承担照护角色的经历，列出预设构念、访谈问题与最终主题的对应关系，并说明哪些结果没有落入原框架。',
 '如研究护理排班与睡眠，保留变量构造、异常值处理和模型选择依据。若原始排班记录可能识别个人，事先确认哪些数据可以共享及申请路径。',
];
const journals = [
 ['中华护理杂志','中文期刊','临床与综合护理','在近两年同主题文章中核对研究对象与结局指标。准备结构化摘要、伦理审批材料与作者贡献说明。','https://cs.medjournals.cn/cn/zhhlzz/about/about-the-journal'],
 ['中华护理教育','中文期刊','护理教育与人才培养','教学研究需交代课程实施过程、考核工具和评价时间。说明教师与评价者的关系及学生参加研究的自愿性。','https://cs.medjournals.cn/cn/zhhljy/about/about-the-journal'],
 ['中国护理管理','中文期刊','护理管理与质量改进','管理研究需界定管理单元、指标分母和实施时间。多病区项目还需说明同期制度变化和病区间差异。','https://www.zghlgl.com/CN/1672-1756/home.shtml'],
 ['BMC Nursing','英文期刊','护理研究与实践','对照文章类型检查研究设计、数据共享声明与补充材料，并在出版社页面确认当前开放获取政策。','https://link.springer.com/journal/12912/submission-guidelines'],
 ['Journal of Advanced Nursing','英文期刊','护理理论与研究方法','说明研究填补的护理知识缺口、对实践的启示及跨地区适用性。根据研究设计选择报告规范。','https://onlinelibrary.wiley.com/page/journal/13652648/homepage/forauthors.html'],
 ['PLOS ONE','英文期刊','综合科学与方法学','预先梳理方法复现细节、数据可用性与伦理声明。资料有访问限制时，解释原因及合规申请路径。','https://journals.plos.org/plosone/s/submission-guidelines'],
].map((r,i) => ({ id:'cj0'+(i+1),type:'journal',name:r[0],group:r[1],abbr:r[2],intro:r[3],
  sections:[{title:'按选题准备材料 · 示例',body:examples[i]},{title:'投稿前对照',body:'阅读本刊最新发文与作者指南，核对栏目、文章类型、匿名要求、图表和参考文献格式。此处为选刊建议，最终要求以期刊官网为准。'},
  {title:'材料清单',body:'逐一核对题名页、匿名正文、报告规范清单、作者贡献、资金及利益冲突说明。按研究实际情况补齐伦理、知情同意和注册信息。'}],
  refs:[{title:r[0]+' · 期刊官方入口',url:r[4]}] }));
const labels={concept:'概念速查',theory:'护理理论',scale:'量表库',form:'临床记录单',journal:'投稿助手'};
const raw=core.concat(extra,more,scales,forms,journals);
const tabs=Object.keys(labels).map((key)=>({key,name:labels[key],count:raw.filter(x=>x.type===key).length}));
const byId={};
const number=(id)=>Number(id.slice(2))-1;
const scaleScene=['情绪评估','情绪评估','睡眠问题','康复护理','皮肤护理','跌倒预防','疼痛评估','身心健康'];
const linked = {
  cs01:'cs02 cs08',cs02:'cs01 cc16',cs03:'cc21 cs07',cs04:'ct01 cf01',cs05:'cc05 cf02',cs06:'cc06 cf01',cs07:'cf04 cc21',cs08:'cc11 cs01',
  cf01:'cc06 cs06',cf02:'cc05 cs05',cf03:'cc10 cf08',cf04:'cs07 cc21',cf05:'cc08 ct07',cf06:'cc10 cf08',cf07:'cc10 cf08',cf08:'cc10 cc12',cf09:'cf08 cc10',cf10:'cf08 cc10'
};
const records=raw.map((x)=>{
  const n=number(x.id);
  const m=x.framework ? [x.group,x.name,...x.framework,x.contrast,x.related.join(' ')] : x.type==='theory' ? models[n] : null;
  const group=m ? m[0] : x.group;
  const name=m ? m[1] : x.id==='cc01' ? '心理弹性（心理韧性）' : x.name;
  const sections=x.sections.slice();
  if(x.type==='concept' && n<12){
    sections[0]=Object.assign({},sections[0],{title:'理论性定义 · '+sections[0].title});
    sections[3]=Object.assign({},sections[3],{title:'操作性定义示例 · '+sections[3].title});
  }
  if(m){
    sections.push({title:'框架图与变量',body:m[2]+' → '+m[3]+' → '+m[4]+'。图示为研究设计示例，箭头表示待检验关系。'});
    sections.push({title:'理论基础写法示例',body:'本研究以'+name+'为分析视角，考察'+m[5]+'。'+x.intro+'\n结合病区实际，将“'+m[2]+'”作为起点，重点观察“'+m[3]+'”，以“'+m[4]+'”反映研究结局。\n'+x.sections[3].body+'\n分析时将报告缺失情况、替代解释及本设计无法验证的理论命题。'});
  }
  if(x.id==='cc01') sections.push({title:'测量工具与操作性定义示例',body:'以出院后适应为例，可预先指定出院前及出院后第 4 周两个测量时点。若选用 Connor–Davidson 心理弹性量表（CD-RISC），须先确认人群适用性、中文版本和使用授权，按对应手册计分。\n分别报告两次得分和配对变化，记录失访及同期支持条件。量表得分只反映选定的测量维度，解释恢复过程还需结合逆境背景和功能变化。'});
  const refs=x.refs.slice();
  if(x.id==='cc01')refs.push({title:'Connor KM, Davidson JR（2003）· Development of a new resilience scale: the Connor-Davidson Resilience Scale (CD-RISC) · PMID 12964174',url:'https://pubmed.ncbi.nlm.nih.gov/12964174/'});
  const ids=m ? m[6]+' '+m[7] : x.related ? x.related.join(' ') : x.type==='concept' ? related[n] : linked[x.id];
  const links=(ids||'').split(' ').filter(Boolean);
  const row=Object.assign({},x,{name,group,title:name,category:labels[x.type],summary:x.intro,refs,sections,links,
    scene:x.type==='scale'?scaleScene[n]:'',model:m?m.slice(2,5):[],contrast:m?m[6]:'',
    lines:sections.map(s=>s.title+'\n'+s.body),originalName:x.name,searchText:[name,x.abbr,group,x.name,x.intro,x.type==='scale'?scaleScene[n]:''].concat(refs.map(r=>r.title+' '+r.url),sections.map(s=>s.title+' '+s.body),(x.fields||[]).map(f=>f.label+' '+f.options.join(' '))).join(' ')});
  byId[x.id]=row;
  return row;
});
function brief(x) {return {id:x.id,name:x.name,abbr:x.abbr,group:x.group,category:x.category,intro:x.intro,type:x.type};}
function neighbors(x) {return x.links.map(id=>byId[id]).filter(Boolean).map(brief);}
function search(type,query,group,mode) {
  const request = retrieval.parse(query);
  return records.filter(x=>(!type||x.type===type)&&(!group||group==='全部'||x[mode||'group']===group))
    .map(x=>{
      const hit = retrieval.match(x,request);
      if(!hit)return null;
      const row=brief(x);
      if(hit.excerpt) row.intro=hit.excerpt.slice(0,128);
      row.rank=hit.rank;
      return row;
    }).filter(Boolean).sort((a,b)=>b.rank-a.rank);
}
function listGroups(type,mode){
  const counts={};
  records.filter(x=>x.type===type).forEach(x=>{const k=x[mode||'group'];counts[k]=(counts[k]||0)+1;});
  return Object.keys(counts).map(name=>({name,count:counts[name]}));
}
function provenance(x) {
  return x.refs.map((r,index)=>{
    const pmid=r.url.match(/^https:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/(\d+)/i);
    const doi=r.url.match(/^https:\/\/doi\.org\/(.+)/i);
    const pmc=r.url.match(/^https:\/\/pmc\.ncbi\.nlm\.nih\.gov\/articles\/(PMC\d+)/i);
    const query=pmid?'PMID: '+pmid[1]:doi?doi[1]:pmc?pmc[1]:'';
    const label=pmid?'PubMed 题录':doi?'DOI 出版页':/pmc\.ncbi\.nlm/.test(r.url)?'开放全文':/\.pdf($|#|\?)/i.test(r.url)?'PDF 资料':'来源页面';
    return {title:r.title,url:r.url,index,query,label};
  });
}
return {records,byId,labels,tabs,neighbors,search,listGroups,provenance,brief};
})();
if(typeof module!=='undefined')module.exports=nursingClinical;
