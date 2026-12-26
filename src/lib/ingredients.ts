import type { Lang } from './locale';

/**
 * 把标签上的配料逐项说明「它是什么」。
 * 只写事实（来源、作用），不写疗效或健康好处；认不出来的就照实显示，不猜。
 * 这里只负责讲解，不参与评分 —— 评分以后端 engine.py 为准。
 */
export type IngredientKind = 'water' | 'meat' | 'organ' | 'meal' | 'byproduct' | 'unnamed' | 'hydrolysed' | 'egg' | 'dairy' | 'fat' | 'plantprotein' | 'grain' | 'legume' | 'fibre' | 'thickener' | 'flavour' | 'additive' | 'nutrient' | 'preservative' | 'unknown';
export interface Ingredient { text: string; percent: number | null; kind: IngredientKind }

const SPECIES = 'chicken|turkey|duck|quail|goose|lamb|mutton|beef|veal|pork|venison|deer|rabbit|kangaroo|goat|bison|boar|tuna|salmon|sardines?|mackerel|herring|anchov(?:y|ies)|cod|hoki|hake|haddock|pollock|trout|whitefish|white fish|ocean fish|seafood|shrimps?|prawns?|crab|squid|mussels?|clams?|snapper|bream|tilapia|bonito|skipjack|catfish|flounder|menhaden|whiting|pilchards?|rockfish|redfish|monkfish|pangasius|sprats?|sole|krill|ayam|itik|kambing|lembu';
// 顺序有意义：先认「油」「胶」「调味」，再认肉，否则 chicken fat 会被当成鸡肉
const RULES: [IngredientKind, RegExp][] = [
  ['preservative', /\b(tocopherols?|rosemary|preservatives?|bha|bht|ethoxyquin|sorbate|antioxidants?)\b/],
  ['dairy', /\b(milk|whey|cheese|casein|yogh?urt)\b/],
  ['additive', /\b(molasses|colou?rs?|colou?ring|caramel|titanium|red \d+|yellow \d+|blue \d+|iron oxide|nitrite|sugar|sucrose|dextrose|syrup|glycerin|propylene glycol)\b/],
  ['thickener', /\b(gums?|carrageenan|agar|gelling|thickeners?|gelatine?|konjac|alginate)\b/],
  ['nutrient', /\b(taurine|vitamins?|minerals?|proteinate|chelate|amino acids?|glycine|threonine|lactate|taurin|yis|oxide|sul(?:ph|f)ate|chlorides?|choline|folic|thiamine?|niacin|biotin|iodate|iodide|selenite|selenium|carbonate|phosphates?|methionine|lysine|carnitine|arginine|pantothenate|riboflavin|pyridoxine|salt|garam|yeasts?|yest|probiotics?|lactobacillus|bacillus|enterococcus|glucosamine|chondroitin|dha|fructooligosaccharides?|mannanoligosaccharides?|premix)\b/],
  ['water', /\b(water|broth|stock|air)\b/],
  ['plantprotein', /\bsoy(?:a|bean)?s?\b(?!.*\boils?\b)/],
  ['fat', /\b(fats?|oils?|stearin|lard|tallow|lemak|minyak)\b/],
  ['flavour', /\b(flavou?rs?|flavou?rings?|digest|palatants?|palatability|attractants?|perisa)\b/],
  ['hydrolysed', /\bhydrol[iy][sz](?:ed|ate)\b/],
  ['plantprotein', /\b(gluten|canola meal|(?:pea|potato|rice|plant|vegetable|wheat|corn|maize|lentil|chickpea) protein|protein (?:concentrate|isolate))\b/],
  ['egg', /\b(?:eggs?|telur)\b/],
  ['byproduct', new RegExp(`\\b(?:${SPECIES})\\b.*\\bby-?\\s?products?\\b`)],
  ['unnamed', /\b(?:meat|animal|poultry|fish|bone)\b.*\b(?:meal|by-?\s?products?|derivatives?|protein|offal)\b|\b(?:meat|animal) (?:and|&)|\bby-?\s?products?\b/],
  ['organ', new RegExp(`\\b(?:${SPECIES}|poultry)?\\s*(?:hearts?|livers?|kidneys?|lungs?|gizzards?|giblets?|spleen|tripe|blood|organs?|necks?)\\b`)],
  ['meal', new RegExp(`\\b(?:(?:${SPECIES})\\b.*\\b(?:meal|powder)|(?:dehydrated|dried|deboned dried)\\b.*\\b(?:${SPECIES}|poultry))\\b`)],
  ['meat', new RegExp(`\\b(?:${SPECIES}|poultry|meat|fish|ikan)\\b`)],
  ['fibre', /\b(beet pulp|beets?|cellulose|lignocellulose|serat|seeds?|carob|psyllium|flax(?:seeds?)?|linseed|inulin|chicory|kelp|seaweed|algae|spirulina|pumpkin|carrots?|spinach|apples?|cranberr(?:y|ies)|blueberr(?:y|ies)|berries|tomato(?:es)?|pomace|yucca|parsley|catnip|celery|squash|zucchini|broccoli|kale|turmeric|ginger|alfalfa|fib(?:re|er)|banana|papaya|pears?|greens|thistle|burdock|lavender|marshmallow|rosehips?|vegetables?|fruits?|herbs?|green tea)\b/],
  ['grain', /\bstarch\b/],
  ['legume', /\b(peas?|chickpeas?|lentils?|beans?|garbanzo)\b/],
  ['grain', /\b(rice|corn|maize|wheat|barley|oats?|oatmeal|sorghum|millet|rye|quinoa|tapioca|cassava|potato(?:es)?|starch|flour|bran|cereals?|grains?|amaranth|barli|jagung|beras|gandum|ubi)\b/],
];
const ANIMAL: IngredientKind[] = ['meat', 'organ', 'meal', 'byproduct', 'unnamed', 'egg'];
const NAMED = new RegExp(`\\b(?:${SPECIES.replace('ocean fish|', '').replace('white fish|', '').replace('seafood|', '')})\\b`);
export const isAnimal = (i: Ingredient) => ANIMAL.includes(i.kind) || (i.kind === 'hydrolysed' && new RegExp(`\\b(?:${SPECIES}|poultry|animal|fish)\\b`, 'i').test(i.text));

