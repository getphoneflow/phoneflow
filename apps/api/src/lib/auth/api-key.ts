import { createMiddleware } from "hono/factory"
import { resolver, uniqueSymbol } from "hono-openapi"
import { z } from "zod"

import { auth } from "@/lib/auth/config"

export function requireApiKey(permissions: Record<string, string[]>) {
  const middleware = createMiddleware<{
    Variables: { organizationId: string }
  }>(async (c, next) => {
    const key = c.req.header("x-api-key")
    if (!key) {
      return c.json({ error: "Missing API key" }, 401)
    }

    const result = await auth.api.verifyApiKey({
      body: Object.keys(permissions).length ? { key, permissions } : { key },
    })
    if (result.valid && result.key?.referenceId) {
      c.set("organizationId", result.key.referenceId)
      return next()
    }

    switch (result.error?.code) {
      case "KEY_NOT_FOUND":
        return c.json({ error: "API key lacks the required permissions" }, 403)
      case "RATE_LIMITED":
        return c.json({ error: "Too many requests" }, 429)
      case "KEY_EXPIRED":
        return c.json({ error: "API key has expired" }, 401)
      default:
        return c.json({ error: "Invalid API key" }, 401)
    }
  })

  return Object.assign(middleware, {
    [uniqueSymbol]: {
      spec: {
        security: [{ apiKey: [] }],
        responses: {
          401: {
            description: "Missing, invalid or expired API key",
            content: {
              "application/json": {
                schema: resolver(
                  z.object({
                    error: z.enum([
                      "Missing API key",
                      "Invalid API key",
                      "API key has expired",
                    ]),
                  })
                ),
              },
            },
          },
          403: {
            description: "API key without the required permissions",
            content: {
              "application/json": {
                schema: resolver(
                  z.object({
                    error: z.literal("API key lacks the required permissions"),
                  })
                ),
              },
            },
          },
          429: {
            description: "Rate limit of the API key exceeded",
            content: {
              "application/json": {
                schema: resolver(
                  z.object({ error: z.literal("Too many requests") })
                ),
              },
            },
          },
        },
      },
    },
  })
}
