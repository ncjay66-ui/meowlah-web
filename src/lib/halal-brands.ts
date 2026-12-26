import type { Lang } from './locale';
import type { HalalStatus } from './malaysia';

/**
 * 常被搜索的品牌的清真证据摘要（/halal 页）。
 *
 * 规则：
 *  - 每句话都要能对着 sources 里的链接核对；没亲自打开过的来源不要加
 *  - 查不到就写查不到，并说明查了哪些页面；不推断「应该是清真」或「应该不是」
 *  - 只有看到证书编号和有效期才能用 verified
 *  - 改内容时同步改 checkedAt
 */
type L<T> = Record<Lang, T>;
export interface HalalBrand {
  slug: string; name: string; status: HalalStatus; checkedAt: string;
  answer: L<string>; found: L<string[]>; sources: { label: string; url: string }[];
}

export const halalBrandCopy = {
  heading: { en: 'Is this brand halal? What we found', bm: 'Adakah jenama ini halal? Apa yang kami jumpa', zh: '这个品牌是清真的吗？我们查到的情况' } as L<string>,
  intro: {
    en: 'These are the brands people ask about most. No finding here means we found nothing on the pages listed — it does not mean the product is not halal. Recipes differ by product and country, so always read the pack in your hand.',
    bm: 'Ini jenama yang paling kerap ditanya. Jika kami tidak jumpa bukti, maksudnya tiada maklumat pada halaman yang disenaraikan — bukan bermakna produk itu tidak halal. Resipi berbeza mengikut produk dan negara, jadi sentiasa baca label pada pek yang anda beli.',
    zh: '这些是最常被问到的品牌。写「没有找到」只表示我们在所列页面上没看到相关资料，不代表产品不清真。不同产品、不同国家的配方会有差别，请以你手上那包的标签为准。',
  } as L<string>,
  question: { en: (n: string) => `Is ${n} halal?`, bm: (n: string) => `Adakah ${n} halal?`, zh: (n: string) => `${n} 是清真的吗？` } as L<(n: string) => string>,
};

