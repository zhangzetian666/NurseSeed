const db = require('./clinical');
const office = require('./office');
const survey = require('./survey');
const math = require('./calculations');
const tips = [
  '开题前先写清研究对象、测量时间和主要结局。把这三项对齐，再画技术路线图。',
  '测量心理弹性时，要写明所用量表的版本、语言、使用授权和评估时点。',
  '同一人住院期间跌倒两次，统计事件数和统计发生过跌倒的人数会得到不同的结果。',
  '做随访表时，把拒访、失联和不适用分开编码，别把缺失值填成 0。',
  '用理论搭框架，先把每个概念对应到可观察的变量，再注明谁来记录、何时测量。',
];
const titles = {
  concept:['CONCEPTS','护理概念解析','按护理方向找'], theory:['NURSING THEORY','护理理论库','按主题分类'],
  scale:['MEASURES','量表库','按分类浏览'], form:['CLINICAL RECORDS','临床记录单','按护理场景找'],
  journal:['JOURNALS','投稿助手','期刊分类'],
};
const lessons = ['按主题找','相似理论辨析','框架图怎么画','理论基础怎么写'];
const filters = (kind, mode) => {
  const rows = db.search(kind, '');
  return [{name:'全部', count:rows.length}].concat(db.listGroups(kind, mode));
};
const counts = {};
db.tabs.forEach(x=>{counts[x.key]=x.count;});
const data = {
  banners:[
    {route:'concept', title:'护理科研，从概念开始', sub:'查定义、选工具、读原文', color:'ocean'},
    {route:'survey', title:'问卷设计助手', sub:'按研究对象与主题生成问卷和变量表', color:'rose'},
    {route:'form', title:'病区交接有据可查', sub:'从跌倒复盘到出院宣教，按场景做记录', color:'violet'},
  ],
  tiles:[
    {name:'量表查询',icon:'scale',hint:'收录量表 '+counts.scale+' 个'},
    {name:'问卷设计',icon:'survey',hint:'生成问卷与收集表'},
    {name:'样本量估算',icon:'sample',hint:'多种计算公式'},
    {name:'统计分析',icon:'stats',hint:'描述性统计'},
  ],
  concepts:['cc13','cc01','cc14','cc15','cc16','cc17'].map(id=>({id,name:id==='cc01'?'心理弹性':db.byId[id].name})),
  counts, directions:db.listGroups('concept').length, tips, tipIndex:0,
  scales:db.search('scale',''), theories:db.search('theory',''), lessons,
  libraryQuery:'', libraryHits:[], catalog:'', catalogTitle:[], catalogQuery:'', catalogRows:[], filters:[], mode:'group', chosen:'全部', lesson:0,
  expandedFont:false, sourcePreview:null, refs:[], relations:[], comparison:null, focus:0, answers:[], recorded:0,
  panels:['核心概念与模型','框架图改造','理论基础怎么写','文献与答疑'],
  designs:survey.designs, design:0, surveyTab:0, surveyValues:['','',''], generated:null,
  surveyLabels:['研究题目','研究对象','研究主题'], exampleSurvey:['住院患者睡眠质量及其影响因素','成人住院患者','睡眠质量与夜间疼痛'],
  calcNames:math.calculators.slice(0,3).map(x=>x.name),calcIndex:0,calc:null,numbers:[],computed:'',problem:'',
};
const top = (scrollTop=0) => wx.pageScrollTo({scrollTop,duration:0});
function copy(data) {
  if (data) wx.setClipboardData({data,fail:()=>wx.showToast({title:'请长按正文复制',icon:'none'})});
}
function selected(x, answers) {
  return x.fields.map((f,i)=>f.label+'：'+(answers[i]||'未填写'));
}
function content(d) {
  const x = d.current;
  const body = [x.abbr+' · '+x.group,x.intro];
  if (x.fields) body.push('## 记录练习',selected(x,d.answers).join('\n'));
  x.sections.forEach(s=>body.push('## '+s.title,s.body));
  if (d.comparison) body.push('## 与'+d.comparison.name+'对照',d.comparison.intro);
  body.push('资料供科研与教学参考，请核对原文和工具使用要求。');
  return body;
}
function clinicalState(x,focus,answers) {
  const contrast=db.byId[x.contrast];
  return {
    current:x,view:'clinical',refs:db.provenance(x),relations:db.neighbors(x),
    comparison:contrast?Object.assign(db.brief(contrast),{model:contrast.model}):null,
    focus,answers,recorded:answers.filter(Boolean).length,
  };
}
const methods = {
  nextTip(){this.setData({tipIndex:(this.data.tipIndex+1)%tips.length});},
  bannerTap(e){
    const route=e.currentTarget.dataset.route;
    if(route==='survey')return this.startSurvey();
    this.startList(route);
  },
  launch(e) {
    const i=Number(e.currentTarget.dataset.i);
    if(i===0)return this.switchTab(4);
    if(i===1)return this.startSurvey();
    this.beginCalc(i===2?0:3);
  },
  // Stack only keeps the previous id and navigation state. No form data is persisted.
  pushView(next) {
    const d=this.data;
    this.trail.push({view:d.view,id:d.current&&d.current.id,focus:d.focus,offset:this.offset,answers:d.answers});
    if(this.trail.length>24)this.trail.shift();
    this.setData(Object.assign({current:null},next));
    this.offset=0;
    top();
  },
  previousView() {
    const state=this.trail.pop();
    if(this.data.view==='literature')this.resetPapers('',0);
    const back={view:state.view,current:null,generated:null,surveyValues:['','',''],numbers:[],computed:'',answers:[]};
    if(state.view==='clinical'){
      const x=db.byId[state.id];
      Object.assign(back,clinicalState(x,state.focus,state.answers),{liked:this.data.likes.includes(x.id)});
    }
    this.setData(back);
    this.refresh();
    this.offset=state.offset;
    top(state.offset);
  },
  libraryFilter(e) {
    const q=e.detail.value;
    this.setData({libraryQuery:q,libraryHits:q.trim()?db.search(this.data.tab===4?'scale':'theory',q):[]});
  },
  clearLibrary(){this.libraryFilter({detail:{value:''}});},
  catalogOpen(e){
    const d=e.currentTarget.dataset;
    this.startList(d.type,d.mode,Number(d.lesson)||0);
  },
  startList(catalog,mode='group',lesson=0){
    this.pushView({view:'catalog',catalog,mode,lesson,catalogTitle:titles[catalog],chosen:'全部',
      filters:filters(catalog,mode),catalogRows:db.search(catalog,''),catalogQuery:''});
  },
  catalogInput(e) {this.updateCatalog(e.detail.value,this.data.chosen);},
  selectGroup(e){this.updateCatalog(this.data.catalogQuery,e.currentTarget.dataset.group);},
  resetCatalog(){this.updateCatalog('','全部');},
  updateCatalog(catalogQuery,chosen){
    const d=this.data;
    this.setData({catalogQuery,chosen,catalogRows:db.search(d.catalog,catalogQuery,chosen,d.mode)});
  },
  openClinical(x) {
    const d=this.data;
    const focus=d.view==='catalog' && d.lesson>1 ? d.lesson-1 : 0;
    this.pushView(Object.assign(clinicalState(x,focus,[]),{liked:d.likes.includes(x.id)}));
  },
  enlarge(){this.setData({expandedFont:!this.data.expandedFont});},
  focusSection(e){this.setData({focus:Number(e.currentTarget.dataset.i)});top();},
  record(e){
    const d=e.currentTarget.dataset;
    const answers=this.data.answers.slice();
    const value=this.data.current.fields[d.i].options[d.j];
    answers[d.i]=answers[d.i]===value?'':value;
    this.setData({answers,recorded:answers.filter(Boolean).length});
  },
  resetRecord(){this.setData({answers:[],recorded:0});},
  copyRecord(){copy([this.data.current.name].concat(selected(this.data.current,this.data.answers)).join('\n'));},
  copySection(e){
    const s=this.data.current.sections[e.currentTarget.dataset.i];
    copy(s.title+'\n'+s.body);
  },
  copyRef(e){
    const d=e.currentTarget.dataset,r=this.data.refs[d.i];
    copy(d.url?r.url:r.title+'\n'+r.url);
  },
  queryRef(e){
    const r=this.data.refs[e.currentTarget.dataset.i];
    if(!r.query)return;
    this.resetPapers(r.query,3);
    this.pushView({view:'literature',sourcePreview:r});
    return this.findPapers();
  },
  copyClinical(){
    const d=this.data;
    copy([d.current.name].concat(content(d),['来源与原文'],d.refs.map(r=>r.title+'\n'+r.url)).join('\n\n').replace(/^## /gm,''));
  },
  exportClinical(){
    const d=this.data,x=d.current;
    this.openOffice(x.id,'docx',()=>office.word(x.name,content(d),x.refs));
  },
  openOffice(id,fileType,build) {
    if(this.data.downloading)return;
    this.setData({downloading:true});
    const fail=()=>{
      this.setData({downloading:false});
      wx.showModal({title:'文档打开失败',content:'请检查微信版本和剩余空间，也可直接复制内容。',showCancel:false});
    };
    try{
      const filePath=wx.env.USER_DATA_PATH+'/'+id+'.'+fileType;
      wx.getFileSystemManager().writeFile({filePath,data:build(),encoding:'base64',fail,
        success:()=>wx.openDocument({filePath,fileType,showMenu:true,fail,success:()=>{
          this.setData({downloading:false});
          if(db.byId[id]){
            const recent=[id].concat(this.data.recent.filter(r=>r!==id));
            try{wx.setStorageSync('recent',recent);}catch(_){wx.showToast({title:'未保存打开记录',icon:'none'});}
            this.setData({recent});
            this.refresh();
          }
        }})});
    }catch(_){fail();}
  },
  startSurvey(){
    this.pushView({view:'survey',design:0,surveyTab:0,surveyValues:['','',''],generated:null,problem:''});
  },
  surveyMode(e){this.setData({surveyTab:Number(e.currentTarget.dataset.i)});},
  surveyDesign(e){this.setData({design:Number(e.currentTarget.dataset.i),generated:null,problem:''});},
  surveyChange(e){
    const surveyValues=this.data.surveyValues.slice();
    surveyValues[Number(e.currentTarget.dataset.i)]=e.detail.value;
    this.setData({surveyValues,generated:null,problem:''});
  },
  surveyExample(){this.setData({surveyValues:data.exampleSurvey.slice(),generated:null,problem:''});},
  createSurvey(){
    const a=this.data.surveyValues.map(s=>s.trim());
    if(a.some(s=>!s))return this.setData({problem:'请填好研究题目、对象与主题。'});
    try{
      const g=survey.create(a[0],a[1],a[2],survey.designs[this.data.design]);
      this.setData({generated:{paragraphs:g.paragraphs,rows:g.rows,body:g.paragraphs.join('\n\n').replace(/^##\s*/gm,''),table:g.rows.map(r=>r.join(' · '))},problem:''},()=>{
        wx.pageScrollTo({selector:'#survey-output',duration:200});
      });
    }catch(e){this.setData({problem:e.message});}
  },
  saveSurvey(){
    const d=this.data,g=d.generated,title=d.surveyValues[0].trim();
    if(!g)return;
    if(d.surveyTab===1)this.openOffice('survey','xlsx',()=>office.sheet(title,g.rows,g.rows.slice(1).map(r=>r[1])));
    else this.openOffice('survey','docx',()=>office.word(title,g.paragraphs,[]));
  },
  copySurvey(){
    const d=this.data;
    copy(d.surveyTab?d.generated.rows.map(r=>r.join('\t')).join('\n'):d.generated.body);
  },
  beginCalc(i){
    this.pushView({view:'calc',calcIndex:i,calc:math.calculators[i],numbers:[],problem:'',computed:''});
  },
  chooseCalc(e){
    const i=Number(e.currentTarget.dataset.i);
    this.setData({calcIndex:i,calc:math.calculators[i],numbers:[],problem:'',computed:''});
  },
  numberInput(e){
    const numbers=this.data.numbers.slice();
    numbers[Number(e.currentTarget.dataset.i)]=e.detail.value;
    this.setData({numbers,computed:'',problem:''});
  },
  numberExample(){this.setData({numbers:this.data.calc.fields.map(f=>f.example),computed:'',problem:''});},
  compute(){
    try{
      const numbers=this.data.calc.fields.map((_,i)=>this.data.numbers[i]||'');
      this.setData({computed:math.calculate(this.data.calcIndex,numbers),problem:''},()=>{
        wx.pageScrollTo({selector:'#calc-output',duration:200});
      });
    }catch(e){this.setData({problem:e.message,computed:''});}
  },
  copyNumbers(){copy(this.data.calc.name+'\n'+this.data.computed+'\n'+this.data.calc.ref.url);},
  copyFormula(){copy(this.data.calc.ref.url);},
};
module.exports={data,methods};
