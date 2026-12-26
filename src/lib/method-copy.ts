import type { Metadata } from 'next';
import type { Lang } from './locale';
import { SITE, HREFLANG, OG_LOCALE } from './seo';

/** 评分说明页的全部文字。数字必须和后端 config.json 一致；改权重时两边一起改。 */
type T = Record<Lang, string>;
const t = (en: string, zh: string, bm: string): T => ({ en, zh, bm });

export const method = {
  title: t('How MeowLah scores cat food', 'MeowLah 怎样评分', 'Cara MeowLah menilai makanan kucing'),
  intro: t(
    'The MeowLah Score compares what is printed on cat food labels. It is not a laboratory test, a safety finding or veterinary advice, and a lower score does not mean a food is unsafe or bad for your cat.',
    'MeowLah 评分比较的是猫粮标签上写的内容。它不是实验室检测、不是安全鉴定，也不是兽医建议；分数较低不代表产品不安全或对猫不好。',
    'Skor MeowLah membandingkan maklumat yang tercetak pada label makanan kucing. Ia bukan ujian makmal, penentuan keselamatan atau nasihat veterinar, dan skor lebih rendah tidak bermaksud makanan itu tidak selamat atau tidak baik untuk kucing anda.'),
  partsTitle: t('What goes into the score (complete foods)', '主食的分数由什么组成', 'Apa yang membentuk skor (makanan lengkap)'),
  parts: [
    { weight: '32%', name: t('Protein', '蛋白质', 'Protein'), text: t('Protein without water, against the AAFCO adult minimum of 26%. Meeting it gives full marks; more does not add marks.', '去掉水分后的蛋白质，对照 AAFCO 成猫最低标准 26%。达到就满分，更高不加分。', 'Protein tanpa air berbanding minimum dewasa AAFCO 26%. Mencapainya memberi markah penuh; lebih tinggi tidak menambah markah.') },
    { weight: '16%', name: t('Fat', '脂肪', 'Lemak'), text: t('Fat without water, against the AAFCO adult minimum of 9%.', '去掉水分后的脂肪，对照 AAFCO 成猫最低标准 9%。', 'Lemak tanpa air berbanding minimum dewasa AAFCO 9%.') },
    { weight: '24%', name: t('Animal protein position', '动物蛋白排位', 'Kedudukan protein haiwan'), text: t('Whether a named animal protein is first, second or third on the ingredient list. It does not measure ingredient quality, amount or digestibility.', '写明来源的动物蛋白在配料表排第一、第二还是第三。它不衡量原料质量、用量或消化率。', 'Sama ada protein haiwan yang dinamakan berada di tempat pertama, kedua atau ketiga dalam senarai bahan. Ia tidak mengukur kualiti, jumlah atau kebolehcernaan bahan.') },
    { weight: '8%', name: t('Calcium : phosphorus', '钙磷比', 'Kalsium : fosforus'), text: t('Counted only when the label gives both. If not, this part is left out and the others share its weight.', '标签两项都有写才计算；没写就不计这一项，比重分给其他项。', 'Dikira hanya jika label memberi kedua-duanya. Jika tidak, bahagian ini dikeluarkan dan pemberatnya dikongsi oleh yang lain.') },
    { weight: '20%', name: t('Label transparency', '标签透明度', 'Ketelusan label'), text: t('Whether the label declares ash, calcium and phosphorus, gives a percentage for a main ingredient, names its main ingredients, and avoids “and/or”.', '标签有没有写灰分、钙、磷，主料有没有百分比和明确名称，有没有用 and/or。', 'Sama ada label menyatakan abu, kalsium dan fosforus, memberi peratusan bahan utama, menamakan bahan utama, dan tidak menggunakan “and/or”.') },
  ],
  notes: [
    t('Propylene glycol limits the grade, because the United States does not permit it in cat food. Carrageenan, ethoxyquin and corn syrup take off a few points; this is MeowLah’s own cautious rule. BHA and BHT are listed for your information and do not change the score. Rules differ by country, and a listed additive does not mean the product breaks any rule.', '含有丙二醇会限制等级，因为美国不允许它用于猫粮。卡拉胶、乙氧基喹、玉米糖浆扣几分，这是 MeowLah 自订的谨慎规则。BHA 和 BHT 只列出供参考，不影响分数。各国法规不同，含有这些成分不代表产品违规。', 'Propilena glikol mengehadkan gred kerana Amerika Syarikat tidak membenarkannya dalam makanan kucing. Karagenan, etoksikuin dan sirap jagung menolak beberapa mata; ini peraturan berhati-hati MeowLah sendiri. BHA dan BHT disenaraikan untuk makluman sahaja dan tidak mengubah skor. Peraturan berbeza mengikut negara, dan kehadirannya tidak bermaksud produk melanggar peraturan.'),
    t('Wet and dry foods are graded separately. Treats and complementary foods use a different method: 70% animal protein position and 30% additive check. Veterinary diets are not scored.', '湿粮和干粮分开评级。零食和辅食用另一套方法：动物蛋白排位 70%、添加物检查 30%。兽医处方粮不评分。', 'Makanan basah dan kering digred berasingan. Snek dan makanan pelengkap menggunakan kaedah lain: 70% kedudukan protein haiwan dan 30% semakan bahan tambahan. Diet veterinar tidak dinilai.'),
    t('Grades: S 90 and above, A 80, B 70, C 60, D 50, F below 50.', '等级：S 90 分以上、A 80、B 70、C 60、D 50、F 低于 50。', 'Gred: S 90 ke atas, A 80, B 70, C 60, D 50, F di bawah 50.'),
  ],
  limitsTitle: t('What the score cannot tell you', '评分不能告诉你什么', 'Apa yang skor tidak boleh beritahu'),
  limits: [
    t('Whether a food suits your cat. Age, health, weight and appetite matter. Ask your vet.', '适不适合你的猫。年龄、健康、体重和食欲都有关系，请咨询兽医。', 'Sama ada makanan sesuai untuk kucing anda. Umur, kesihatan, berat dan selera penting. Tanya doktor haiwan anda.'),
    t('Ingredient quality. The World Small Animal Veterinary Association notes that an ingredient list gives no information about the quality of the ingredients.', '原料质量。世界小动物兽医协会（WSAVA）指出，配料表不提供原料质量的信息。', 'Kualiti bahan. Persatuan Veterinar Haiwan Kecil Sedunia (WSAVA) menyatakan bahawa senarai bahan tidak memberi maklumat tentang kualiti bahan.'),
    t('Exact nutrition. Labels usually give minimums and maximums, not laboratory results.', '准确的营养含量。标签通常写最低值和最高值，不是检测结果。', 'Nutrisi yang tepat. Label biasanya memberi nilai minimum dan maksimum, bukan keputusan makmal.'),
    t('How the food is made or tested. Labels rarely say.', '产品怎样生产和检验。标签很少会写。', 'Cara makanan dibuat atau diuji. Label jarang menyatakannya.'),
  ],
  sourceTitle: t('Where the data comes from', '资料从哪里来', 'Dari mana datangnya data'),
  source: t('Brand websites, seller listings and pack photos. Each scored product page shows its source and the date it was scored. We earn a commission from some shop links. Brands cannot pay for a score or for its removal.', '品牌官网、商家商品页和包装照片。每个有评分的产品页都会显示来源和评分日期。部分购物链接会给我们佣金；品牌不能付费取得评分，也不能付费删除评分。', 'Laman web jenama, senarai penjual dan gambar pek. Setiap halaman produk yang dinilai menunjukkan sumber dan tarikh penilaian. Kami menerima komisen daripada sesetengah pautan kedai. Jenama tidak boleh membayar untuk skor atau untuk membuangnya.'),
  formTitle: t('Report a correction', '申请更正', 'Mohon pembetulan'),
  formIntro: t('Brands, sellers and cat owners can all report a mistake. Tell us what is wrong and, if you can, link to the current label. We check the evidence and correct the page if the label shows we were wrong.', '品牌、卖家和猫主人都可以提出。请告诉我们哪里有误，最好附上现行标签的链接。我们会核对证明，如果标签显示我们写错了，就会更正。', 'Jenama, penjual dan pemilik kucing boleh melaporkan kesilapan. Beritahu kami apa yang salah dan, jika boleh, pautkan label semasa. Kami menyemak bukti dan membetulkan halaman jika label menunjukkan kami tersilap.'),
};

export const METHOD_PATHS: Record<Lang, string> = { en: `${SITE}/how-we-score`, bm: `${SITE}/ms/how-we-score`, zh: `${SITE}/zh/how-we-score` };
export function methodMetadata(lang: Lang): Metadata {
  return {
    title: { absolute: `${method.title[lang]} | MeowLah` }, description: method.intro[lang],
    alternates: { canonical: METHOD_PATHS[lang], languages: { [HREFLANG.en]: METHOD_PATHS.en, [HREFLANG.bm]: METHOD_PATHS.bm, [HREFLANG.zh]: METHOD_PATHS.zh, 'x-default': METHOD_PATHS.en } },
    openGraph: { type: 'article', siteName: 'MeowLah', url: METHOD_PATHS[lang], title: method.title[lang], description: method.intro[lang], locale: OG_LOCALE[lang], images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'MeowLah' }] },
  };
}
