// Executed by the Windows host only in an isolated, disposable self-test profile.
async function selfTest(){
 const log=text=>host('qa',{text}),assert=(ok,msg)=>{if(!ok)throw Error(msg)},snap=async(name)=>{await new Promise(r=>setTimeout(r,240));await host('snap',{name})};
 await log('Start UI and export checks');await snap('home');
 start();await snap('wizard');for(let i=1;i<=5;i++)actions.step(i);actions.step(6);assert(p.topic,'wizard');await snap('card');
 go('topic');actions.savePico('');await snap('topic');go('chat');actions.prompt('如何检索文献？');actions.answer('');assert(p.chat.length===1,'chat');
 for(let a of Object.keys(pages)){go(a);assert($('view').textContent.length>10,'empty page '+a);if(document.querySelector('#view [data-lucide]:not(svg)'))await log('Missing icon '+a+' '+document.querySelector('#view [data-lucide]:not(svg)').dataset.lucide)}
 for(let i=0;i<kits.length;i++){actions.kit(i);storeDraft()}
 await actions.pack();go('stats');await actions.load();assert(dataset().n===4,'csv');actions.demoData();actions.run();await snap('stats');actions.keepStats();await actions.chart('stats|PNG');await actions.chart('stats|SVG');await actions.chart('stats|PDF');
 go('qc');for(let i of [1,2]){actions.qcTab(i);actions.qcSample();actions.drawQC();await actions.chart('qc|SVG')}
 go('learn');actions.lt(1);document.querySelectorAll('input[value="0"]').forEach(x=>x.checked=true);actions.grade('',document.querySelector('button[data-a="grade"]'));assert(S.quiz.length===12,'quiz');
 go('write');await actions.docExport();docIndex=1;render();await actions.docExport();go('ppt');p.slides=newSlides();render();await snap('slides');await actions.exportSlides();
 await persist('self-test');let stored=JSON.parse((await host('init')).state);assert(stored.active===p.id&&stored.projects[0].slides.length===7,'persistence');await log('Offline PASS');
 if(location.search.includes('net')){
 let query='"pressure injury" AND nursing';let rows=await Promise.allSettled(['PubMed','Europe PMC'].map(source=>host('search',{source,query})));for(let r of rows){if(r.status==='fulfilled'){let n=mergePapers(p.papers,r.value,query);await log((r.value[0]?.source||'empty')+' '+r.value.length+' hits, '+n+' duplicates')}else await log('API failed '+r.reason.message)}
 go('lit');await snap('literature');let x=p.papers.find(x=>x.doi);if(x){try{let r=await host('verify',{doi:x.doi});await log('Crossref match '+(normalize(x.title)===normalize(r.title)))}catch(e){await log('Crossref '+e.message)}}
 }
 await host('finish',{text:'PASS'});
}