export const halalBrands: HalalBrand[] = [
  {
    slug: 'whiskas', name: 'Whiskas', status: 'unverified', checkedAt: '2026-12-26',
    answer: {
      en: 'We found no halal certificate and no halal or pork-free statement on the Whiskas Malaysia pages we checked.',
      bm: 'Kami tidak menjumpai sijil halal, atau kenyataan halal mahupun tanpa babi, pada halaman Whiskas Malaysia yang kami semak.',
      zh: '在我们查过的 Whiskas 马来西亚官网页面上，没有找到清真证书，也没有清真或不含猪肉的声明。',
    },
    found: {
      en: [
        'The Malaysian ingredient lists we read name chicken, tuna, mackerel, beef liver and ovine (sheep) blood plasma in some pouches. None of them list pork.',
        'The dry food lists “animal hydrolyzed” without saying which animal. If that matters to you, ask the brand.',
      ],
      bm: [
        'Senarai bahan Malaysia yang kami baca menyebut ayam, tuna, ikan kembung, hati lembu dan plasma darah ovin (biri-biri) dalam sesetengah pouch. Tiada satu pun menyenaraikan babi.',
        'Makanan kering menyenaraikan “animal hydrolyzed” tanpa menyatakan haiwan apa. Jika ini penting bagi anda, tanya jenama tersebut.',
      ],
      zh: [
        '我们读过的马来西亚版成分表，写明的有鸡肉、吞拿鱼、鲭鱼，部分湿粮包还有牛肝和羊血浆。没有一款列出猪肉。',
        '干粮成分里有 “animal hydrolyzed”（水解动物原料），但没写是哪种动物。如果你在意，请向品牌查询。',
      ],
    },
    sources: [
      { label: 'whiskas.com.my — Adult Mackerel (dry)', url: 'https://www.whiskas.com.my/en-my/cat-food-products/dry-cat-food/whiskas-adult-mackerel-flavour' },
      { label: 'whiskas.com.my — 1+ Ocean Fish (pouch)', url: 'https://www.whiskas.com.my/en-my/cat-food-products/wet-cat-food/whiskas-1-years-ocean-fish-flavour' },
    ],
  },
  {
    slug: 'royal-canin', name: 'Royal Canin', status: 'unverified', checkedAt: '2026-12-26',
    answer: {
      en: 'We found no halal certificate. Royal Canin Malaysia says that any of its products containing pork are clearly labelled on the pack — so check each product.',
      bm: 'Kami tidak menjumpai sijil halal. Royal Canin Malaysia menyatakan bahawa mana-mana produknya yang mengandungi babi dilabel dengan jelas pada pembungkusan — jadi semak setiap produk.',
      zh: '没有找到清真证书。Royal Canin 马来西亚官网表示，旗下含猪肉的产品都会在包装上清楚标明，所以每一款都要看标签。',
    },
    found: {
      en: [
        'The statement above does not say which products contain pork, and it is not a halal claim.',
        'The dry foods we read list “dehydrated poultry protein”, but also “animal fats” and “hydrolysed animal proteins” without naming the animal.',
      ],
      bm: [
        'Kenyataan di atas tidak menyebut produk mana yang mengandungi babi, dan ia bukan dakwaan halal.',
        'Makanan kering yang kami baca menyenaraikan “dehydrated poultry protein”, tetapi juga “animal fats” dan “hydrolysed animal proteins” tanpa menyatakan jenis haiwan.',
      ],
      zh: [
        '官网这段话没有说明哪些产品含猪肉，也不是清真声明。',
        '我们读过的干粮写有 “dehydrated poultry protein”（脱水禽肉蛋白），也写有 “animal fats”（动物脂肪）和 “hydrolysed animal proteins”（水解动物蛋白），后两项没有注明是哪种动物。',
      ],
    },
    sources: [
      { label: 'royalcanin.com/my — FAQ no. 9, “Does Royal Canin products contain pork?”', url: 'https://www.royalcanin.com/my/about-us/faqs' },
      { label: 'royalcanin.com/my — Fit 32', url: 'https://www.royalcanin.com/my/cats/products/retail-products/fit-32-2520' },
    ],
  },
  {
    slug: 'sheba', name: 'Sheba', status: 'unverified', checkedAt: '2026-12-26',
    answer: {
      en: 'We found no halal certificate and no halal or pork-free statement on the Sheba Malaysia pages we checked.',
      bm: 'Kami tidak menjumpai sijil halal, atau kenyataan halal mahupun tanpa babi, pada halaman Sheba Malaysia yang kami semak.',
      zh: '在我们查过的 Sheba 马来西亚官网页面上，没有找到清真证书，也没有清真或不含猪肉的声明。',
    },
    found: {
      en: ['The Malaysian ingredient lists we read name chicken, chicken liver, tuna, crab stick and beef liver. None of them list pork.'],
      bm: ['Senarai bahan Malaysia yang kami baca menyebut ayam, hati ayam, tuna, crab stick dan hati lembu. Tiada satu pun menyenaraikan babi.'],
      zh: ['我们读过的马来西亚版成分表，写明的有鸡肉、鸡肝、吞拿鱼、蟹柳和牛肝。没有一款列出猪肉。'],
    },
    sources: [
      { label: 'sheba.com.my — Tuna', url: 'https://www.sheba.com.my/en-my/products/main-meal/sheba-tuna' },
      { label: 'sheba.com.my — Chicken', url: 'https://www.sheba.com.my/en-my/products/main-meal/sheba-chicken' },
    ],
  },
  {
    slug: 'powercat', name: 'PowerCat', status: 'brand_claim', checkedAt: '2026-12-26',
    answer: {
      en: 'PowerCat says its products are certified halal by BPJPH, Indonesia’s halal agency. We have not seen the certificate itself, so we record this as a brand claim.',
      bm: 'PowerCat menyatakan produknya disahkan halal oleh BPJPH, badan halal Indonesia. Kami belum melihat sijil itu sendiri, jadi kami merekodkannya sebagai dakwaan jenama.',
      zh: 'PowerCat 官网表示，产品已获印尼清真机构 BPJPH 认证。我们还没看到证书本身，所以记录为「品牌声明」。',
    },
    found: {
      en: [
        'Its FAQ also says the food is free from pork and dog ingredients, and from chicken or meat not slaughtered according to Islamic standards.',
        'The brand’s website shows the Indonesian halal logo, but we found no certificate number, expiry date or list of covered products there.',
        'This is an Indonesian certificate, not a JAKIM one.',
      ],
      bm: [
        'Bahagian FAQ jenama juga menyatakan produknya bebas daripada bahan babi dan anjing, serta ayam atau daging yang tidak disembelih mengikut piawaian Islam.',
        'Laman web jenama memaparkan logo halal Indonesia, tetapi kami tidak menjumpai nombor sijil, tarikh luput atau senarai produk yang dilindungi di situ.',
        'Ini sijil Indonesia, bukan sijil JAKIM.',
      ],
      zh: [
        '官网问答还写明：产品不含猪、狗成分，也不使用未按伊斯兰标准屠宰的鸡肉或肉类。',
        '官网展示了印尼清真标志，但没有找到证书编号、有效期或涵盖的产品清单。',
        '这是印尼的认证，不是 JAKIM 认证。',
      ],
    },
    sources: [
      { label: 'powercat.my — About us', url: 'https://powercat.my/about-us/' },
      { label: 'powercat.my — FAQ', url: 'https://powercat.my/contact-us/' },
    ],
  },
  {
    slug: 'prodiet', name: 'ProDiet', status: 'unverified', checkedAt: '2026-12-26',
    answer: {
      en: 'We found no halal certificate or halal statement on the ProDiet Malaysia About and FAQ pages.',
      bm: 'Kami tidak menjumpai sijil atau kenyataan halal pada halaman About dan FAQ ProDiet Malaysia.',
      zh: '在 ProDiet 马来西亚官网的「关于我们」和「常见问题」页面，没有找到清真证书或清真声明。',
    },
    found: {
      en: ['We have not yet read a full ingredient list from the brand itself, so we cannot say what its products contain.'],
      bm: ['Kami belum membaca senarai bahan penuh daripada jenama itu sendiri, jadi kami tidak dapat menyatakan kandungan produknya.'],
      zh: ['我们还没有读到品牌官方提供的完整成分表，所以无法说明产品含有什么。'],
    },
    sources: [
      { label: 'prodiet.com.my — FAQ', url: 'https://www.prodiet.com.my/faq/' },
      { label: 'prodiet.com.my — About us', url: 'https://www.prodiet.com.my/about-us/' },
    ],
  },
];
