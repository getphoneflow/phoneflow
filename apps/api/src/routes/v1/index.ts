import { Hono } from "hono"
import { cors } from "hono/cors"
import { openAPIRouteHandler, resolver } from "hono-openapi"
import { z } from "zod"

import { env } from "@/lib/env"
import { agentRoutes } from "@/routes/v1/agents"
import { batchCallRoutes } from "@/routes/v1/batch-calls"
import { callExtractionRoutes } from "@/routes/v1/call-extractions"
import { callRoutes } from "@/routes/v1/calls"
import { contactRoutes } from "@/routes/v1/contacts"
import { knowledgeBaseRoutes } from "@/routes/v1/knowledge-base"
import { meRoutes } from "@/routes/v1/me"
import { phoneNumberRoutes } from "@/routes/v1/phone-numbers"
import { webhookRoutes } from "@/routes/v1/webhooks"

export const v1Routes = new Hono().basePath("/v1")

v1Routes.use("*", cors({ origin: env.DOCS_URL }))

v1Routes.route("/me", meRoutes)
v1Routes.route("/agents", agentRoutes)
v1Routes.route("/calls", callRoutes)
v1Routes.route("/batch-calls", batchCallRoutes)
v1Routes.route("/call-extractions", callExtractionRoutes)
v1Routes.route("/contacts", contactRoutes)
v1Routes.route("/knowledge-base", knowledgeBaseRoutes)
v1Routes.route("/phone-numbers", phoneNumberRoutes)
v1Routes.route("/webhooks", webhookRoutes)

const serverErrorResponse = {
  responses: {
    500: {
      description: "Unexpected error",
      content: {
        "application/json": {
          schema: resolver(
            z.object({ error: z.literal("Internal Server Error") })
          ),
        },
      },
    },
  },
}

v1Routes.get(
  "/openapi.json",
  openAPIRouteHandler(v1Routes, {
    documentation: {
      info: {
        title: "Phoneflow API Reference",
        version: "1.0.0",
        description:
          "Authenticate every request with an organization API key in the `x-api-key` header. Create keys in Settings > API keys and grant each one only the permissions it needs.",
      },
      servers: [{ url: env.API_URL }],
      components: {
        securitySchemes: {
          apiKey: {
            type: "apiKey",
            in: "header",
            name: "x-api-key",
            description: "Organization API key, starting with `pf_`",
          },
        },
      },
    },
    defaultOptions: {
      GET: serverErrorResponse,
      POST: serverErrorResponse,
      PUT: serverErrorResponse,
      PATCH: serverErrorResponse,
      DELETE: serverErrorResponse,
    },
  })
)

const scalarConfig = {
  url: "/v1/openapi.json",
  hideClientButton: true,
  agent: { disabled: true },
  mcp: { disabled: true },
  showDeveloperTools: "never",
  customCss: 'a[href*="powered-by"] { display: none; }',
}

v1Routes.get("/docs", (c) =>
  c.html(`<!doctype html>
<html>
  <head>
    <title>Phoneflow API Reference</title>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <link rel="icon" href="${env.FRONTEND_URL}/favicon.svg" type="image/svg+xml" />
  </head>
  <body>
    <div id="app"></div>
    <script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script>
    <script>
      Scalar.createApiReference("#app", ${JSON.stringify(scalarConfig)})
    </script>
  </body>
</html>`)
)
