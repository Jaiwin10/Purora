import { z } from "zod";
import { DEALER_STATUSES, DEALER_TIERS } from "./roles";
import { ORDER_STATUSES, PAYMENT_METHODS } from "./orders";
import { SERVICE_TYPES, SERVICE_STATUSES } from "./service";

const id = z.string().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/);

export const AddressSchema = z.object({
  label: z.string().trim().min(1).max(40).default("Home"),
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().regex(/^\+?[0-9]{10,13}$/, "Enter a valid phone number"),
  line1: z.string().trim().min(3).max(160),
  line2: z.string().trim().max(160).optional().default(""),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  pincode: z.string().trim().regex(/^[1-9][0-9]{5}$/, "Enter a valid 6-digit PIN code"),
  lat: z.number().min(-90).max(90).nullable().default(null),
  lng: z.number().min(-180).max(180).nullable().default(null),
});
export type Address = z.infer<typeof AddressSchema>;

export const RegisterProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  phone: z.string().trim().regex(/^\+?[0-9]{10,13}$/).optional(),
  role: z.enum(["customer", "dealer"]),
  acceptedTerms: z.literal(true),
  referralCode: z.string().trim().max(16).optional(),
  business: z
    .object({
      businessName: z.string().trim().min(2).max(120),
      gstin: z.string().trim().toUpperCase().regex(/^[0-9]{2}[A-Z0-9]{13}$/, "Enter a valid 15-character GSTIN").optional().or(z.literal("")),
      city: z.string().trim().min(2).max(80),
    })
    .optional(),
});
export type RegisterProfileInput = z.infer<typeof RegisterProfileSchema>;

export const CheckoutSchema = z.object({
  lines: z.array(z.object({ productId: id, quantity: z.number().int().min(1).max(500) })).min(1).max(60),
  address: AddressSchema,
  paymentMethod: z.enum(PAYMENT_METHODS),
  /** Client-generated UUID; repeating the same key returns the same order instead of creating a duplicate. */
  idempotencyKey: z.string().uuid(),
  /** Apply available referral store credit (capped server-side). */
  useCredit: z.boolean().optional().default(false),
  note: z.string().trim().max(300).optional(),
});
export type CheckoutInput = z.infer<typeof CheckoutSchema>;

export const VerifyPaymentSchema = z.object({
  orderId: id,
  razorpay_order_id: z.string().min(1).max(64),
  razorpay_payment_id: z.string().min(1).max(64),
  razorpay_signature: z.string().regex(/^[a-f0-9]{64}$/),
});

export const OrderStatusUpdateSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  note: z.string().trim().max(300).optional(),
  trackingNumber: z.string().trim().max(60).optional(),
});

export const DealerDecisionSchema = z.object({
  status: z.enum(DEALER_STATUSES),
  tier: z.enum(DEALER_TIERS).optional(),
  reason: z.string().trim().max(300).optional(),
});

export const InventoryAdjustSchema = z.object({
  delta: z.number().int().min(-10000).max(10000).refine((n) => n !== 0, "Delta cannot be zero"),
  reason: z.enum(["RESTOCK", "DAMAGED", "CORRECTION", "RETURNED"]),
  note: z.string().trim().max(200).optional(),
});

export const ProductUpdateSchema = z.object({
  retailPrice: z.number().int().min(100).optional(),
  dealerPrice: z.number().int().min(100).optional(),
  discountPercent: z.number().min(0).max(60).optional(),
  lowStockThreshold: z.number().int().min(0).max(1000).optional(),
  active: z.boolean().optional(),
  featured: z.boolean().optional(),
});

export const ServiceBookingSchema = z.object({
  productId: id,
  registrationId: id.optional(),
  type: z.enum(SERVICE_TYPES),
  description: z.string().trim().min(10, "Tell us a little more (10+ characters)").max(600),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  window: z.string().regex(/^\d{2}:\d{2}-\d{2}:\d{2}$/),
  address: AddressSchema,
  photoUrl: z.string().url().optional(),
});

export const ServiceUpdateSchema = z.object({
  status: z.enum(SERVICE_STATUSES),
  technicianId: id.optional(),
  note: z.string().trim().max(500).optional(),
  partsUsed: z.array(z.object({ productId: id, quantity: z.number().int().min(1).max(20) })).max(10).optional(),
});

export const RegisterApplianceSchema = z.object({
  productId: id,
  serialNumber: z.string().trim().max(40).optional(),
  purchasedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  installedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  orderId: id.optional(),
});

export const CampaignGenerateSchema = z.object({
  productId: id,
  platform: z.enum(["instagram", "whatsapp_status"]),
  objective: z.enum(["AWARENESS", "SALES", "MAINTENANCE_REMINDER", "LAUNCH"]),
  tone: z.enum(["CALM_PREMIUM", "FRIENDLY", "TECHNICAL", "FESTIVE"]),
  language: z.enum(["English", "Hindi", "Hinglish", "Malayalam", "Tamil"]).default("English"),
  audience: z.string().trim().max(120).optional(),
});

export const ReferralPolicySchema = z.object({
  enabled: z.boolean(),
  referrerRewardPaise: z.number().int().min(0).max(500000),
  minQualifyingOrderPaise: z.number().int().min(0),
  maxRewardsPerReferrer: z.number().int().min(0).max(100),
});

export const PushTokenSchema = z.object({ token: z.string().min(20).max(4096), platform: z.enum(["android", "ios", "web"]) });
