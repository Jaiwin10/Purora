import "server-only";
import { Timestamp } from "firebase-admin/firestore";
import { formatINR } from "@purora/domain";
import { adminDb } from "../firebase-admin";
import { env } from "../env";

const db = () => adminDb();
const DAY = 86_400_000;

export interface Metrics {
  range: { from: string; to: string; days: number };
  definitions: Record<string, string>;
  revenue: number;
  orders: number;
  aov: number;
  customers: number;
  repeatCustomers: number;
  dealerRevenue: number;
  cancelled: number;
  pendingDealers: number;
  openService: number;
  lowStock: { id: string; name: string; stock: number; threshold: number }[];
  series: { day: string; revenue: number; orders: number }[];
  topProducts: { id: string; name: string; units: number; revenue: number }[];
  byStatus: Record<string, number>;
}

/** Business metrics with explicit definitions. Counts only orders that are confirmed or later. */
export async function businessMetrics(days = 30): Promise<Metrics> {
  const since = Date.now() - days * DAY;
  const [ordersSnap, pendingDealers, openService, products] = await Promise.all([
    db().collection("orders").where("businessId", "==", env.businessId).where("createdAt", ">=", Timestamp.fromMillis(since)).orderBy("createdAt", "desc").limit(3000).get(),
    db().collection("users").where("businessId", "==", env.businessId).where("role", "==", "dealer").where("dealer.status", "==", "PENDING_APPROVAL").count().get(),
    db().collection("serviceRequests").where("businessId", "==", env.businessId).where("status", "in", ["REQUESTED", "ASSIGNED", "IN_PROGRESS"]).count().get(),
    db().collection("products").where("businessId", "==", env.businessId).limit(300).get(),
  ]);
  const counted = ["CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"];
  const byStatus: Record<string, number> = {};
  const perDay = new Map<string, { revenue: number; orders: number }>();
  for (let i = days - 1; i >= 0; i--) perDay.set(new Date(Date.now() - i * DAY + 5.5 * 3_600_000).toISOString().slice(0, 10), { revenue: 0, orders: 0 });
  const perCustomer = new Map<string, number>();
  const perProduct = new Map<string, { id: string; name: string; units: number; revenue: number }>();
  let revenue = 0, orders = 0, dealerRevenue = 0, cancelled = 0;
  for (const d of ordersSnap.docs) {
    const o = d.data();
    byStatus[o.status] = (byStatus[o.status] ?? 0) + 1;
    if (o.status === "CANCELLED") cancelled++;
    if (!counted.includes(o.status)) continue;
    revenue += o.total;
    orders++;
    if (o.channel === "wholesale") dealerRevenue += o.total;
    perCustomer.set(o.userId, (perCustomer.get(o.userId) ?? 0) + 1);
    const day = new Date((o.createdAt as Timestamp).toMillis() + 5.5 * 3_600_000).toISOString().slice(0, 10);
    const bucket = perDay.get(day);
    if (bucket) { bucket.revenue += o.total; bucket.orders++; }
    for (const l of o.lines ?? []) {
      const p = perProduct.get(l.productId) ?? { id: l.productId, name: l.name, units: 0, revenue: 0 };
      p.units += l.quantity; p.revenue += l.lineTotal;
      perProduct.set(l.productId, p);
    }
  }
  const lowStock = products.docs.map((d) => d.data()).filter((p) => p.active && p.stock <= p.lowStockThreshold)
    .map((p) => ({ id: p.id, name: p.name, stock: p.stock, threshold: p.lowStockThreshold })).sort((a, b) => a.stock - b.stock);
  return {
    range: { from: new Date(since).toISOString(), to: new Date().toISOString(), days },
    definitions: {
      revenue: "Sum of order totals (after discounts and store credit, including delivery) for orders created in the period whose status is Confirmed, Processing, Shipped or Delivered.",
      orders: "Count of those same orders. Unpaid, failed and cancelled orders are excluded.",
      aov: "Revenue ÷ orders.",
      customers: "Distinct buyers (customers and dealers) with at least one counted order in the period.",
      repeatCustomers: "Buyers with two or more counted orders in the period.",
      dealerRevenue: "Revenue from wholesale (dealer) orders.",
      lowStock: "Active products whose stock is at or below their configured low-stock threshold, right now.",
    },
    revenue, orders, aov: orders ? Math.round(revenue / orders / 100) * 100 : 0,
    customers: perCustomer.size, repeatCustomers: [...perCustomer.values()].filter((n) => n > 1).length,
    dealerRevenue, cancelled,
    pendingDealers: pendingDealers.data().count, openService: openService.data().count,
    lowStock,
    series: [...perDay.entries()].map(([day, v]) => ({ day, ...v })),
    topProducts: [...perProduct.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 8),
    byStatus,
  };
}

export interface Opportunity {
  id: string;
  kind: "UNDER_PROMOTED" | "MAINTENANCE_DEMAND" | "TOP_SELLER_NO_COVERAGE" | "LOW_STOCK_PROMOTED";
  title: string;
  recommendation: string;
  reason: string;
  evidence: string[];
  timeRange: string;
  limitations: string;
  productId?: string;
  action: "CREATE_CAMPAIGN" | "RESTOCK";
}

