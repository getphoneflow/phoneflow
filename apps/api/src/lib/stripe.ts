import Stripe from "stripe"

import { env } from "@/lib/env"

export const isStripeConfigured = Boolean(
  env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET
)

export const stripe = new Stripe(env.STRIPE_SECRET_KEY || "not_configured")
