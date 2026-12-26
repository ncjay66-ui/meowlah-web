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

const g=load('@/lib/ingredients',__filename), l=load('@/lib/label-reading',__filename);
const kinds=t=>g.parseIngredients(t).map(i=>i.kind).join();
assert.equal(kinds('Chicken, Water Sufficient for Processing, Lamb Heart, Lamb Lung, New Zealand Green Mussel, Flaxseed Flakes, Dried Kelp, Taurine, Vitamin E Supplement.'),'meat,water,organ,organ,meat,fibre,fibre,nutrient,nutrient');
assert.equal(kinds('Corn, Poultry by-product meal, Chicken by-products, Corn gluten meal, Rice bran, Tuna meal, Animal fat, Beef Meat and Bone Meal, Meat and animal derivatives (chicken 14%), Natural chicken flavour, Colours'),'grain,unnamed,byproduct,plantprotein,grain,meal,fat,meal,unnamed,flavour,additive');
assert.deepEqual(g.parseIngredients('Ingredients: Chicken fat (preserved with mixed tocopherols, citric acid), Salmon (26%), Zyxwv')
  .map(i=>[i.kind,i.percent]),[['fat',null],['meat',26],['unknown',null]],'brackets stay together; unknown stays unknown');
const d=l.dryMatter({protein:11,fat:5,moisture:80,ash:null,fiber:1.6});
assert.deepEqual([Math.round(d.protein),Math.round(d.fat),Math.round(d.fiber),Math.round(d.rest),d.restIncludes],[55,25,8,12,['ash']]);
assert.equal(l.dryMatter({protein:60,fat:40,moisture:10,ash:null,fiber:null}).rest,null,'impossible totals are not drawn');
const f=l.firstFive(g.parseIngredients('Water, Corn, Chicken meal, Rice, Tuna, Fish oil'));assert.deepEqual([f.total,f.animal,f.first.kind],[5,2,'grain']);
const fc=load('@/lib/feeding-cost',__filename);
const c4=fc.feedingCost(4,3440,30,1200);   // 4 kg 的猫：189.8–253.1 kcal
assert.deepEqual([c4.grams.map(Math.round),c4.day.map(x=>+x.toFixed(2)),c4.packDays.map(Math.round)],[[55,74],[1.38,1.84],[16,22]]);
assert.equal(fc.feedingCost(4,3440,0,1200),null);assert.equal(fc.feedingCost(4,NaN,30,1200),null);
assert.deepEqual([['Whiskas Tuna 1.2kg',1200],['Sheba 70g x 24',null],['RC (400g/2kg/4kg)',null],['Kenko 18kg (4 x 4.5kg)',null],['No size',null],['Purina 10kg + Free Blind',null]].map(([n])=>fc.packGrams({weight_g:null,name_en:n})),[1200,null,null,null,null,null]);
const energy=load('@/data/label-energy.json',__filename);
for(const [id,e] of Object.entries(energy)){const p=catalogueProducts.find(x=>x.id===id);if(!p)continue;const [lo,hi]=p.category==='dry'?[3000,4600]:[450,1600];assert.ok(e.kcal_per_kg>=lo&&e.kcal_per_kg<=hi,`${p.name_en} ${e.kcal_per_kg}`);assert.match(e.source,/^https:/);}
console.log(`PASS: scan self-match ${found}/${scored.length}; recommendations same type, life stage, ranked by score; region gate`);
if(missed.length)console.log('missed:',missed.join(' ; '));
