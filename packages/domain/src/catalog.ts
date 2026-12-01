import type { CategoryId, Platform, Product } from "./catalog-types";
import type { MaintenanceItem } from "./maintenance";
import { rupees } from "./money";

/**
 * PURORA demo catalogue — 58 distinct products across 12 categories.
 * All brands are fictional house brands (PURORA, Ruvia, Kelvra, Tidewell, Ostra, Monsoon Labs).
 * Specifications are catalogue data for these fictional products; they make no certification
 * or health claims. Marketing copy is validated against this data (see claims.ts).
 */

const ALL_POTABLE: Platform[] = ["RO-CLASSIC", "RO-MINERAL", "RO-UV", "UV-UF"];
const ALL_RO: Platform[] = ["RO-CLASSIC", "RO-MINERAL", "RO-UV"];
const ELECTRIC: Platform[] = ["RO-CLASSIC", "RO-MINERAL", "RO-UV", "UV-UF", "COMMERCIAL"];

const MAINT: Partial<Record<CategoryId, MaintenanceItem[]>> = {
  ro: [
    { label: "Sediment & carbon pre-filters", intervalMonths: 6 },
    { label: "RO membrane", intervalMonths: 24 },
  ],
  uv: [
    { label: "Sediment & carbon filters", intervalMonths: 6 },
    { label: "UV lamp", intervalMonths: 12 },
  ],
  uf: [
    { label: "Sediment pre-filter", intervalMonths: 6 },
    { label: "UF membrane", intervalMonths: 18 },
  ],
  multi: [
    { label: "Pre-filters", intervalMonths: 6 },
    { label: "UV lamp", intervalMonths: 12 },
    { label: "RO membrane", intervalMonths: 24 },
  ],
  dispenser: [{ label: "Tank cleaning & descaling", intervalMonths: 6 }],
  pump: [{ label: "Pump inspection", intervalMonths: 12 }],
};

const WARRANTY: Record<CategoryId, number> = {
  ro: 12, uv: 12, uf: 12, multi: 12, dispenser: 12, pump: 12,
  sediment: 0, carbon: 0, membrane: 6, kit: 0, accessory: 6, spare: 3,
};

const MIN_QTY: Record<CategoryId, number> = {
  ro: 2, uv: 2, uf: 3, multi: 2, dispenser: 2, pump: 2,
  sediment: 20, carbon: 20, membrane: 5, kit: 10, accessory: 10, spare: 10,
};

interface Def {
  id: string;
  sku: string;
  name: string;
  brand: string;
  category: CategoryId;
  price: [retail: number, dealer: number, discountPercent: number];
  stock: number;
  platform?: Platform;
  fits?: Platform[];
  tagline: string;
  description: string;
  look: string;
  specs: Record<string, string>;
  features: string[];
  featured?: boolean;
  minQty?: number;
  sizing?: Product["sizing"];
  maintenance?: MaintenanceItem[];
}

function make(d: Def): Product {
  return {
    id: d.id,
    sku: d.sku,
    name: d.name,
    brand: d.brand,
    category: d.category,
    platform: d.platform ?? null,
    fits: d.fits ?? [],
    tagline: d.tagline,
    description: d.description,
    image: `products/${d.id}.jpg`,
    imagePrompt: `professional e-commerce studio product photograph of ${d.look}, single product centered, three-quarter view, soft diffused studio lighting, subtle floor shadow, seamless warm light-grey background, photorealistic, sharp focus, high detail, plain unbranded surfaces without any lettering, labels or numbers, no text, no logo, no watermark, no people`,
    retailPrice: rupees(d.price[0]),
    dealerPrice: rupees(d.price[1]),
    discountPercent: d.price[2],
    dealerMinQty: d.minQty ?? MIN_QTY[d.category],
    stock: d.stock,
    lowStockThreshold: ["sediment", "carbon", "kit", "spare", "accessory"].includes(d.category) ? 40 : 8,
    warrantyMonths: WARRANTY[d.category],
    maintenance: d.maintenance ?? MAINT[d.category] ?? [],
    specs: d.specs,
    features: d.features,
    active: true,
    featured: d.featured ?? false,
    sizing: d.sizing ?? null,
  };
}

