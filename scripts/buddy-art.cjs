// Original illustrations and line icons. Rebuild with Node.js + sharp, no network access.
const sharp = require('sharp');
const fs = require('node:fs');
const path = require('node:path');
const out = path.join(__dirname, '../nursebuddy/assets');
fs.mkdirSync(out, { recursive: true });
const tasks = [];
function png(name, content, w = 24, h = 24, scale = 4) {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'" width="'+(w*scale)+'" height="'+(h*scale)+'">'+content+'</svg>';
  tasks.push(sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(path.join(out, name+'.png')));
}
const gradient = (id, a, b) => '<linearGradient id="'+id+'" x1="0" y1="0" x2="0.72" y2="1"><stop stop-color="'+a+'"/><stop offset="1" stop-color="'+b+'"/></linearGradient>';
function strokes(mark, color, width=1.9) {
  return '<g fill="none" stroke="'+color+'" stroke-linecap="round" stroke-linejoin="round" stroke-width="'+width+'">'+mark+'</g>';
}
const nav = {
  home: '<path d="M3 10L10.4 3.3Q12 2 13.6 3.3L21 10V19Q21 21 19 21H5Q3 21 3 19Z"/><path d="M9 16.5Q12 18.5 15 16.5"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  star:'<path d="M11 3.1Q12 1.4 13 3.1L15.5 8.1L21 9Q22.7 9.3 21.5 10.6L17.4 14.6L18.4 20.1Q18.7 21.9 17.1 21L12 18.45L6.9 21Q5.3 21.9 5.6 20.1L6.6 14.6L2.5 10.6Q1.3 9.3 3 9L8.5 8.1Z"/>',
  user:'<circle cx="12" cy="7.5" r="4.5"/><path d="M3.8 19.5Q4.7 14 12 14Q19.3 14 20.2 19.5Q20.5 21 18.5 21H5.5Q3.5 21 3.8 19.5Z"/>'
};
for (const [name, mark] of Object.entries(nav)) {
  png(name, strokes(mark, '#758786', 1.8));
  const filled = mark.replace('<path d="M9','<path stroke="white" d="M9');
  png(name+'-on', strokes(filled, '#008675', 1.8).replace('fill="none"', 'fill="#008675"'));
}
const controls = {
  search:'<circle cx="10.5" cy="10.5" r="7.6"/><path d="M16 16L21 21"/>',
  back:'<path d="M14.5 4L6.5 12L14.5 20"/>',
  next:'<path d="M9 5L16 12L9 19"/>',
  arrow:'<path d="M4 12H20M13 5L20 12L13 19"/>',
  download:'<path d="M12 3V16M6.7 10.6L12 16L17.3 10.6M3 16V19Q3 21 5 21H19Q21 21 21 19V16"/>',
  share:'<path d="M15 4L22 11L15 18V14Q6 14 2 20Q3 9 15 8Z"/>',
  copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M4 16Q2.5 16 2.5 14V4.5Q2.5 2.5 4.5 2.5H14Q16 2.5 16 5"/>',
  history:'<path d="M3 10A9 9 0 1 1 4.5 17M2 5V10H7M12 7V12L15 14"/>',
  privacy:'<path d="M12 2L20 5V11Q20 18 12 22Q4 18 4 11V5Z"/><path d="M8.5 11.5L11 14L15.5 9"/>',
  clear:'<circle cx="12" cy="12" r="10" fill="#a3b5b4" stroke="none"/><path stroke="white" d="M9 9L15 15M9 15L15 9"/>',
  book:'<path d="M2 4Q7 3 12 6Q17 3 22 4V19Q17 18 12 21Q7 18 2 19ZM12 6V21"/>',
};
for (const [name, mark] of Object.entries(controls)) png(name, strokes(mark, ['arrow','download'].includes(name) ? '#ffffff' : ['next','search'].includes(name) ? '#758d8b' : '#117e72'));
png('saved', strokes(nav.star,'#f6a437').replace('fill="none"', 'fill="#ffb543"'));
const symbols = {
  topic: ['#54dbbd', '#009b85', '<circle cx="11" cy="11" r="7" fill="white" fill-opacity=".38"/><circle cx="11" cy="11" r="6.6"/><path d="M16 16L21 21M8 11H14M11 8V14"/>'],
  form:['#5ddbc6','#00927c','<path fill="white" fill-opacity=".2" d="M5 3H15L19 7V21H5Z"/><path d="M14 3V8H19M9 12H15M9 16H14"/>'],
  slides:['#ffbb70','#f16c42','<path d="M3 4H21V16H3ZM12 16V20M8 21L12 20L16 21M7 12L11 8L14 11L17 8"/>'],
  term:['#7ac5ff','#367ae5','<path fill="white" fill-opacity=".2" d="M2 5Q7 4 12 7Q17 4 22 5V19Q17 18 12 21Q7 18 2 19ZM12 7V21"/><path d="M5.5 9.5L9 10.5M15 10.5L18.5 9.5"/>'],
  quiz:['#b8a6ff','#7658d8','<path d="M8 5H5Q4 5 4 7V19Q4 21 6 21H18Q20 21 20 19V7Q20 5 18 5H16M8 3H16V7H8ZM8 14L11 17L16 11"/>'],
  tools:['#4fcfcd','#007990','<path d="M4 19L5 14L16 3L21 8L10 19L4 20ZM13 6L18 11M5 14L10 19M15 20H21"/>'],
  pico:['#77dbbd','#08897e','<path fill="white" stroke="none" d="M10.5 3Q12 11 19 12Q12 13 10.5 21Q9 13 2 12Q9 11 10.5 3ZM18 1Q19 5 23 6Q19 7 18 11Q17 7 13 6Q17 5 18 1"/>'],
};
for (const [name,[a,b,mark]] of Object.entries(symbols)) {
  const art = '<defs>'+gradient('c',a,b)+'</defs><rect x="2" y="2" width="44" height="44" rx="14" fill="url(#c)"/><path d="M2 25V16Q2 2 16 2H32Q44 2 46 16Q24 13 2 32Z" fill="#fff" opacity=".09"/><g transform="translate(9 9) scale(1.25)">'+strokes(mark,'#fff',1.8)+'</g>';
  png(name, art,48,48,3);
}
// An open field notebook beneath a magnifier. Drawn on a transparent canvas.
png('notebook', `<defs>
${gradient('cover','#17b5a0','#006f68')}${gradient('paper','#ffffff','#def5f2')}
${gradient('lens','#ffffff','#b8ebed')}${gradient('rim','#ffca85','#ff8751')}
${gradient('spine','#1d887c','#064f50')}
<radialGradient id="shadow"><stop stop-color="#047561" stop-opacity=".31"/><stop offset="1" stop-color="#047561" stop-opacity="0"/></radialGradient>
</defs>
<ellipse cx="161" cy="238" rx="146" ry="29" fill="url(#shadow)"/>
<circle cx="172" cy="130" r="119" fill="#fff" opacity=".42"/>
<circle cx="172" cy="130" r="108" fill="none" stroke="#fff" stroke-width="1.6" stroke-dasharray="6 8"/>
<path d="M20 126l4 -11 4 11 11 4-11 4-4 11-4-11-11-4Z M284 48l4-12 4 12 11 4-11 4-4 12-4-12-11-4Z" fill="#fff"/>
<circle cx="37" cy="69" r="6" fill="#4fcbb8"/><circle cx="289" cy="134" r="6" fill="#ffa872"/>
<g transform="rotate(-10 157 156)">
<path d="M48 98Q112 83 155 113Q208 82 265 102L295 225Q219 207 164 244Q97 209 25 222Z" fill="url(#spine)"/>
<path d="M48 88Q112 73 155 103Q208 72 265 92L293 215Q219 197 164 234Q97 199 25 212Z" fill="url(#cover)"/>
<path d="M58 94L154 104L257 96L277 204Q217 189 163 225Q99 195 40 202Z" fill="#a3d9d1"/>
<path d="M60 89L154 99L255 91L276 198Q217 183 163 220Q99 190 41 196Z" fill="#fff"/>
<path d="M60 85L154 94L255 86L274 193Q217 178 163 215Q99 185 43 191Z" fill="#b2e1d7"/>
<path d="M62 78Q110 66 155 96L163 210Q104 175 45 186Z" fill="url(#paper)"/>
<path d="M155 96Q197 62 250 74L274 187Q216 173 163 210Z" fill="#fafffe"/>
<path d="M155 96L163 210L174 201L165 89Z" fill="#6abcb1" opacity=".19"/>
<path d="M75 99Q106 94 136 110M72 116Q106 111 137 127M70 133Q106 128 139 144M68 150Q106 145 141 161M66 167Q95 161 117 171" stroke="#92d7ce" stroke-width="6" fill="none" stroke-linecap="round"/>
<path d="M186 165V135H198V165ZM207 161V113H219V161ZM228 159V123H240V159Z" fill="#64d2bc"/>
<path d="M89 178L80 231L94 224L104 237L111 180Z" fill="url(#rim)"/>
</g>
<g transform="translate(169 83) rotate(-9)">
<rect x="38" y="-8" width="103" height="19" rx="7" fill="#125e58" transform="rotate(54)"/>
<rect x="70" y="-14" width="88" height="32" rx="15" fill="url(#spine)" transform="rotate(54)"/>
<path d="M74 -6L144 -6" stroke="#56beac" stroke-width="6" stroke-linecap="round" transform="rotate(54)"/>
<circle cy="6" r="64" fill="#d47c45"/>
<circle r="64" fill="url(#rim)"/><circle r="53" fill="#d48244"/><circle cy="3" r="50" fill="url(#lens)"/>
<circle cx="2" cy="3" r="42" fill="#7adccb" opacity=".3"/>
<path d="M-38 2A38 38 0 0 1 0 -35" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/>
<path d="M-8 -17H9V-1H25V16H9V31H-8V16H-24V-1H-8Z" fill="url(#cover)" stroke-linejoin="round" stroke="#10a995" stroke-width="4"/>
</g>
<path d="M77 25L81 38L94 42L81 46L77 59L73 46L60 42L73 38Z" fill="#ff9a65"/>`,320,270,2);
Promise.all(tasks).then(() => console.log(tasks.length+' nursebuddy assets ready.'));
