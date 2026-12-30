import type { KnowledgeItem } from './types.js';

const ARABIC_STOPWORDS = new Set([
  'في', 'من', 'على', 'إلى', 'الى', 'عن', 'مع', 'هذا', 'هذه', 'ذلك', 'تلك',
  'هو', 'هي', 'هم', 'انا', 'اني', 'انت', 'انتو', 'احنا', 'اكو', 'ماكو', 'شنو',
  'شكد', 'بيش', 'ليش', 'وين', 'يمتى', 'اريد', 'ريد', 'ممكن', 'لو', 'سمحت',
  'عافاك', 'الله', 'يا', 'اللي', 'الي', 'بس', 'بعد', 'كلش', 'واجد', 'هواي',
  'و', 'او', 'أو', 'ثم', 'بل', 'لا', 'نعم', 'ايه', 'اي', 'لازم', 'عندي',
  'the', 'is', 'are', 'a', 'an', 'in', 'on', 'for', 'to', 'of', 'and', 'or',
]);

// Iraqi colloquial synonyms mapped to canonical search concepts
const SYNONYM_GROUPS: string[][] = [
  ['سعر', 'اسعار', 'بيش', 'شكد', 'بكم', 'تكلفه', 'تكلفة', 'كلفه', 'price', 'cost'],
  ['توصيل', 'شحن', 'يوصل', 'دليفري', 'مندوب', 'محافظات', 'بغداد', 'delivery', 'shipping'],
  ['موقع', 'عنوان', 'فرع', 'وين', 'مكان', 'موجودين', 'لوكيشن', 'location', 'address'],
  ['دوام', 'وقت', 'ساعات', 'مفتوح', 'تسدون', 'يفتحون', 'مواعيد', 'hours', 'open'],
  ['حجز', 'موعد', 'احجز', 'حجوزات', 'booking', 'appointment'],
  ['طلب', 'اوردر', 'اشتري', 'اريد اطلب', 'توصون', 'order', 'buy'],
  ['استبدال', 'استرجاع', 'ارجاع', 'تبديل', 'ضمان', 'كفالة', 'warranty', 'return'],
  ['دفع', 'تحويل', 'زين كاش', 'كي كارد', 'ماستر', 'كاش', 'وصل', 'payment', 'receipt'],
  ['منتج', 'منتجات', 'بضاعة', 'متوفر', 'موجود', 'الوان', 'قياسات', 'product', 'stock'],
  ['خدمة', 'خدمات', 'باقات', 'عروض', 'خصم', 'تخفيض', 'offer', 'discount'],
  ['شكوى', 'مشكلة', 'غلط', 'تاخير', 'تأخير', 'مو زين', 'خربان', 'تالف', 'complaint'],
];

export function normalizeArabic(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '') // remove diacritics/tashkeel
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(text: string): string[] {
  const normalized = normalizeArabic(text);
  return normalized
    .split(' ')
    .filter((token) => token.length >= 2 && !ARABIC_STOPWORDS.has(token))
    .map((token) => (token.startsWith('ال') && token.length > 4 ? token.slice(2) : token));
}

function expandSynonyms(tokens: string[]): Set<string> {
  const expanded = new Set(tokens);
  for (const token of tokens) {
    for (const group of SYNONYM_GROUPS) {
      const normalizedGroup = group.map(normalizeArabic);
      if (normalizedGroup.some((word) => word === token || word.includes(token) || token.includes(word))) {
        normalizedGroup.forEach((word) => {
          expanded.add(word);
          if (word.startsWith('ال') && word.length > 4) {
            expanded.add(word.slice(2));
          }
        });
      }
    }
  }
  return expanded;
}

export interface ScoredKnowledge {
  item: KnowledgeItem;
  score: number;
}

export function retrieveKnowledge(
  query: string,
  items: KnowledgeItem[],
  topK = 4
): ScoredKnowledge[] {
  const activeItems = items.filter((i) => i.active);
  if (!query.trim() || activeItems.length === 0) return [];

  const rawNormQuery = normalizeArabic(query);
  const queryTokens = tokenize(query);
  const expandedQuery = expandSynonyms(queryTokens);

  // Also include raw tokens before stopword removal for phrase matching (like "شكد", "وين", "بيش")
  const rawQueryWords = rawNormQuery.split(' ').filter((w) => w.length >= 2);
  for (const word of rawQueryWords) {
    for (const group of SYNONYM_GROUPS) {
      const normalizedGroup = group.map(normalizeArabic);
      if (normalizedGroup.includes(word)) {
        normalizedGroup.forEach((w) => expandedQuery.add(w));
      }
    }
  }

  const scored: ScoredKnowledge[] = activeItems.map((item) => {
    const titleNorm = normalizeArabic(item.title);
    const keywordsNorm = normalizeArabic(item.keywords);
    const contentNorm = normalizeArabic(item.content);
    const categoryNorm = normalizeArabic(item.category);

    let score = 0;

    // Exact phrase matches
    if (rawNormQuery.length >= 3 && titleNorm.includes(rawNormQuery)) score += 10;
    if (rawNormQuery.length >= 3 && keywordsNorm.includes(rawNormQuery)) score += 8;

    // Direct token matches (weighted higher than synonyms)
    for (const token of queryTokens) {
      if (titleNorm.includes(token)) score += 5;
      if (keywordsNorm.includes(token)) score += 4.5;
      if (contentNorm.includes(token)) score += 2;
    }

    // Synonym/concept matches
    for (const syn of expandedQuery) {
      if (queryTokens.includes(syn)) continue;
      if (titleNorm.includes(syn)) score += 2.5;
      if (keywordsNorm.includes(syn)) score += 2.2;
      if (contentNorm.includes(syn)) score += 0.9;
      if (categoryNorm === syn) score += 1.5;
    }

    // Boost category relevance for common Iraqi intent words
    if (
      item.category === 'delivery' &&
      /(توصيل|شحن|محافظ|بغداد|يوصل|دليفري|مندوب)/.test(rawNormQuery)
    ) {
      score += 6;
    }
    if (
      item.category === 'hours' &&
      /(دوام|وقت|ساع|مفتوح|تسدون|يفتحون)/.test(rawNormQuery)
    ) {
      score += 6;
    }
    if (
      item.category === 'policy' &&
      /(استرجاع|استبدال|تبديل|ضمان|كفال|دفع|زين كاش|كي كارد|تحويل|وصل)/.test(rawNormQuery)
    ) {
      score += 5;
    }

    return { item, score: Number(score.toFixed(2)) };
  });

  return scored
    .filter((entry) => entry.score >= 2.0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}
