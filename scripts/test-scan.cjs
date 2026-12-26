/* eslint-disable @typescript-eslint/no-require-imports */
// 拍照分析：匹配、推荐、地区限制。运行：node scripts/test-scan.cjs
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const root=path.join(__dirname,'..','src');const cache={};
function load(spec,from){
  let f=spec.startsWith('@/')?path.join(root,spec.slice(2)):spec.startsWith('.')?path.join(path.dirname(from),spec):null;
  if(!f) return require(spec);
  f=['','.ts','.tsx','.json'].map(e=>f+e).find(x=>fs.existsSync(x)&&fs.statSync(x).isFile());
  if(cache[f]) return cache[f].exports;
  const m=cache[f]={exports:{}};
  if(f.endsWith('.json')){m.exports=JSON.parse(fs.readFileSync(f,'utf8'));return m.exports;}
  const js=ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  new Function('module','exports','require',js)(m,m.exports,s=>load(s,f));return m.exports;
}
const s=load('@/lib/scan-match',__filename);
const {catalogueProducts}=load('@/lib/catalogue',__filename);
const {hasPublishedScore}=load('@/lib/shopping',__filename);

// 每款有评分的猫粮：用自己的品牌、名称、重量去找，前 4 个里要有自己（或同名同重量的）
const scored=catalogueProducts.filter(hasPublishedScore);let found=0;const missed=[];
for(const p of scored){const c=s.findCandidates(p.brand,p.name_en,p.weight_g);if(c.some(x=>x.id===p.id))found++;else missed.push(`${p.brand} | ${p.name_en}`);}
assert.ok(found/scored.length>=.95,`self-match ${found}/${scored.length}\n${missed.join('\n')}`);
assert.deepEqual(s.findCandidates('Nonexistent Brand','Tuna',null),[]);
assert.deepEqual(s.findCandidates('','Tuna',null),[],'no brand, no match');
const own={...scored[0],id:'00000000-0000-4000-8000-000000000000',brand:'Zzz Local',name_en:'Zzz Local Tuna 1kg'};
assert.equal(s.findCandidates('Zzz Local','Tuna',1000,[own])[0].id,own.id,'approved scans can be matched');

for(const category of ['dry','wet']){
  const r=s.recommend({category,food_purpose:'complete',product_name:'Tuna Adult'},60);
  assert.ok(r.length>0&&r.length<=3);
  assert.ok(r.every(p=>p.category===category&&p.food_purpose==='complete'&&hasPublishedScore(p)&&p.final_score>60&&s.lifeStageOf(p.name_en)==='adult'));
  assert.ok(r.every((p,i)=>!i||r[i-1].final_score>=p.final_score),'ranked by score');
  assert.equal(new Set(r.map(p=>p.brand)).size,r.length);
}
assert.ok(s.recommend({category:'dry',food_purpose:'complete',product_name:'Kitten'},0).every(p=>s.lifeStageOf(p.name_en)==='kitten'));
assert.deepEqual(s.recommend({category:'dry',food_purpose:'complete',product_name:'Tuna'},100),[]);
for(const z of ['Asia/Kuala_Lumpur','Asia/Kuching','Asia/Singapore','Asia/Jakarta','Europe/Moscow',undefined]) assert.equal(s.scanAllowedIn(z),true,String(z));
for(const z of ['Europe/London','Europe/Berlin','Europe/Zurich','Atlantic/Reykjavik','Asia/Nicosia']) assert.equal(s.scanAllowedIn(z),false,z);
console.log(`PASS: scan self-match ${found}/${scored.length}; recommendations same type, life stage, ranked by score; region gate`);
if(missed.length)console.log('missed:',missed.join(' ; '));
