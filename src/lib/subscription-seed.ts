/**
 * Initial catalog loaded into the subscription store the first time it runs
 * in a browser (the equivalent of a database seed migration). After that,
 * admins own all prices through Admin → Subscription Plans; no page reads
 * prices from this file.
 *
 * Dealer packages combine the former Owner (property post) and Agent
 * (micro-market) benefits; ids and prices are unchanged. Owner and Dealer entries reproduce the plans that were previously hard-coded
 * in ownerPlan.ts / dealerPlan.ts, so existing ids and prices are preserved.
 * Paid Buyer plans are new and start as DRAFTS with placeholder prices; they
 * are not sold until an admin reviews and publishes them.
 */

import type { SubscriptionPlan } from "@/types/subscription";

type SeedPlan = Omit<SubscriptionPlan, "createdAt" | "updatedAt" | "updatedBy">;

const base = { currency: "INR" as const, version: 1, visible: true, recommended: false };

const ownerTiers: [string, string, number, number, number | null, number, string[]][] = [
  ["owner-super", "Super Plan", 1600, 999, 45, 3, ["Unlimited Leads", "City Limit Reach"]],
  ["owner-premium", "Premium Plan", 2000, 1799, 60, 5, ["Unlimited Leads", "City Limit Reach"]],
  ["owner-elite", "Elite Plan", 3000, 2499, 90, 20, ["Unlimited Leads", "City Limit Reach", "Relationship Manager Assistance", "Social Media Promotion"]],
  ["owner-special", "Special Plan", 4000, 3499, 90, 50, ["Unlimited Leads", "City Limit Reach", "Relationship Manager Assistance", "Social Media Promotion"]],
  ["owner-business", "Business Plan", 70000, 49999, 90, 250, ["Unlimited Leads", "City Limit Reach", "Relationship Manager Assistance", "Social Media Promotion"]],
  ["owner-unlimited-business", "Unlimited Business Plan", 125000, 99999, 180, -1, ["Unlimited Leads", "City Limit Reach", "Relationship Manager Assistance", "Social Media Promotion"]],
];

export const SEED_PLANS: SeedPlan[] = [
  ...ownerTiers.map(([id, name, mrp, price, validityDays, listingLimit, features], i) => ({
    ...base,
    id,
    role: "owner" as const,
    name,
    description: listingLimit === -1 ? "Unlimited property posts" : `${listingLimit} property post${listingLimit === 1 ? "" : "s"}`,
    price,
    mrp,
    recommended: id === "owner-elite",
    billingCycle: "one_time" as const,
    validityDays,
    status: "active" as const,
    limits: { listingLimit },
    features,
    sortOrder: i,
  })),
  {
    ...base,
    id: "loc-5",
    role: "dealer",
    name: "5 Micro-Markets",
    badge: "Starter Hub",
    description: "For property owners and neighbourhood dealers getting started",
    price: 2999,
    billingCycle: "quarterly",
    validityDays: 90,
    status: "active",
    limits: { locationLimit: 5, listingLimit: 10 },
    features: [
      "Post up to 10 properties (own or client listings)",
      "Coverage across 5 chosen high-intent micro-markets",
      "Unlimited buyer leads with WhatsApp & push alerts",
      "City-wide reach for every listing",
      "Verified RERA Dealer badge on all listings",
      "Retain 100% of your buyer & seller brokerage",
    ],
    sortOrder: 0,
  },
  {
    ...base,
    id: "loc-10",
    role: "dealer",
    name: "10 Micro-Markets",
    badge: "Growth Dealer",
    description: "Best for owners with several properties and full-time dealers",
    price: 4999,
    billingCycle: "quarterly",
    validityDays: 90,
    status: "active",
    recommended: true,
    limits: { locationLimit: 10, listingLimit: 25 },
    features: [
      "Post up to 25 properties (own or client listings)",
      "Coverage across 10 prime micro-markets",
      "Unlimited buyer leads with instant phone unmasking",
      "Relationship Manager assistance",
      "Top 10% search placement in your 10 zones",
      "Access to Restamp Co-Broking Syndicate (50:50 splits)",
    ],
    sortOrder: 1,
  },
  {
    ...base,
    id: "loc-15",
    role: "dealer",
    name: "15 Micro-Markets",
    badge: "Enterprise Syndicate",
    description: "For property businesses, builders and top-producing agencies",
    price: 7999,
    billingCycle: "quarterly",
    validityDays: 90,
    status: "active",
    limits: { locationLimit: 15, listingLimit: 50 },
    features: [
      "Post up to 50 properties (own or client listings)",
      "City-wide coverage across 15 prime micro-markets",
      "Unlimited buyer leads & dedicated Key Account Manager",
      "Social media promotion for your listings",
      "Exclusive developer pre-launch mandate rights",
      "Priority showcase in weekly Restamp HNI Buyer Digest",
    ],
    sortOrder: 2,
  },
  {
    ...base,
    id: "buyer-free",
    role: "buyer",
    name: "Free",
    description: "Browse and shortlist properties at no cost",
    price: 0,
    billingCycle: "monthly",
    validityDays: null,
    status: "active",
    limits: { savedPropertyLimit: 10 },
    features: ["Shortlist up to 10 properties"],
    sortOrder: 0,
  },
  {
    ...base,
    id: "buyer-plus",
    role: "buyer",
    name: "Buyer Plus",
    description: "Placeholder price: review before publishing",
    price: 299,
    billingCycle: "monthly",
    validityDays: 30,
    status: "draft",
    recommended: true,
    limits: { savedPropertyLimit: 50 },
    features: ["Shortlist up to 50 properties"],
    sortOrder: 1,
  },
  {
    ...base,
    id: "buyer-pro",
    role: "buyer",
    name: "Buyer Pro",
    description: "Placeholder price: review before publishing",
    price: 799,
    billingCycle: "quarterly",
    validityDays: 90,
    status: "draft",
    limits: { savedPropertyLimit: -1 },
    features: ["Unlimited shortlist"],
    sortOrder: 2,
  },
];