export function classify(text: string): IngredientKind {
  // 括号里是补充说明（例如 "chicken fat (preserved with mixed tocopherols)"），不能盖过主体
  const lower = text.toLowerCase();
  const main = lower.replace(/\([^)]*\)?|\[[^\]]*\]?/g, ' ').replace(/\bpreserved with\b.*/, ' ').replace(/\s+/g, ' ').trim();
  const kind = RULES.find(([, r]) => r.test(main))?.[0] ?? 'unknown';
  // 有写明动物的骨肉粉、鱼粉（包括写在括号里的）不算来源不明；「肉类及动物衍生物」即使括号里提到鸡，其余仍不明
  return kind === 'unnamed' && NAMED.test(lower) && !/derivatives?/.test(main) ? 'meal' : kind;
}

/** 拆开配料表；括号里的逗号不拆。 */
export function parseIngredients(raw: string): Ingredient[] {
  const parts: string[] = [];
  let depth = 0, current = '';
  for (const c of raw.replace(/^\s*(ingredients?|composition|bahan(?:-bahan)?)\s*[:：]\s*/i, '')) {
    if ('([{'.includes(c)) depth++;
    if (')]}'.includes(c)) depth = Math.max(0, depth - 1);
    if (depth === 0 && /[,;，、；\n]/.test(c)) { parts.push(current); current = ''; } else current += c;
  }
  parts.push(current);
  // "dried yeast, inactivated" 这种修饰语接回前一项
  const joined = parts.reduce<string[]>((all, p) => {
    if (all.length && /^\s*(inactivated|low ash)\b/i.test(p)) all[all.length - 1] += `, ${p.trim()}`; else all.push(p);
    return all;
  }, []);
  return joined.map(p => p.trim().replace(/[.。]$/, '').trim()).filter(p => /[a-z\u4e00-\u9fff]/i.test(p)).map(text => {
    const pct = text.match(/(\d+(?:\.\d+)?)\s*%/);
    return { text, percent: pct ? Number(pct[1]) : null, kind: classify(text) };
  });
}