/** Rule-based opportunities computed from real orders, inventory and publishing history. No AI, no invented numbers. */
export async function marketingOpportunities(days = 30): Promise<Opportunity[]> {
  const since = Timestamp.fromMillis(Date.now() - days * DAY);
  const [ordersSnap, postsSnap, productsSnap] = await Promise.all([
    db().collection("orders").where("businessId", "==", env.businessId).where("createdAt", ">=", since).orderBy("createdAt", "desc").limit(3000).get(),
    db().collection("socialPosts").where("businessId", "==", env.businessId).where("createdAt", ">=", since).orderBy("createdAt", "desc").limit(500).get(),
    db().collection("products").where("businessId", "==", env.businessId).limit(300).get(),
  ]);
  const products = new Map(productsSnap.docs.map((d) => [d.id, d.data()]));
  const units = new Map<string, number>();
  let kitUnits = 0, kitOrders = 0;
  for (const d of ordersSnap.docs) {
    const o = d.data();
    if (!["CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"].includes(o.status)) continue;
    let hasKit = false;
    for (const l of o.lines ?? []) {
      units.set(l.productId, (units.get(l.productId) ?? 0) + l.quantity);
      if (["kit", "sediment", "carbon", "membrane"].includes(l.category)) { kitUnits += l.quantity; hasKit = true; }
    }
    if (hasKit) kitOrders++;
  }
  const posts = new Map<string, number>();
  for (const d of postsSnap.docs) posts.set(d.data().productId, (posts.get(d.data().productId) ?? 0) + 1);
  const range = `Last ${days} days`;
  const out: Opportunity[] = [];

  const sellers = [...units.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  for (const [id, u] of sellers) {
    const p = products.get(id);
    if (!p || (posts.get(id) ?? 0) > 0 || u < 2) continue;
    out.push({
      id: `top-${id}`, kind: "TOP_SELLER_NO_COVERAGE", productId: id, action: "CREATE_CAMPAIGN",
      title: `${p.name} sells without promotion`,
      recommendation: `Feature ${p.name} in a campaign.`,
      reason: "It is among the top-selling products but has had no social posts in the period.",
      evidence: [`${u} units sold in counted orders`, "0 Instagram or WhatsApp posts", `${p.stock} in stock`],
      timeRange: range, limitations: "Sales may already be driven by other channels; this does not show that promotion will increase sales.",
    });
  }
  const healthy = productsSnap.docs.map((d) => d.data()).filter((p) => p.active && ["ro", "uv", "uf", "multi", "dispenser"].includes(p.category) && p.stock > p.lowStockThreshold * 3 && (posts.get(p.id) ?? 0) === 0 && (units.get(p.id) ?? 0) === 0)
    .sort((a, b) => b.stock - a.stock).slice(0, 4);
  for (const p of healthy) {
    out.push({
      id: `under-${p.id}`, kind: "UNDER_PROMOTED", productId: p.id, action: "CREATE_CAMPAIGN",
      title: `${p.name}: healthy stock, no coverage`,
      recommendation: `Run an awareness post for ${p.name}.`,
      reason: "Inventory is well above its threshold and the product has had neither sales nor posts in the period.",
      evidence: [`${p.stock} in stock (threshold ${p.lowStockThreshold})`, "0 units sold", "0 posts"],
      timeRange: range, limitations: "Zero sales can also reflect price or fit; consider reviewing the listing too.",
    });
  }
  if (kitOrders >= 2) {
    const kit = productsSnap.docs.map((d) => d.data()).find((p) => p.category === "kit" && p.active && p.stock > p.lowStockThreshold);
    out.push({
      id: "maintenance-demand", kind: "MAINTENANCE_DEMAND", productId: kit?.id, action: "CREATE_CAMPAIGN",
      title: "Replacement filters are moving",
      recommendation: "Run a maintenance-reminder campaign for filter kits.",
      reason: "Several orders in the period included filters, membranes or service kits.",
      evidence: [`${kitOrders} orders with filters or kits`, `${kitUnits} units`],
      timeRange: range, limitations: "Based on order counts only; repeat-purchase timing per customer is a Track B analysis.",
    });
  }
  for (const d of postsSnap.docs) {
    const p = products.get(d.data().productId);
    if (p && p.stock <= p.lowStockThreshold && !out.some((o) => o.id === `low-${p.id}`)) {
      out.push({
        id: `low-${p.id}`, kind: "LOW_STOCK_PROMOTED", productId: p.id, action: "RESTOCK",
        title: `${p.name} is promoted but running low`,
        recommendation: `Restock ${p.name} or pause its promotion.`,
        reason: "It was posted recently and its stock is at or below the threshold.",
        evidence: [`${p.stock} in stock (threshold ${p.lowStockThreshold})`, `${posts.get(p.id)} recent posts`],
        timeRange: range, limitations: "Stock is the current value; incoming purchase orders are not tracked yet.",
      });
    }
  }
  return out;
}