const defs: Def[] = [
  // ───────────── RO purifiers ─────────────
  {
    id: "pur-ro-aster", sku: "PUR-RO-AST-07", name: "Aster RO 7L", brand: "PURORA", category: "ro", platform: "RO-CLASSIC",
    price: [14990, 11200, 10], stock: 64, featured: true,
    tagline: "Everyday RO for borewell and tanker water.",
    description: "A wall-mounted 5-stage RO purifier with a 7-litre food-grade storage tank, designed for homes on borewell or tanker supply with high dissolved solids.",
    look: "a sleek glossy white wall-mounted RO water purifier with a dark smoked-glass front panel and a small chrome tap",
    specs: { Technology: "RO (5-stage)", Storage: "7 L", "Purification rate": "15 L/hour", "Input TDS": "up to 2000 ppm", Power: "36 W", Dimensions: "38 × 27 × 46 cm", Installation: "Wall mount" },
    features: ["Auto shut-off when tank is full", "Filter-change indicator", "Food-grade ABS body"],
    sizing: { maxTdsPpm: 2000, sources: ["borewell", "tanker", "municipal"], storageLitres: 7, litresPerHour: 15, needsPower: true },
  },
  {
    id: "pur-ro-aster-plus", sku: "PUR-RO-ASTP-08", name: "Aster Plus RO + Mineral 8L", brand: "PURORA", category: "ro", platform: "RO-MINERAL",
    price: [17490, 13100, 8], stock: 41,
    tagline: "RO with a mineral cartridge for better-tasting water.",
    description: "The Aster platform with an added mineral cartridge stage that adds calcium and magnesium back after reverse osmosis, plus an 8-litre tank.",
    look: "a modern matte white and teal-accented wall-mounted RO water purifier with a vertical light strip and chrome tap",
    specs: { Technology: "RO + mineral cartridge (6-stage)", Storage: "8 L", "Purification rate": "15 L/hour", "Input TDS": "up to 2000 ppm", Power: "36 W", Dimensions: "40 × 28 × 48 cm", Installation: "Wall mount" },
    features: ["Mineral cartridge stage", "Tank-full auto shut-off", "Filter-change indicator"],
    sizing: { maxTdsPpm: 2000, sources: ["borewell", "tanker", "municipal"], storageLitres: 8, litresPerHour: 15, needsPower: true },
  },
  {
    id: "ruvia-ro-slate", sku: "RUV-RO-SLT-09", name: "Slate Under-Counter RO", brand: "Ruvia", category: "ro", platform: "RO-CLASSIC",
    price: [21990, 16800, 5], stock: 18,
    tagline: "Hidden under the counter, a designer faucet on top.",
    description: "An under-counter RO system with a 9-litre pressurised tank and a separate brushed-steel dispensing faucet, keeping the kitchen wall clear.",
    look: "a compact dark slate-grey under-sink RO purification unit with a separate tall brushed stainless steel kitchen faucet beside it",
    specs: { Technology: "RO (5-stage)", Storage: "9 L pressurised tank", "Purification rate": "18 L/hour", "Input TDS": "up to 1500 ppm", Power: "40 W", Installation: "Under counter" },
    features: ["Dedicated steel faucet", "Pressurised tank", "Quick-twist cartridges"],
    sizing: { maxTdsPpm: 1500, sources: ["borewell", "municipal", "tanker"], storageLitres: 9, litresPerHour: 18, needsPower: true },
  },
  {
    id: "kelvra-ro-compact", sku: "KEL-RO-CMP-06", name: "Compact RO 6L", brand: "Kelvra", category: "ro", platform: "RO-CLASSIC",
    price: [9990, 7450, 12], stock: 92, featured: true,
    tagline: "A small-kitchen RO that still does the job.",
    description: "A space-saving RO purifier for one- and two-person homes, with a 6-litre tank and a narrow 24 cm footprint.",
    look: "a small compact white RO water purifier with rounded edges, a light blue translucent front window and a push tap",
    specs: { Technology: "RO (4-stage)", Storage: "6 L", "Purification rate": "12 L/hour", "Input TDS": "up to 1500 ppm", Power: "30 W", Dimensions: "24 × 26 × 42 cm", Installation: "Wall mount or countertop" },
    features: ["Narrow footprint", "Tank-full shut-off", "Push tap"],
    sizing: { maxTdsPpm: 1500, sources: ["borewell", "tanker", "municipal"], storageLitres: 6, litresPerHour: 12, needsPower: true },
  },
  {
    id: "tidewell-ro-copper", sku: "TDW-RO-CPR-08", name: "Copper+ RO 8L", brand: "Tidewell", category: "ro", platform: "RO-MINERAL",
    price: [18990, 14300, 10], stock: 27,
    tagline: "RO with a copper-lined storage chamber.",
    description: "An RO purifier whose 8-litre storage tank has a copper-lined chamber, paired with a mineral cartridge stage.",
    look: "an elegant black RO water purifier with a copper metallic front panel accent and a copper-coloured tap",
    specs: { Technology: "RO + mineral cartridge", Storage: "8 L, copper-lined chamber", "Purification rate": "14 L/hour", "Input TDS": "up to 2000 ppm", Power: "36 W", Installation: "Wall mount" },
    features: ["Copper-lined chamber", "Mineral cartridge stage", "LED status ring"],
    sizing: { maxTdsPpm: 2000, sources: ["borewell", "tanker", "municipal"], storageLitres: 8, litresPerHour: 14, needsPower: true },
  },
  {
    id: "ostra-ro-alka", sku: "OST-RO-ALK-10", name: "Alka RO 10L", brand: "Ostra", category: "ro", platform: "RO-MINERAL",
    price: [22490, 17200, 7], stock: 15,
    tagline: "Large-family RO with a 10-litre tank.",
    description: "A high-capacity RO purifier with a 10-litre tank and a pH-balancing mineral cartridge, sized for families of five or more.",
    look: "a wall-mounted premium silver and white RO water purifier cabinet hanging on a wall, with a large front window showing the water level and a small lever tap underneath",
    specs: { Technology: "RO + pH-balancing mineral cartridge", Storage: "10 L", "Purification rate": "20 L/hour", "Input TDS": "up to 2000 ppm", Power: "45 W", Installation: "Wall mount" },
    features: ["Water-level window", "High-flow membrane", "Mineral cartridge stage"],
    sizing: { maxTdsPpm: 2000, sources: ["borewell", "tanker", "municipal"], storageLitres: 10, litresPerHour: 20, needsPower: true },
  },
  {
    id: "pur-ro-zenith", sku: "PUR-RO-ZEN-09", name: "Zenith Smart RO 9L", brand: "PURORA", category: "ro", platform: "RO-CLASSIC",
    price: [26990, 20500, 6], stock: 22, featured: true,
    tagline: "RO with a live TDS display and filter-life tracking.",
    description: "The flagship PURORA RO with a front display showing input/output TDS readings and estimated filter life, plus a 9-litre tank.",
    look: "a premium glossy midnight-navy wall-mounted RO water purifier with a smooth seamless front, a thin glowing aqua light strip and a chrome tap",
    specs: { Technology: "RO (6-stage)", Storage: "9 L", "Purification rate": "18 L/hour", "Input TDS": "up to 2000 ppm", Display: "Input/output TDS, filter life", Power: "40 W", Installation: "Wall mount" },
    features: ["Live TDS display", "Filter-life countdown", "Touch dispense"],
    sizing: { maxTdsPpm: 2000, sources: ["borewell", "tanker", "municipal"], storageLitres: 9, litresPerHour: 18, needsPower: true },
  },
  {
    id: "monsoon-ro-countertop", sku: "MSN-RO-CTP-05", name: "Countertop RO 5L", brand: "Monsoon Labs", category: "ro", platform: "RO-CLASSIC",
    price: [12490, 9350, 10], stock: 6,
    tagline: "No drilling — sits on the counter and fills from a jug.",
    description: "A tankless-installation countertop RO: pour water into the top reservoir and draw purified water from the 5-litre clear tank. No plumbing needed.",
    look: "a countertop RO water purifier appliance in white with a removable clear top water reservoir and a front dispensing button, kettle-sized",
    specs: { Technology: "RO (4-stage)", Storage: "5 L", "Purification rate": "10 L/hour", "Input TDS": "up to 1200 ppm", Power: "45 W", Installation: "Countertop, no plumbing" },
    features: ["No plumbing needed", "Removable reservoir", "One-touch dispense"],
    sizing: { maxTdsPpm: 1200, sources: ["borewell", "tanker", "municipal"], storageLitres: 5, litresPerHour: 10, needsPower: true },
  },

  // ───────────── UV purifiers ─────────────
  {
    id: "pur-uv-ripple", sku: "PUR-UV-RPL-07", name: "Ripple UV 7L", brand: "PURORA", category: "uv", platform: "UV-UF",
    price: [8990, 6700, 10], stock: 48,
    tagline: "UV purification for low-TDS municipal water.",
    description: "A UV + carbon purifier for municipal supply that is already low in dissolved solids. Keeps the minerals already in the water.",
    look: "a slim white wall-mounted UV water purifier with a soft blue glowing indicator window and a white tap",
    specs: { Technology: "UV + activated carbon", Storage: "7 L", "Purification rate": "60 L/hour", "Input TDS": "up to 300 ppm", Power: "20 W", Installation: "Wall mount" },
    features: ["UV lamp failure alert", "Low wastage — no reject water", "Retains natural minerals"],
    sizing: { maxTdsPpm: 300, sources: ["municipal"], storageLitres: 7, litresPerHour: 60, needsPower: true },
  },
  {
    id: "kelvra-uv-flow", sku: "KEL-UV-FLW-00", name: "Flow Inline UV", brand: "Kelvra", category: "uv", platform: "UV-UF",
    price: [6490, 4850, 8], stock: 37,
    tagline: "On-demand UV — no storage tank, no waiting.",
    description: "A tankless inline UV purifier that treats water as it flows from the tap. Best where municipal pressure is steady.",
    look: "a compact cylindrical stainless steel inline UV water purifier chamber mounted on a white bracket with blue tubing connections",
    specs: { Technology: "UV + sediment", Storage: "None (on-demand)", "Purification rate": "90 L/hour", "Input TDS": "up to 300 ppm", Power: "16 W", Installation: "Inline, wall mount" },
    features: ["No storage tank", "Stainless UV chamber", "Instant flow"],
    sizing: { maxTdsPpm: 300, sources: ["municipal"], storageLitres: 0, litresPerHour: 90, needsPower: true },
  },
  {
    id: "ruvia-uv-steel", sku: "RUV-UV-STL-08", name: "Steel UV+ 8L", brand: "Ruvia", category: "uv", platform: "UV-UF",
    price: [11990, 9000, 6], stock: 19,
    tagline: "UV with a stainless-steel storage tank.",
    description: "UV + UF purification with an 8-litre stainless-steel storage tank, for municipal water users who prefer metal storage over plastic.",
    look: "a brushed stainless steel and black wall-mounted UV water purifier with a stainless tank front and black tap",
    specs: { Technology: "UV + UF + carbon", Storage: "8 L stainless steel", "Purification rate": "50 L/hour", "Input TDS": "up to 300 ppm", Power: "24 W", Installation: "Wall mount" },
    features: ["Stainless-steel tank", "UV in tank", "UF stage"],
    sizing: { maxTdsPpm: 300, sources: ["municipal"], storageLitres: 8, litresPerHour: 50, needsPower: true },
  },
  {
    id: "tidewell-uv-mini", sku: "TDW-UV-MIN-05", name: "Mini UV 5L", brand: "Tidewell", category: "uv", platform: "UV-UF",
    price: [5990, 4450, 10], stock: 55,
    tagline: "An entry UV purifier for studio flats.",
    description: "A small UV purifier with a 5-litre tank for municipal water, sized for one or two people.",
    look: "a small white and light grey wall-mounted UV water purifier with a rounded body and a simple push tap",
    specs: { Technology: "UV + carbon", Storage: "5 L", "Purification rate": "40 L/hour", "Input TDS": "up to 250 ppm", Power: "15 W", Installation: "Wall mount" },
    features: ["Compact body", "UV failure indicator", "Easy-fit filters"],
    sizing: { maxTdsPpm: 250, sources: ["municipal"], storageLitres: 5, litresPerHour: 40, needsPower: true },
  },

  // ───────────── UF purifiers ─────────────
  {
    id: "monsoon-uf-gravity", sku: "MSN-UF-GRV-18", name: "Gravity UF 18L", brand: "Monsoon Labs", category: "uf", platform: "UF-GRAVITY",
    price: [3490, 2550, 12], stock: 74, featured: true,
    tagline: "Works without electricity or tap pressure.",
    description: "A gravity-fed UF purifier with an 18-litre total capacity. Fill the top chamber; water passes through the UF membrane into the lower chamber. No power needed.",
    look: "a two-chamber countertop gravity water purifier in translucent aqua-blue and white plastic with a small front tap",
    specs: { Technology: "UF hollow-fibre + carbon", Storage: "18 L total (9 + 9)", "Purification rate": "Gravity-fed", "Input TDS": "up to 300 ppm", Power: "Not required", Installation: "Countertop" },
    features: ["No electricity needed", "No water wastage", "Washable pre-filter"],
    sizing: { maxTdsPpm: 300, sources: ["municipal"], storageLitres: 18, litresPerHour: 3, needsPower: false },
  },
  {
    id: "ostra-uf-inline", sku: "OST-UF-INL-00", name: "Inline UF Under-sink", brand: "Ostra", category: "uf", platform: "UV-UF",
    price: [4990, 3700, 10], stock: 33,
    tagline: "UF filtration that hides under the sink.",
    description: "A non-electric inline UF cartridge system for municipal supply, installed under the sink with its own faucet.",
    look: "an under-sink water filter system with two white cylindrical cartridges on a metal bracket and a slim chrome faucet",
    specs: { Technology: "UF + carbon (2-stage)", Storage: "None (inline)", "Purification rate": "120 L/hour", "Input TDS": "up to 300 ppm", Power: "Not required", Installation: "Under sink" },
    features: ["Non-electric", "Separate faucet", "Quick-change cartridges"],
    sizing: { maxTdsPpm: 300, sources: ["municipal"], storageLitres: 0, litresPerHour: 120, needsPower: false },
  },
  {
    id: "pur-uf-terra", sku: "PUR-UF-TER-15", name: "Terra Gravity UF 15L", brand: "PURORA", category: "uf", platform: "UF-GRAVITY",
    price: [3990, 2950, 8], stock: 51,
    tagline: "A calm, matte gravity purifier for the dining table.",
    description: "A 15-litre gravity UF purifier with a matte stone-finish body and a clear level window, designed to sit on a dining table or counter.",
    look: "a matte sand-beige stone-textured countertop gravity water purifier with a clear vertical level window and a wooden-look tap",
    specs: { Technology: "UF + carbon", Storage: "15 L total", "Purification rate": "Gravity-fed", "Input TDS": "up to 300 ppm", Power: "Not required", Installation: "Countertop" },
    features: ["No electricity", "Level window", "Matte stone finish"],
    sizing: { maxTdsPpm: 300, sources: ["municipal"], storageLitres: 15, litresPerHour: 3, needsPower: false },
  },
  {
    id: "kelvra-uf-wall", sku: "KEL-UF-WAL-07", name: "Wall UF 7L", brand: "Kelvra", category: "uf", platform: "UV-UF",
    price: [5490, 4100, 10], stock: 29,
    tagline: "Pressure-fed UF with a 7-litre tank, no power needed.",
    description: "A wall-mounted UF purifier that runs on tap pressure with a 7-litre tank, for municipal water.",
    look: "a white wall-mounted water purifier with a light grey front panel and a transparent strip showing the filter, with a white tap",
    specs: { Technology: "UF + sediment + carbon", Storage: "7 L", "Purification rate": "Tap-pressure fed", "Input TDS": "up to 300 ppm", Power: "Not required", Installation: "Wall mount" },
    features: ["Runs on tap pressure", "Transparent filter window", "No wastage"],
    sizing: { maxTdsPpm: 300, sources: ["municipal"], storageLitres: 7, litresPerHour: 30, needsPower: false },
  },

  // ───────────── Multi-stage ─────────────
  {
    id: "pur-ms-helix", sku: "PUR-MS-HLX-08", name: "Helix RO+UV+UF 8L", brand: "PURORA", category: "multi", platform: "RO-UV",
    price: [19990, 15000, 10], stock: 38, featured: true,
    tagline: "Three technologies for mixed or uncertain supply.",
    description: "A multi-stage purifier combining RO, UV in the tank and UF, for homes that switch between borewell, tanker and municipal water.",
    look: "a premium glossy black and aqua-accented wall-mounted multi-stage water purifier with a curved front and a soft aqua light line",
    specs: { Technology: "RO + UV + UF (7-stage)", Storage: "8 L", "Purification rate": "16 L/hour", "Input TDS": "up to 2000 ppm", Power: "48 W", Installation: "Wall mount" },
    features: ["UV in tank", "Filter-change alert", "Tank-full shut-off"],
    sizing: { maxTdsPpm: 2000, sources: ["borewell", "tanker", "municipal"], storageLitres: 8, litresPerHour: 16, needsPower: true },
  },
  {
    id: "ruvia-ms-nimbus", sku: "RUV-MS-NMB-10", name: "Nimbus RO+UV+UF+Mineral 10L", brand: "Ruvia", category: "multi", platform: "RO-MINERAL",
    price: [24990, 18900, 8], stock: 21,
    tagline: "Four stages and a 10-litre tank for big households.",
    description: "RO, UV, UF and a mineral cartridge in one cabinet, with a 10-litre tank for larger families.",
    look: "a large modern white and pale grey wall-mounted water purifier with a big rounded front panel, a slim display and a chrome tap",
    specs: { Technology: "RO + UV + UF + mineral cartridge", Storage: "10 L", "Purification rate": "20 L/hour", "Input TDS": "up to 2000 ppm", Power: "50 W", Installation: "Wall mount" },
    features: ["Mineral cartridge stage", "UV in tank", "Large tank"],
    sizing: { maxTdsPpm: 2000, sources: ["borewell", "tanker", "municipal"], storageLitres: 10, litresPerHour: 20, needsPower: true },
  },
  {
    id: "tidewell-ms-pristine", sku: "TDW-MS-PRS-07", name: "Pristine RO+UV 7L", brand: "Tidewell", category: "multi", platform: "RO-UV",
    price: [15990, 12000, 10], stock: 44,
    tagline: "RO plus UV at a mid-range price.",
    description: "An RO + UV purifier with a 7-litre tank, positioned between entry RO models and the full multi-stage range.",
    look: "a white wall-mounted RO UV water purifier with a blue-tinted transparent front cover and a white tap",
    specs: { Technology: "RO + UV (6-stage)", Storage: "7 L", "Purification rate": "15 L/hour", "Input TDS": "up to 2000 ppm", Power: "42 W", Installation: "Wall mount" },
    features: ["UV stage", "Tank-full shut-off", "Transparent cover"],
    sizing: { maxTdsPpm: 2000, sources: ["borewell", "tanker", "municipal"], storageLitres: 7, litresPerHour: 15, needsPower: true },
  },
  {
    id: "ostra-ms-glacier", sku: "OST-MS-GLC-08", name: "Glacier Hot & Ambient RO+UV", brand: "Ostra", category: "multi", platform: "RO-UV",
    price: [32990, 25000, 5], stock: 9,
    tagline: "Purified water, hot or at room temperature.",
    description: "An RO + UV purifier with a built-in heater that dispenses hot water (around 85 °C) or ambient water, with a child lock on the hot tap.",
    look: "a premium silver and black countertop water purifier with two taps, one marked with a red ring and one blue, and a small control panel",
    specs: { Technology: "RO + UV", Storage: "8 L (1 L hot)", "Hot water": "approx. 85 °C", "Input TDS": "up to 2000 ppm", Power: "550 W (heater)", Installation: "Countertop or wall mount" },
    features: ["Hot & ambient dispensing", "Child lock on hot tap", "UV stage"],
    sizing: { maxTdsPpm: 2000, sources: ["borewell", "tanker", "municipal"], storageLitres: 8, litresPerHour: 15, needsPower: true },
  },
  {
    id: "kelvra-ms-duo", sku: "KEL-MS-DUO-08", name: "Duo RO+UF 8L", brand: "Kelvra", category: "multi", platform: "RO-UV",
    price: [13990, 10500, 12], stock: 52,
    tagline: "RO and UF together at an entry price.",
    description: "An RO + UF purifier with an 8-litre tank. A practical step up from RO-only models for borewell and tanker water.",
    look: "a white and slate-blue wall-mounted water purifier with a clean rectangular front and a push-button tap",
    specs: { Technology: "RO + UF (6-stage)", Storage: "8 L", "Purification rate": "14 L/hour", "Input TDS": "up to 1800 ppm", Power: "36 W", Installation: "Wall mount" },
    features: ["UF stage after RO", "Tank-full shut-off", "Push-button tap"],
    sizing: { maxTdsPpm: 1800, sources: ["borewell", "tanker", "municipal"], storageLitres: 8, litresPerHour: 14, needsPower: true },
  },
  {
    id: "pur-ms-command-50", sku: "PUR-MS-C50-00", name: "Command 50 LPH Commercial RO+UV", brand: "PURORA", category: "multi", platform: "COMMERCIAL",
    price: [64990, 51000, 4], stock: 7, minQty: 1,
    tagline: "50 litres per hour for offices, clinics and cafés.",
    description: "A frame-mounted commercial RO + UV plant producing up to 50 litres per hour, for small offices, clinics, schools and cafés.",
    look: "a commercial stainless steel frame-mounted RO water purification plant with blue membrane housings, white cartridge filters, pressure gauges and pipes",
    specs: { Technology: "RO + UV (commercial)", Output: "up to 50 L/hour", "Input TDS": "up to 2500 ppm", Power: "230 V, 180 W", Frame: "Stainless steel", Installation: "Floor standing, plumbed" },
    features: ["Pressure gauges", "Stainless frame", "Commercial membrane"],
    sizing: { maxTdsPpm: 2500, sources: ["borewell", "tanker", "municipal"], storageLitres: 0, litresPerHour: 50, needsPower: true },
  },

  // ───────────── Dispensers ─────────────
  {
    id: "pur-dsp-arc", sku: "PUR-DSP-ARC-03", name: "Arc Hot, Cold & Normal Dispenser", brand: "PURORA", category: "dispenser",
    price: [16990, 12900, 8], stock: 26, featured: true,
    tagline: "A floor-standing dispenser for 20-litre jars.",
    description: "A floor-standing top-load dispenser for 20-litre jars with hot, cold and normal taps, compressor cooling and a child lock on hot water.",
    look: "a sleek floor-standing water dispenser in white and charcoal with three taps and a 20-litre blue water bottle on top",
    specs: { Taps: "Hot, cold, normal", "Bottle type": "20 L top-load", Cooling: "Compressor", "Hot water": "approx. 85 °C", Power: "500 W heating / 100 W cooling" },
    features: ["Child lock on hot tap", "Compressor cooling", "Storage cabinet below"],
  },
  {
    id: "ruvia-dsp-counter", sku: "RUV-DSP-CTR-02", name: "Counter-top Hot & Normal Dispenser", brand: "Ruvia", category: "dispenser",
    price: [7990, 5950, 10], stock: 47,
    tagline: "A compact dispenser for desks and small kitchens.",
    description: "A counter-top dispenser for 20-litre jars with hot and normal taps.",
    look: "a compact white counter-top water dispenser with two taps, one red and one grey, and a 20-litre water jar on top",
    specs: { Taps: "Hot, normal", "Bottle type": "20 L top-load", "Hot water": "approx. 85 °C", Power: "500 W" },
    features: ["Hot-tap child lock", "Drip tray", "Compact footprint"],
  },
  {
    id: "tidewell-dsp-bottomload", sku: "TDW-DSP-BTL-03", name: "Bottom-Load Dispenser", brand: "Tidewell", category: "dispenser",
    price: [21990, 16600, 6], stock: 12,
    tagline: "No more lifting jars onto the top.",
    description: "A bottom-loading dispenser where the 20-litre jar sits inside the lower cabinet, with hot, cold and normal taps.",
    look: "a modern stainless steel and black bottom-load water dispenser with a closed lower cabinet door and three taps with a lit dispensing area",
    specs: { Taps: "Hot, cold, normal", "Bottle type": "20 L bottom-load", Cooling: "Compressor", Power: "550 W heating / 110 W cooling" },
    features: ["Bottom loading", "Empty-bottle indicator", "Night light"],
  },
  {
    id: "monsoon-dsp-office", sku: "MSN-DSP-OFC-03", name: "Office POU Dispenser with RO", brand: "Monsoon Labs", category: "dispenser", platform: "COMMERCIAL",
    price: [38990, 30000, 5], stock: 8, minQty: 1,
    tagline: "Plumbed-in dispenser for offices — no jars.",
    description: "A point-of-use office dispenser connected to the water line, with built-in RO + UV purification and hot, cold and normal taps.",
    look: "a tall premium silver point-of-use office water dispenser with three taps, a small digital panel and a plumbed water line, no bottle",
    specs: { Technology: "RO + UV (built-in)", Taps: "Hot, cold, normal", "Purification rate": "15 L/hour", Cooling: "Compressor", Installation: "Plumbed, floor standing" },
    features: ["No jars needed", "Built-in purification", "Hot-tap child lock"],
    maintenance: [{ label: "Pre-filters", intervalMonths: 6 }, { label: "RO membrane", intervalMonths: 24 }, { label: "Tank cleaning & descaling", intervalMonths: 6 }],
  },
  {
    id: "kelvra-dsp-mini", sku: "KEL-DSP-MIN-01", name: "Mini Cold Tabletop Dispenser", brand: "Kelvra", category: "dispenser",
    price: [6490, 4800, 10], stock: 39,
    tagline: "Chilled water on a desk, without a big appliance.",
    description: "A tabletop dispenser with thermoelectric cooling for 20-litre jars, with cold and normal taps.",
    look: "a small white tabletop water cooler dispenser with two blue taps and a 20-litre clear water jar on top",
    specs: { Taps: "Cold, normal", "Bottle type": "20 L top-load", Cooling: "Thermoelectric", Power: "70 W" },
    features: ["Quiet thermoelectric cooling", "Drip tray", "Tabletop size"],
  },
  {
    id: "ostra-dsp-steel", sku: "OST-DSP-STL-03", name: "Steel Floor Dispenser", brand: "Ostra", category: "dispenser",
    price: [19490, 14700, 7], stock: 14,
    tagline: "Full stainless body for kitchens and canteens.",
    description: "A full stainless-steel floor-standing dispenser for 20-litre jars with hot, cold and normal taps, built for heavy daily use.",
    look: "a fully brushed stainless steel floor-standing water dispenser with three steel taps and a 20-litre water jar on top",
    specs: { Taps: "Hot, cold, normal", "Bottle type": "20 L top-load", Body: "Stainless steel", Cooling: "Compressor", Power: "500 W heating / 100 W cooling" },
    features: ["Stainless body", "Hot-tap child lock", "Heavy-use taps"],
  },

  // ───────────── Pumps ─────────────
  {
    id: "pur-pump-booster", sku: "PUR-PMP-BST-24", name: "RO Booster Pump 24V 100 GPD", brand: "PURORA", category: "pump", fits: ALL_RO,
    price: [1890, 1250, 5], stock: 140,
    tagline: "Replacement booster pump for home RO units.",
    description: "A 24 V DC diaphragm booster pump rated for 100 GPD membranes, used in most home RO purifiers.",
    look: "a black and grey 24V diaphragm RO booster pump with two blue push-fit water connectors and mounting screws",
    specs: { Voltage: "24 V DC", Rating: "100 GPD", Type: "Diaphragm", Connections: "1/4\" push-fit" },
    features: ["Low-noise", "Push-fit fittings"],
  },
  {
    id: "tidewell-pump-pressure", sku: "TDW-PMP-PRS-05", name: "Home Pressure Booster Pump 0.5 HP", brand: "Tidewell", category: "pump",
    price: [7990, 6000, 8], stock: 31,
    tagline: "Steady pressure for showers, taps and purifiers.",
    description: "A 0.5 HP automatic pressure booster pump with a pressure switch, for homes with low overhead-tank pressure.",
    look: "a compact blue and silver electric home water pressure booster pump with a small round pressure tank and pressure gauge",
    specs: { Power: "0.5 HP", "Max head": "30 m", "Max flow": "40 L/min", Control: "Automatic pressure switch" },
    features: ["Automatic on/off", "Dry-run protection", "Pressure gauge"],
  },
  {
    id: "monsoon-pump-diaphragm", sku: "MSN-PMP-DPH-75", name: "Diaphragm Pump 75 GPD", brand: "Monsoon Labs", category: "pump", fits: ALL_RO,
    price: [1590, 1050, 5], stock: 88,
    tagline: "For compact RO units with 75 GPD membranes.",
    description: "A 24 V diaphragm pump rated for 75 GPD membranes in compact and countertop RO units.",
    look: "a small grey diaphragm water pump with white push-fit connectors and a black motor body",
    specs: { Voltage: "24 V DC", Rating: "75 GPD", Type: "Diaphragm", Connections: "1/4\" push-fit" },
    features: ["Compact body", "Push-fit fittings"],
  },
  {
    id: "kelvra-pump-submersible", sku: "KEL-PMP-SUB-10", name: "Borewell Submersible Pump 1 HP", brand: "Kelvra", category: "pump",
    price: [15990, 12200, 6], stock: 11,
    tagline: "1 HP submersible for borewells up to 60 m.",
    description: "A 1 HP stainless-steel submersible pump for 4-inch borewells, with a control panel.",
    look: "a long cylindrical stainless steel borewell submersible water pump lying horizontally next to a small grey control panel box",
    specs: { Power: "1 HP", "Borewell size": "4 inch", "Max head": "60 m", Body: "Stainless steel" },
    features: ["Control panel included", "Stainless body", "Thermal overload protection"],
  },
  {
    id: "ostra-pump-transfer", sku: "OST-PMP-TRF-02", name: "Water Transfer Pump 0.25 HP", brand: "Ostra", category: "pump",
    price: [3490, 2550, 10], stock: 46,
    tagline: "Lift water from sump to overhead tank.",
    description: "A 0.25 HP self-priming monoblock pump for moving water from a sump to an overhead tank.",
    look: "a small green and black electric monoblock water transfer pump with brass inlet and outlet threads",
    specs: { Power: "0.25 HP", "Max head": "18 m", "Max flow": "30 L/min", Type: "Self-priming monoblock" },
    features: ["Self-priming", "Thermal protection"],
  },

  // ───────────── Sediment filters ─────────────
  {
    id: "pur-sed-10in", sku: "PUR-SED-10-05", name: "10\" Spun Sediment Cartridge 5 µm", brand: "PURORA", category: "sediment", fits: ALL_POTABLE,
    price: [249, 150, 0], stock: 640,
    tagline: "The first stage that catches sand, rust and silt.",
    description: "A 10-inch polypropylene spun sediment cartridge rated at 5 microns, the standard first stage in most home purifiers.",
    look: "a single white 10-inch spun polypropylene sediment water filter cartridge standing upright",
    specs: { Size: "10 inch", Rating: "5 micron", Material: "Polypropylene (spun)" },
    features: ["Standard 10\" size"],
  },
  {
    id: "pur-sed-housing", sku: "PUR-SED-HSG-10", name: "10\" Clear Pre-filter Housing with Cartridge", brand: "PURORA", category: "sediment", fits: ALL_POTABLE,
    price: [890, 590, 5], stock: 210,
    tagline: "See the sediment before it reaches your purifier.",
    description: "A transparent 10-inch pre-filter housing with a 5 µm sediment cartridge, wall bracket and spanner.",
    look: "a transparent clear 10-inch water pre-filter housing with a white filter cartridge visible inside and a blue cap with a wall bracket",
    specs: { Size: "10 inch", Housing: "Transparent", Inlet: "1/4\" or 1/2\"", Includes: "Cartridge, bracket, spanner" },
    features: ["Transparent housing", "Spanner included"],
  },
  {
    id: "ruvia-sed-pleated", sku: "RUV-SED-PLT-20", name: "Washable Pleated Sediment Filter 20 µm", brand: "Ruvia", category: "sediment", fits: ALL_POTABLE,
    price: [549, 360, 0], stock: 175,
    tagline: "Rinse and reuse a few times before replacing.",
    description: "A pleated polyester sediment cartridge rated at 20 microns that can be rinsed and reused.",
    look: "a white pleated polyester water filter cartridge with visible folded pleats and blue end caps",
    specs: { Size: "10 inch", Rating: "20 micron", Material: "Pleated polyester", Washable: "Yes" },
    features: ["Washable", "Reusable"],
  },
  {
    id: "monsoon-sed-jumbo", sku: "MSN-SED-JMB-20", name: "Jumbo 20\" Whole-house Sediment Filter", brand: "Monsoon Labs", category: "sediment", fits: ["COMMERCIAL"],
    price: [1290, 880, 5], stock: 26,
    tagline: "High-flow sediment filtration for whole homes.",
    description: "A 20-inch jumbo spun sediment cartridge for whole-house filters and commercial pre-treatment.",
    look: "a large thick 20-inch jumbo white spun sediment water filter cartridge standing upright",
    specs: { Size: "20 inch jumbo", Rating: "10 micron", Material: "Polypropylene (spun)" },
    features: ["High flow", "Jumbo size"],
  },

  // ───────────── Carbon filters ─────────────
  {
    id: "pur-cto-block", sku: "PUR-CRB-CTO-10", name: "CTO Carbon Block 10\"", brand: "PURORA", category: "carbon", fits: ALL_POTABLE,
    price: [399, 250, 0], stock: 520,
    tagline: "Reduces chlorine, taste and odour.",
    description: "A 10-inch compressed activated carbon block that reduces chlorine, taste and odour, protecting the RO membrane.",
    look: "a black cylindrical activated carbon block water filter cartridge with white end caps, 10 inch",
    specs: { Size: "10 inch", Media: "Compressed activated carbon", Rating: "10 micron" },
    features: ["Protects the RO membrane"],
  },
  {
    id: "kelvra-gac-inline", sku: "KEL-CRB-GAC-IN", name: "Inline Post-Carbon Filter", brand: "Kelvra", category: "carbon", fits: ALL_POTABLE,
    price: [349, 215, 0], stock: 18,
    tagline: "The final polishing stage before the tap.",
    description: "An inline granular activated carbon filter used as the final polishing stage for taste.",
    look: "a slim white inline cylindrical water filter capsule with two push-fit connectors at each end",
    specs: { Type: "Inline capsule", Media: "Granular activated carbon", Connections: "1/4\" push-fit" },
    features: ["Push-fit inline"],
  },
  {
    id: "tidewell-carbon-coconut", sku: "TDW-CRB-COC-10", name: "Coconut-shell Carbon Cartridge", brand: "Tidewell", category: "carbon", fits: ALL_POTABLE,
    price: [449, 290, 0], stock: 230,
    tagline: "Carbon made from coconut shell.",
    description: "A 10-inch granular carbon cartridge made from coconut-shell carbon, for taste and odour reduction.",
    look: "a clear 10-inch water filter cartridge filled with black granular coconut-shell activated carbon with white end caps",
    specs: { Size: "10 inch", Media: "Coconut-shell granular activated carbon" },
    features: ["Coconut-shell carbon"],
  },
  {
    id: "ostra-carbon-jumbo", sku: "OST-CRB-JMB-20", name: "Jumbo 20\" Carbon Block", brand: "Ostra", category: "carbon", fits: ["COMMERCIAL"],
    price: [1690, 1150, 5], stock: 22,
    tagline: "High-capacity carbon for commercial plants.",
    description: "A 20-inch jumbo carbon block cartridge for commercial RO plants and whole-house systems.",
    look: "a large thick 20-inch jumbo black carbon block water filter cartridge with grey end caps",
    specs: { Size: "20 inch jumbo", Media: "Compressed activated carbon", Rating: "10 micron" },
    features: ["Jumbo size", "High capacity"],
  },

  // ───────────── Membranes ─────────────
  {
    id: "pur-mem-80", sku: "PUR-MEM-080", name: "RO Membrane 80 GPD", brand: "PURORA", category: "membrane", fits: ["RO-CLASSIC", "RO-MINERAL"],
    price: [1990, 1350, 5], stock: 160,
    tagline: "Replacement membrane for home RO units.",
    description: "A thin-film composite RO membrane rated at 80 gallons per day, standard size for home RO purifiers.",
    look: "a white cylindrical reverse osmosis membrane element with a blue brine seal ring, lying diagonally",
    specs: { Rating: "80 GPD", Type: "Thin-film composite", Size: "1812" },
    features: ["Standard 1812 size"],
  },
  {
    id: "ruvia-mem-100", sku: "RUV-MEM-100", name: "High-flow RO Membrane 100 GPD", brand: "Ruvia", category: "membrane", fits: ["RO-UV", "RO-MINERAL"],
    price: [2390, 1640, 5], stock: 95,
    tagline: "For multi-stage units that need more flow.",
    description: "A 100 GPD thin-film composite membrane for multi-stage and larger-tank purifiers.",
    look: "a blue wrapped cylindrical reverse osmosis membrane element with white end caps",
    specs: { Rating: "100 GPD", Type: "Thin-film composite", Size: "1812" },
    features: ["High flow"],
  },
  {
    id: "kelvra-uf-membrane", sku: "KEL-MEM-UF", name: "UF Membrane Cartridge", brand: "Kelvra", category: "membrane", fits: ["UV-UF"],
    price: [890, 600, 5], stock: 7,
    tagline: "Hollow-fibre UF cartridge for UV-UF purifiers.",
    description: "A hollow-fibre ultrafiltration cartridge for UV and UF purifiers on municipal supply.",
    look: "a translucent white cylindrical hollow-fibre ultrafiltration water filter cartridge showing white fibres inside",
    specs: { Type: "Hollow-fibre UF", Pore: "0.01 micron" },
    features: ["Hollow-fibre"],
  },
  {
    id: "pur-mem-4040", sku: "PUR-MEM-4040", name: "Commercial RO Membrane 4040", brand: "PURORA", category: "membrane", fits: ["COMMERCIAL"], minQty: 2,
    price: [9490, 7200, 4], stock: 16,
    tagline: "For commercial plants up to 100 LPH.",
    description: "A 4040-size commercial thin-film composite RO membrane for commercial plants.",
    look: "a large long cylindrical white commercial 4040 reverse osmosis membrane element with tape wrap",
    specs: { Size: "4040", Type: "Thin-film composite", Use: "Commercial plants" },
    features: ["Commercial grade"],
  },

  // ───────────── Replacement kits ─────────────
  {
    id: "pur-kit-classic", sku: "PUR-KIT-CLS-6M", name: "RO Classic 6-month Service Kit", brand: "PURORA", category: "kit", fits: ["RO-CLASSIC"], featured: true,
    price: [1490, 990, 10], stock: 260,
    tagline: "Everything due at the six-month service, in one box.",
    description: "Sediment, pre-carbon and post-carbon cartridges for PURORA Aster, Zenith and other RO Classic platform purifiers.",
    look: "a neat flat-lay set of three water filter cartridges, one white spun sediment, one black carbon block and one slim inline capsule, arranged side by side",
    specs: { Includes: "Sediment 5 µm, CTO carbon block, inline post-carbon", Interval: "Every 6 months" },
    features: ["Matched set", "Fits RO Classic platform"],
  },
  {
    id: "pur-kit-helix", sku: "PUR-KIT-HLX-12M", name: "Multi-stage Annual Service Kit", brand: "PURORA", category: "kit", fits: ["RO-UV"],
    price: [2890, 1990, 8], stock: 120,
    tagline: "Pre-filters plus a replacement UV lamp.",
    description: "Pre-filters, post-carbon and a UV lamp for RO+UV multi-stage purifiers such as Helix and Pristine.",
    look: "a flat-lay of a white sediment cartridge, a black carbon cartridge, a slim inline filter and a long thin UV lamp tube arranged side by side",
    specs: { Includes: "Sediment, carbon block, post-carbon, 11 W UV lamp", Interval: "Every 12 months" },
    features: ["Includes UV lamp"],
  },
  {
    id: "monsoon-kit-gravity", sku: "MSN-KIT-GRV", name: "Gravity UF Candle & Carbon Kit", brand: "Monsoon Labs", category: "kit", fits: ["UF-GRAVITY"],
    price: [690, 450, 10], stock: 34,
    tagline: "Fresh UF candle and carbon for gravity purifiers.",
    description: "A replacement UF candle and carbon cartridge for gravity purifiers such as Gravity UF 18L and Terra.",
    look: "a white ceramic-look UF water filter candle next to a small black carbon filter cartridge",
    specs: { Includes: "UF candle, carbon cartridge", Interval: "Every 6 months" },
    features: ["Fits gravity platform"],
  },
  {
    id: "tidewell-kit-mineral", sku: "TDW-KIT-MIN", name: "Mineral & Post-carbon Kit", brand: "Tidewell", category: "kit", fits: ["RO-MINERAL"],
    price: [1190, 790, 10], stock: 140,
    tagline: "Refresh the mineral stage on RO + Mineral units.",
    description: "A mineral cartridge and post-carbon filter for RO + Mineral platform purifiers.",
    look: "two slim inline water filter cartridges side by side, one with a light amber mineral tint and one white",
    specs: { Includes: "Mineral cartridge, post-carbon", Interval: "Every 6 months" },
    features: ["Fits RO + Mineral platform"],
  },

  // ───────────── Accessories ─────────────
  {
    id: "pur-acc-tds-meter", sku: "PUR-ACC-TDS", name: "Digital TDS Meter Pen", brand: "PURORA", category: "accessory", fits: ["RO-CLASSIC", "RO-MINERAL", "RO-UV", "UV-UF", "UF-GRAVITY", "COMMERCIAL"],
    price: [499, 320, 0], stock: 300, featured: true,
    tagline: "Measure dissolved solids in ppm. One input, not a safety test.",
    description: "A pocket digital meter that reads total dissolved solids (TDS) in ppm and water temperature. TDS is one indicator for choosing a purifier; it does not test for microbes or every contaminant.",
    look: "a slim white and grey digital TDS meter pen with a small LCD screen and a removable cap",
    specs: { Range: "0–9990 ppm", Display: "LCD with hold", Includes: "Carry case" },
    features: ["Hold button", "Temperature reading"],
  },
  {
    id: "pur-acc-bracket", sku: "PUR-ACC-BRK", name: "Universal Wall-mount Bracket", brand: "PURORA", category: "accessory", fits: ALL_POTABLE,
    price: [349, 210, 0], stock: 410,
    tagline: "Fits most wall-mounted purifiers.",
    description: "A powder-coated steel wall bracket with screws and anchors for most wall-mounted purifiers.",
    look: "a white powder-coated steel wall mounting bracket with screws and wall anchors laid out beside it",
    specs: { Material: "Powder-coated steel", Includes: "Screws, anchors" },
    features: ["Universal fit"],
  },
  {
    id: "pur-acc-tubing", sku: "PUR-ACC-TUB-10", name: "1/4\" Purifier Tubing, 10 m", brand: "PURORA", category: "accessory", fits: ELECTRIC,
    price: [299, 180, 0], stock: 35,
    tagline: "Replacement tubing for purifier installs.",
    description: "Ten metres of 1/4-inch polyethylene tubing for purifier inlets, drains and internal connections.",
    look: "a neat coil of white quarter-inch polyethylene water tubing",
    specs: { Diameter: "1/4 inch", Length: "10 m", Material: "Polyethylene" },
    features: ["10 m coil"],
  },
  {
    id: "pur-acc-stabilizer", sku: "PUR-ACC-STB", name: "Purifier Voltage Stabilizer", brand: "PURORA", category: "accessory", fits: ELECTRIC,
    price: [1290, 880, 5], stock: 64,
    tagline: "Protects purifier electronics from voltage swings.",
    description: "A compact voltage stabilizer for water purifiers, with surge protection and a time-delay restart.",
    look: "a small compact grey and black electrical voltage stabilizer box with a digital display and a power socket on the front",
    specs: { "Input range": "90–290 V", Output: "220 V ± 10%", Capacity: "200 VA" },
    features: ["Time-delay restart", "Digital display"],
  },

  // ───────────── Spare parts ─────────────
  {
    id: "pur-sp-uv-lamp", sku: "PUR-SP-UVL-11", name: "11 W UV Lamp", brand: "PURORA", category: "spare", fits: ["RO-UV", "UV-UF", "COMMERCIAL"],
    price: [690, 450, 0], stock: 190,
    tagline: "Replacement lamp for UV stages.",
    description: "An 11 W UV lamp for the UV stage of RO+UV and UV purifiers. Replace annually or when the lamp alert lights.",
    look: "a long thin glass ultraviolet lamp tube with a white four-pin connector base",
    specs: { Power: "11 W", Base: "4-pin", Length: "approx. 21 cm" },
    features: ["4-pin base"],
  },
  {
    id: "pur-sp-smps", sku: "PUR-SP-SMPS-24", name: "24 V 2.5 A SMPS Adapter", brand: "PURORA", category: "spare", fits: ALL_RO,
    price: [790, 520, 0], stock: 120,
    tagline: "Power supply for RO pumps and valves.",
    description: "A 24 V, 2.5 A switched-mode power supply for home RO purifiers.",
    look: "a black rectangular 24 volt switched-mode power supply adapter with a cable and DC connector",
    specs: { Output: "24 V DC, 2.5 A", Input: "100–240 V AC" },
    features: ["Short-circuit protection"],
  },
  {
    id: "pur-sp-solenoid", sku: "PUR-SP-SOL-24", name: "24 V Solenoid Valve", brand: "PURORA", category: "spare", fits: ALL_RO,
    price: [390, 250, 0], stock: 30,
    tagline: "Inlet valve for home RO units.",
    description: "A 24 V normally-closed inlet solenoid valve for home RO purifiers.",
    look: "a small black and white 24V water solenoid valve with two push-fit connectors and two wires",
    specs: { Voltage: "24 V DC", Type: "Normally closed", Connections: "1/4\" push-fit" },
    features: ["Push-fit fittings"],
  },
  {
    id: "pur-sp-float-valve", sku: "PUR-SP-FLT", name: "Tank Float Valve", brand: "PURORA", category: "spare", fits: ALL_RO,
    price: [149, 90, 0], stock: 270,
    tagline: "Stops filling when the tank is full.",
    description: "A float valve that shuts off flow into the storage tank when it is full.",
    look: "a small white plastic water tank float valve with a round float ball and a push-fit connector",
    specs: { Connection: "1/4\" push-fit" },
    features: ["Universal fit"],
  },
  {
    id: "pur-sp-faucet", sku: "PUR-SP-FCT", name: "Chrome Purifier Faucet", brand: "PURORA", category: "spare", fits: ["RO-CLASSIC", "RO-MINERAL", "RO-UV", "UV-UF", "COMMERCIAL"],
    price: [449, 290, 0], stock: 150,
    tagline: "A sturdier replacement tap.",
    description: "A chrome-finish dispensing faucet for under-counter and wall-mounted purifiers.",
    look: "a single shiny chrome gooseneck drinking water faucet with a lever handle",
    specs: { Finish: "Chrome", Connection: "1/4\" tube" },
    features: ["Lever handle"],
  },
];

export const CATALOG: Product[] = defs.map(make);

export function productById(id: string): Product | undefined {
  return CATALOG.find((p) => p.id === id);
}
