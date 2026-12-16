// Shared on-device lookup for the mini program and the desktop/web resource reader.
// The cached index contains the packaged teaching material only, never a user's queries.
const nursingSearch = (() => {
  const aliases = {
    cc01: '心理弹性 心理韧性 复原力 抗逆力 CD-RISC',
    cc02: '自我效能感 自我效能信念 班杜拉',
    cc03: '照顾者负担 照护者负担 家属负担 照料者负担',
    cc05: '压疮 褥疮 压力性溃疡 压力性损伤 pressure injury pressure ulcer',
    cc06: '跌倒风险 防跌倒 跌倒预防',
    cc07: '健康素养 健康读写能力 健康素质',
    cc08: '教回法 回授法 反馈式健康教育 teach-back',
    cc09: '工作倦怠 职业耗竭 护士倦怠',
    cc10: '交接班 护理交班 交班 handover handoff',
    cc11: '生存质量 生命质量 QOL',
    cc12: '未遂差错 near miss',
    cc15: '自感负担 自我负担',
    cc17: '共情疲劳 同情疲劳 同情心疲乏 同情疲惫',
    cc18: '财务毒性 财务困扰',
    cc19: '疾病不确定性 疾病不确定感',
    cc20: '照顾者准备度 照护者准备度',
    cc24: '遗漏护理 护理遗漏 未完成护理',
    ct01: 'Orem 奥瑞姆 奥雷姆 奥瑞姆自护理论 自护理论 自我护理 自我照顾 自我照护 自理缺陷 自护不足 self-care deficit',
    ct02: 'Roy 罗伊 罗依 适应理论 Roy adaptation model',
    ct03: 'Jean Watson 华生 沃森 人文关怀 人性照护 caring science',
    ct04: 'Peplau 佩普劳 裴普劳 人际关系模式 人际间关系',
    ct05: 'Pender 潘德 彭德 健康促进模型 HPM',
    ct06: 'King 金氏 达标理论 目标达成 目标实现',
    ct07: 'Meleis 梅莱斯 过渡理论 转变理论 转型理论',
    ct08: 'Riegel 自我护理 自护 慢性病自我管理',
    ct09: '班杜拉 Bandura 自我效能感 自我效能理论',
    ct11: 'Mishel 米歇尔 疾病不确定性 疾病不确定感',
    ct12: 'Kolcaba 科尔卡巴 舒适护理 舒适理论',
    ct13: 'Lenz 不愉快症状理论 不舒适症状理论 TOUS',
    ct14: '症状管理理论 症状管理模型 症状管理模式 Dodd',
    ct15: '斯万森关怀理论 Swanson 关怀过程',
    ct16: '疾病轨迹理论 慢性病轨迹理论 慢病轨迹模式',
    cc25: '出院准备情况 出院准备水平 RHDS',
    cc26: '衰弱综合征 老年衰弱 虚弱 frailty',
    cc27: '恐惧癌症复发 癌症复发恐惧 FCR',
    cc31: '症状簇 症状群 symptom cluster',
    cc32: '睡眠质量 PSQI',
    cs01: '抑郁筛查 抑郁量表 PHQ9 患者健康问卷',
    cs02: '焦虑筛查 焦虑量表 GAD7',
    cs03: '睡眠质量量表 PSQI匹兹堡 匹兹堡睡眠质量量表',
    cs04: '巴氏指数 巴塞尔指数 日常生活活动能力 ADL BI',
    cs05: '压疮风险评估 褥疮 布雷登 Braden量表',
    cs06: '莫尔斯 摩尔斯 跌倒风险评估 MFS Morse量表',
    cs07: '疼痛评分 数字疼痛量表 NRS评分',
    cs08: '幸福感指数 WHO5',
    cf02: '压疮交接 压力性损伤交接',
    cf05: '教回法 复述确认 回授法',
  };
  const width = value => {
    const s = String(value || '');
    return typeof s.normalize === 'function' ? s.normalize('NFKC') : s;
  };
  const fold = value => width(value).toLowerCase()
    .replace(/[\s·.,，。、;；：:（）()【】“”"'‘’\[\]\/_–—−‑‐-]+/g, '')
    .replace(/心理弹性|复原力/g, '心理韧性')
    .replace(/压力性溃疡|压疮|褥疮/g, '压力性损伤')
    .replace(/照顾者负担|照护者负担/g, '照护负担')
    .replace(/自我效能感/g, '自我效能')
    .replace(/米谢尔/g,'米歇尔').replace(/柯尔卡巴/g,'科尔卡巴')
    .replace(/奥雷姆/g,'奥瑞姆').replace(/自我护理/g,'自护');
  function parse(value) {
    let raw = width(value).trim();
    const prefix = raw.match(/^(作者|author|题名|篇名|标题|题目|title)\s*:\s*/i);
    let field = '';
    if (prefix) {
      field = /作者|author/i.test(prefix[1]) ? 'author' : 'title';
      raw = raw.slice(prefix[0].length);
    }
    const pmc = raw.match(/^(?:(?:https?:\/\/)?pmc\.ncbi\.nlm\.nih\.gov\/articles\/|pmcid\s*:?\s*)?(PMC\d+)\/?(?:[?#].*)?$/i);
    if(pmc)return {field:'pmc',id:pmc[1].toLowerCase()};
    const pmid = raw.match(/^(?:pmid\s*:?\s*|(?:https?:\/\/)?pubmed\.ncbi\.nlm\.nih\.gov\/)([1-9]\d{0,9})\/?(?:[?#].*)?$/i) || raw.match(/^([1-9]\d{5,9})$/);
    let doi = raw.replace(/^doi\s*:\s*/i,'');
    if (/^(?:https?:\/\/)?(?:dx\.)?doi\.org\//i.test(doi)) {
      doi=doi.replace(/^(?:https?:\/\/)?(?:dx\.)?doi\.org\//i,'').split(/[?#]/)[0];
      try {doi=decodeURIComponent(doi);} catch (_) {}
    }
    doi=doi.replace(/[，,。;；.]+$/, '');
    if (pmid) return {field:'pmid', id:pmid[1]};
    if (/^10\.\d{4,9}\/\S+$/i.test(doi)) {
      return {field:'doi', id:doi.toLowerCase()};
    }
    const groups=raw.split(/\s+OR\s+|[|｜]/i).map(g=>g.split(/[\s,，、;；]+/)
      .filter(t=>!/^and$/i.test(t)).map(fold).filter(Boolean)).filter(g=>g.length);
    return {field,groups,empty:!raw && !prefix};
  }
  const cache = new WeakMap();
  function index(row) {
    if (cache.has(row)) return cache.get(row);
    const titles=[row.name||row.title,row.abbr,row.category,row.group,row.scene,row.originalName,aliases[row.id],row.keywords].filter(Boolean).map(fold);
    const refs=(row.refs||[]).map(ref=>ref.title+' '+ref.url);
    const lines=(row.lines||[]).concat(refs,(row.fields||[]).map(f=>f.label+' '+f.options.join(' ')));
    const doc=[row.summary,...lines].join('\n');
    const identifiers={doi:[],pmid:[],pmc:(doc.toLowerCase().match(/pmc\d+/g)||[])};
    doc.replace(/(?:PMID\s*[:：]?\s*|pubmed\.ncbi\.nlm\.nih\.gov\/)([1-9]\d{0,9})/ig,(_,id)=>identifiers.pmid.push(id));
    doc.replace(/10\.\d{4,9}\/[^\s"<>，。；、\u4e00-\u9fff]+/ig,id=>identifiers.doi.push(id.toLowerCase().replace(/[.,;]+$/,'')));
    const result={titles,body:fold(doc),lines:lines.map(s=>[fold(s),s]),identifiers,refs:refs.map(fold)};
    cache.set(row,result);
    return result;
  }
  function match(row, query) {
    if(query.empty)return {rank:0};
    const {titles,body,lines,identifiers,refs}=index(row);
    if(query.id) {
      if(!identifiers[query.field].includes(query.id))return null;
      const found=lines.find(l=>l[0].includes(fold(query.id)));
      return {rank:150,excerpt:found && found[1]};
    }
    let best=null;
    for(const terms of query.groups){
      const reference = query.field && refs.find(r=>terms.every(t=>r.includes(t)));
      if(query.field==='author'&&!reference&&!terms.every(t=>fold(row.abbr).includes(t))) continue;
      if(query.field==='title'&&!reference&&!terms.every(t=>titles[0].includes(t))) continue;
      if(!terms.every(t=>titles.some(s=>s.includes(t))||body.includes(t))) continue;
      let rank=terms.reduce((n,t)=>n+(titles[0]===t?110:titles[0].includes(t)?65:titles.some(h=>h===t)?60:titles.some(h=>h.includes(t))?40:1),0);
      if (reference) rank+=80;
      if(best && best.rank>=rank)continue;
      const missing=terms.filter(t=>!titles.some(s=>s.includes(t)));
      const wants=missing.length?missing:terms;
      const hit=lines.find(l=>reference ? l[0]===reference : wants.every(t=>l[0].includes(t)))||lines.find(l=>wants.some(t=>l[0].includes(t)));
      best={rank,excerpt:hit && (reference||missing.length||!row.type) ? hit[1] : ''};
    }
    return best;
  }
  // These are related English keywords, not a translation of the entire query.
  // Only a deliberate second search can send them to an external index.
  const topics = [
    [/心理弹性|心理韧性|复原力/,'resilience'],
    [/照护负担|照护者负担|照顾者负担/,'caregiver burden'],
    [/照护准备度|照顾者准备度/,'caregiver preparedness'],
    [/自我效能/,'self efficacy'],[/出院准备/,'readiness for hospital discharge'],
    [/衰弱/,'frailty'],[/疾病不确定/,'uncertainty in illness'],
    [/症状群/,'symptom cluster'],[/舒适理论/,'comfort theory'],
    [/跌倒/,'fall prevention'],[/压疮|压力性损伤|褥疮/,'pressure injury'],
    [/压力性溃疡/,'pressure ulcer'],[/睡眠/,'sleep quality'],
    [/职业倦怠/,'burnout'],[/同情心疲乏|共情疲劳/,'compassion fatigue'],
    [/交接班|护理交接/,'nursing handover'],[/谵妄/,'delirium'],[/疼痛/,'pain'],
    [/健康素养/,'health literacy'],[/健康教育|健康宣教/,'patient education'],
    [/自护|自我护理|自我照护/,'self care'],[/手卫生/,'hand hygiene'],
  ];
  function english(query){
    const value=width(query).trim();
    if(value.length>70 || /[:：/]|^10\./.test(value))return '';
    const pair=topics.find(([pattern])=>pattern.test(value));
    if(!pair)return '';
    const suffix=/老年|高龄/.test(value)?' older adults':/护士/.test(value)?' nurses':/护理/.test(value)&&!pair[1].includes('nursing')?' nursing':'';
    return pair[1]+suffix;
  }
  return {parse,match,fold,english};
})();
if (typeof module !== 'undefined') module.exports = nursingSearch;