type Copy = Record<Lang, [label: string, note: string]>;
export const KIND_COPY: Record<IngredientKind, Copy> = {
  water: { en: ['Water or broth', 'Used in processing.'], zh: ['水或高汤', '加工时使用。'], bm: ['Air atau sup', 'Digunakan semasa pemprosesan.'] },
  meat: { en: ['Meat or fish', 'Named animal source. Fresh meat includes its own water.'], zh: ['肉或鱼', '写明了动物来源。鲜肉的重量包含水分。'], bm: ['Daging atau ikan', 'Sumber haiwan dinyatakan. Berat daging segar termasuk airnya.'] },
  organ: { en: ['Organ meat', 'Source of protein and vitamins.'], zh: ['内脏', '提供蛋白质和维生素。'], bm: ['Organ haiwan', 'Sumber protein dan vitamin.'] },
  meal: { en: ['Meat or fish meal', 'Named animal source with the water removed, so protein is concentrated.'], zh: ['肉粉或鱼粉', '写明来源、已去除水分，蛋白质较集中。'], bm: ['Tepung daging atau ikan', 'Sumber haiwan dinyatakan, air dibuang, jadi protein lebih pekat.'] },
  byproduct: { en: ['By-product', 'Animal named, but the parts used are not specified.'], zh: ['副产品', '写明了动物，但没写用哪些部位。'], bm: ['Hasil sampingan', 'Haiwan dinyatakan, tetapi bahagian yang digunakan tidak dinyatakan.'] },
  unnamed: { en: ['Animal source, not specific', 'The label gives only a broad group, not which animal.'], zh: ['动物成分，来源不具体', '标签只写了大类，没写是哪一种动物。'], bm: ['Sumber haiwan, tidak khusus', 'Label hanya menyatakan kumpulan umum, bukan haiwan yang tepat.'] },
  hydrolysed: { en: ['Hydrolysed protein', 'Protein already broken into smaller pieces; often also used for flavour.'], zh: ['水解蛋白', '已分解成较小分子的蛋白质，也常用来调味。'], bm: ['Protein terhidrolisis', 'Protein yang telah dipecahkan kepada bahagian kecil; sering juga digunakan untuk perisa.'] },
  dairy: { en: ['Dairy', 'Milk-based ingredient.'], zh: ['奶制品', '来自奶类的成分。'], bm: ['Tenusu', 'Bahan berasaskan susu.'] },
  egg: { en: ['Egg', 'Animal protein.'], zh: ['蛋', '动物性蛋白质。'], bm: ['Telur', 'Protein haiwan.'] },
  fat: { en: ['Fat or oil', 'Source of energy and fatty acids.'], zh: ['油脂', '提供能量和脂肪酸。'], bm: ['Lemak atau minyak', 'Sumber tenaga dan asid lemak.'] },
  plantprotein: { en: ['Plant protein', 'Raises the protein figure, but it is not from meat.'], zh: ['植物蛋白', '会提高标签上的蛋白质数字，但不是来自肉。'], bm: ['Protein tumbuhan', 'Meningkatkan angka protein, tetapi bukan daripada daging.'] },
  grain: { en: ['Grain or starch', 'Source of carbohydrate; helps kibble hold its shape.'], zh: ['谷物或淀粉', '碳水来源，也帮助干粮成型。'], bm: ['Bijirin atau kanji', 'Sumber karbohidrat; membantu membentuk kibble.'] },
  legume: { en: ['Legume', 'Provides carbohydrate and some plant protein.'], zh: ['豆类', '提供碳水和一些植物蛋白。'], bm: ['Kekacang', 'Memberi karbohidrat dan sedikit protein tumbuhan.'] },
  fibre: { en: ['Plant or fibre', 'Vegetable, fruit, seaweed, herb or fibre source.'], zh: ['植物或纤维', '蔬果、海藻、香草或纤维来源。'], bm: ['Tumbuhan atau serat', 'Sayur, buah, rumpai laut, herba atau sumber serat.'] },
  thickener: { en: ['Thickener', 'Gives wet food its texture.'], zh: ['增稠剂', '让湿粮成形。'], bm: ['Pemekat', 'Memberi tekstur kepada makanan basah.'] },
  flavour: { en: ['Flavouring', 'Added to make the food more appealing.'], zh: ['调味', '用来增加适口性。'], bm: ['Perisa', 'Ditambah supaya makanan lebih menarik.'] },
  additive: { en: ['Colour or sweetener', 'Added for looks, taste or texture.'], zh: ['色素或甜味', '为外观、味道或口感而添加。'], bm: ['Pewarna atau pemanis', 'Ditambah untuk rupa, rasa atau tekstur.'] },
  nutrient: { en: ['Added nutrient', 'Vitamin, mineral, amino acid or similar supplement.'], zh: ['添加的营养素', '维生素、矿物质、氨基酸等补充。'], bm: ['Nutrien tambahan', 'Vitamin, mineral, asid amino atau tambahan seumpamanya.'] },
  preservative: { en: ['Preservative', 'Keeps fats from going off.'], zh: ['防腐或抗氧化', '防止油脂变质。'], bm: ['Pengawet', 'Mengelakkan lemak menjadi tengik.'] },
  unknown: { en: ['Not classified', 'We do not have a description for this one yet.'], zh: ['未分类', '我们还没有这一项的说明。'], bm: ['Belum dikelaskan', 'Kami belum mempunyai penerangan untuk bahan ini.'] },
};
