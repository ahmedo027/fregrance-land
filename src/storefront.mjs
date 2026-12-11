import { roundAed, shippingFeeForCountry } from './pricing.js'

export const storefrontCopy = {
  en: {
    brand: 'Saif’s',
    title: 'Saif’s | Perfume, Oud & Bakhoor in the UAE',
    heading: 'Perfume, oud & bakhoor',
    subheading: 'Find the scent that feels like you.',
    description: 'Discover Saif’s perfumes, oud, bakhoor and home fragrances. Shop the collection in AED with delivery options for the UAE and Gulf.',
    collection: 'The collection',
    shop: 'Shop the collection',
    cart: 'View your cart',
    shipping: 'Delivery in the UAE and the Gulf',
    shippingDetails: `Delivery is AED ${shippingFeeForCountry('AE')} within the UAE and AED ${shippingFeeForCountry('OTHER')} outside the UAE. For Gulf orders, enter your destination at checkout.`,
    search: 'Search by scent or note',
    filter: 'Filter by category',
    signatures: 'Signature scents',
    choose: 'Choose size',
    details: 'Quick view',
    none: 'No matching fragrances',
    empty: 'The collection is being prepared',
    clear: 'Try another name, note or category.',
    notes: 'Fragrance notes',
    size: 'Size',
    quantity: 'Quantity',
    add: 'Add to cart',
    soldOut: 'Sold out',
    close: 'Close product details',
    home: 'Back to the collection',
    missing: 'Product unavailable',
    unavailable: 'The catalog is temporarily unavailable.',
  },
  ar: {
    brand: 'سيف للعطور',
    title: 'سيف للعطور | عطور وعود وبخور في الإمارات',
    heading: 'عطور وعود وبخور',
    subheading: 'اكتشف العطر الذي يشبهك.',
    description: 'تسوّق عطور سيف والعود والبخور ومعطّرات المنزل. الأسعار بالدرهم الإماراتي وخيارات التوصيل متاحة داخل الإمارات وإلى الخليج.',
    collection: 'المجموعة',
    shop: 'تسوّق المجموعة',
    cart: 'عرض السلة',
    shipping: 'التوصيل داخل الإمارات وإلى الخليج',
    shippingDetails: `رسوم التوصيل ${shippingFeeForCountry('AE')} درهماً داخل الإمارات و${shippingFeeForCountry('OTHER')} درهماً خارجها. للطلبات إلى دول الخليج، أدخل وجهتك عند إتمام الطلب.`,
    search: 'ابحث عن عطر أو نفحة',
    filter: 'التصفية حسب الفئة',
    signatures: 'عطورنا المميّزة',
    choose: 'اختر الحجم',
    details: 'عرض التفاصيل',
    none: 'لا توجد عطور مطابقة',
    empty: 'نعمل على تجهيز المجموعة',
    clear: 'جرّب اسماً أو نفحة أو فئة أخرى.',
    notes: 'النفحات العطرية',
    size: 'الحجم',
    quantity: 'الكمية',
    add: 'أضف إلى السلة',
    soldOut: 'نفدت الكمية',
    close: 'إغلاق تفاصيل المنتج',
    home: 'العودة إلى المجموعة',
    missing: 'المنتج غير متاح',
    unavailable: 'المجموعة غير متاحة مؤقتاً.',
  },
}

const englishSubtitles = new Map([
  ['دع المكان يعيش أجواء الرومانسية الفرنسية.', 'French-inspired home spray with soft floral notes.'],
  ['رحلة إلى عمق الفخامة الشرقية، حيث تتعانق رائحة الجلود الفاخرة مع دفء العود وعمق الأخشاب النادرة.', 'A rich leather perfume with dark oud and warm woods.'],
  ['نقاء يملأ المكان… وأناقة تبقى في الذاكرة', 'Soft, clean bakhoor with a delicate French-inspired fragrance.'],
  ['تجربة عطرية تنبع من أصالة الشرق وفخامة العود.', 'Selected oud wood perfumed with oud oil for a deep, warm aroma.'],
])

export function storefrontProductSubtitle(product, language) {
  return language === 'en' ? englishSubtitles.get(product.subtitle) || product.subtitle : product.subtitle
}

export function storefrontCategory(product, categories, language) {
  const category = categories.find(item => item.id === product.category)
  if (!category) return ''
  if (language === 'ar') return category.nameAr
  if (category.nameEn.toLowerCase() === 'dkhoon') return 'Bakhoor'
  if (category.nameEn.toLowerCase() === 'spray') return 'Home fragrance'
  return category.nameEn
}

export function storefrontLanguage(pathname) {
  return pathname === '/ar' || pathname.startsWith('/ar/') ? 'ar' : 'en'
}

export function storefrontPath(language, productId = '') {
  const home = language === 'ar' ? '/ar' : '/'
  return productId ? `${home}?product=${encodeURIComponent(productId)}` : home
}

export function storefrontPrice(product) {
  return roundAed(product.price * (1 - (product.discountPercent || 0) / 100))
}

export function storefrontMoney(value) {
  return `AED ${value.toFixed(2)}`
}