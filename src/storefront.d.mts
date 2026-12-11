import type { Category, Product } from './App'

export type StorefrontLanguage = 'en' | 'ar'
type StorefrontCopy = Record<
  'brand' | 'title' | 'heading' | 'subheading' | 'description' | 'collection' | 'shop' | 'cart' |
  'shipping' | 'shippingDetails' | 'search' | 'filter' | 'signatures' | 'choose' | 'details' |
  'none' | 'empty' | 'clear' | 'notes' | 'size' | 'quantity' | 'add' | 'soldOut' | 'close' |
  'home' | 'missing' | 'unavailable', string
>

export const storefrontCopy: Record<StorefrontLanguage, StorefrontCopy>
export function storefrontProductSubtitle(product: Product, language: StorefrontLanguage): string
export function storefrontCategory(product: Product, categories: Category[], language: StorefrontLanguage): string
export function storefrontLanguage(pathname: string): StorefrontLanguage
export function storefrontPath(language: StorefrontLanguage, productId?: string): string
export function storefrontPrice(product: Pick<Product, 'price' | 'discountPercent'>): number
export function storefrontMoney(value: number): string