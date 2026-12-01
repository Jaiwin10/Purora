import type { MaintenanceItem } from "./maintenance";
import type { Paise } from "./money";

export const CATEGORIES = [
  { id: "ro", name: "RO purifiers", group: "purifiers" },
  { id: "uv", name: "UV purifiers", group: "purifiers" },
  { id: "uf", name: "UF purifiers", group: "purifiers" },
  { id: "multi", name: "Multi-stage", group: "purifiers" },
  { id: "dispenser", name: "Dispensers", group: "dispensers" },
  { id: "pump", name: "Pumps", group: "pumps" },
  { id: "sediment", name: "Sediment filters", group: "filters" },
  { id: "carbon", name: "Carbon filters", group: "filters" },
  { id: "membrane", name: "Membranes", group: "filters" },
  { id: "kit", name: "Replacement kits", group: "filters" },
  { id: "accessory", name: "Accessories", group: "spares" },
  { id: "spare", name: "Spare parts", group: "spares" },
] as const;
export type CategoryId = (typeof CATEGORIES)[number]["id"];

/** Hardware platforms. A consumable "fits" one or more platforms; a purifier "is" one platform. */
export const PLATFORMS = ["RO-CLASSIC", "RO-MINERAL", "RO-UV", "UV-UF", "UF-GRAVITY", "COMMERCIAL"] as const;
export type Platform = (typeof PLATFORMS)[number];

export interface Product {
  id: string;
  sku: string;
  name: string;
  brand: string;
  category: CategoryId;
  platform: Platform | null;
  fits: Platform[];
  tagline: string;
  description: string;
  /** Path of the studio image relative to the public image base (Cloudinary or the web app). */
  image: string;
  imagePrompt: string;
  retailPrice: Paise;
  dealerPrice: Paise;
  discountPercent: number;
  dealerMinQty: number;
  stock: number;
  lowStockThreshold: number;
  warrantyMonths: number;
  maintenance: MaintenanceItem[];
  specs: Record<string, string>;
  features: string[];
  active: boolean;
  featured: boolean;
  /** Purifier sizing data used by AquaGuide; null for non-purifiers. */
  /** Tenant that owns the product (set when stored in Firestore). */
  businessId?: string;
  imageUrl?: string | null;
  sizing: { maxTdsPpm: number; sources: ("municipal" | "borewell" | "tanker")[]; storageLitres: number; litresPerHour: number; needsPower: boolean } | null;
}

export const DEFAULT_BUSINESS_ID = "purora-demo";

export function compatibleProducts(product: Product, all: Product[]): Product[] {
  if (product.platform) return all.filter((p) => p.active && p.fits.includes(product.platform!));
  return all.filter((p) => p.active && p.platform && product.fits.includes(p.platform));
}
