import { beforeEach, describe, expect, it } from "vitest"

import { db } from "@workspace/db/client"
import { contactsTable } from "@workspace/db/schema/contacts"
import { type Api, createApi } from "@/tests/api"
import { createApiKey } from "@/tests/factories/api-keys"
import {
  createOrganization,
  type TestOrganization,
} from "@/tests/factories/auth"

describe("public API contacts", () => {
  let org: TestOrganization
  let client: Api

  beforeEach(async () => {
    org = await createOrganization()
    client = createApi({
      headers: {
        "x-api-key": await createApiKey(await org.as("owner"), {
          contact: ["read"],
        }),
      },
    })
  })

  it("pages and filters contacts", async () => {
    const other = await createOrganization()
    const [ada, grace] = await db
      .insert(contactsTable)
      .values([
        {
          id: crypto.randomUUID(),
          organizationId: org.id,
          phoneNumber: "+14155550101",
          firstName: "Ada",
          callCount: 1,
        },
        {
          id: crypto.randomUUID(),
          organizationId: org.id,
          phoneNumber: "+14155550102",
          externalId: "crm_2",
          firstName: "Grace",
          callCount: 5,
        },
        {
          id: crypto.randomUUID(),
          organizationId: other.id,
          phoneNumber: "+14155550101",
        },
      ])
      .returning()

    const page = await client.get(
      "/v1/contacts?sortBy=callCount&sortDir=asc&pageSize=1"
    )
    expect(page.body).toEqual({
      items: [
        expect.objectContaining({ id: ada.id, firstName: "Ada", callCount: 1 }),
      ],
      total: 2,
      page: 1,
      pageSize: 1,
    })
    expect(page.body.items[0]).not.toHaveProperty("organizationId")

    const byExternalId = await client.get("/v1/contacts?externalId=crm_2")
    expect(byExternalId.body.items).toEqual([
      expect.objectContaining({ id: grace.id }),
    ])
    expect((await client.get(`/v1/contacts/${grace.id}`)).body).toEqual(
      byExternalId.body.items[0]
    )
    expect(
      (await client.get(`/v1/contacts/${crypto.randomUUID()}`)).body
    ).toEqual({ error: "Contact not found" })
  })
})
