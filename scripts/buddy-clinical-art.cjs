// Original line icons for the WeChat tabs and shortcut tiles. Regenerate with sharp.
const path = require('node:path');
const sharp = require('sharp');
const nav = {
  home:'M3 11.5 12 4l9 7.5M5 10.5V21h14V10.5M9.5 21v-6h5v6',
  scale:'M6 3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3V6q0-3 3-3M6.5 8h11m-11 4h11m-11 4H13',
  theory:'M9.5 5.5a2.5 2.5 0 1 1 5 0 2.5 2.5 0 1 1-5 0M10.5 8 6 15M13.5 8l4.5 7M8.5 18H16M3 18a2.5 2.5 0 1 1 5 0 2.5 2.5 0 1 1-5 0M16 18a2.5 2.5 0 1 1 5 0 2.5 2.5 0 1 1-5 0',
  user:'M8 7a4 4 0 1 1 8 0 4 4 0 1 1-8 0M4 21v-1a8 7 0 0 1 16 0v1M8 21h8',
};
const tools = {
  scale:'M8 4H6q-2 0-2 2v14q0 2 2 2h12q2 0 2-2V6q0-2-2-2h-2M9 2h6v4H9zM8 11h.5m3 0H16m-8 5h.5m3 0H16',
  survey:'M8 4H6q-2 0-2 2v14q0 2 2 2h3M16 4h2q2 0 2 2v1M9 2h6v4H9zM12 18l8-8 2.6 2.6-8 8-3.4 1zM18 12l2.5 2.5',
  sample:'M6 2h12q1.5 0 1.5 2v16q0 2-1.5 2H6q-1.5 0-1.5-2V4q0-2 1.5-2M8 5h8v3H8zM8 12h.3m3.5 0h.3m3.5 0h.3M8 15.5h.3m3.5 0h.3m3.5 0v3.4M8 19h.3m3.5 0h.3',
  stats:'M3 3v16q0 2 2 2h16M8 17v-6m5 6V4m5 13V8',
  journal:'M11 21H5q-1 0-1-1V3q0-1 1-1h9l6 6v5M14 2v6h6M14 18h8m-3-3 3 3-3 3',
  heart:'M12 21C-7 9 6-2 12 6 18-2 31 9 12 21M6 11h3l2-3 2 6 2-3h3',
};
function png(name, d, ink, weight, bg){
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 32 32">'+
    (bg?'<defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="'+bg[0]+'"/><stop offset="1" stop-color="'+bg[1]+'"/></linearGradient></defs><rect x="0" y="0" width="32" height="32" rx="9" fill="url(#g)"/>':'')+
    '<path fill="none" stroke-linecap="round" stroke-linejoin="round" stroke="'+ink+'" stroke-width="'+weight+'" transform="'+(bg?'translate(6 6) scale(.83333)':'translate(2 2) scale(1.1666)')+'" d="'+d+'"/></svg>';
  return sharp(Buffer.from(svg)).png().toFile(path.resolve(__dirname,'../nursebuddy/assets/'+name+'.png'));
}
const work=[];
for(const [name,d] of Object.entries(nav)){
  work.push(png('nav'+name,d,'#7c8999',1.9),png('nav'+name+'-on',d,'#e55394',2.4));
}
for(const [name,d] of Object.entries(tools)){
  work.push(png('tool-'+name,d,'#ffffff',1.55,['scale','sample','heart'].includes(name)?['#ff95c5','#ec508f']:['#68bcff','#126ffa']));
}
Promise.all(work).then(()=>console.log(work.length+' icons rendered'));
