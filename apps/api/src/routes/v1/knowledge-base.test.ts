import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import api from "@/api"
import { knowledgeBaseQueue } from "@/lib/queues"
import {
  deletePrivateObject,
  getPrivateObject,
  privateConfig,
  putPrivateObject,
} from "@/lib/s3"
import { type Api, createApi } from "@/tests/api"
import { createApiKey } from "@/tests/factories/api-keys"
import {
  createOrganization,
  type TestOrganization,
} from "@/tests/factories/auth"

const unconfigured = { ...privateConfig }

describe("public API knowledge base", () => {
  let org: TestOrganization
  let key: string
  let client: Api

  beforeEach(async () => {
    org = await createOrganization()
    key = await createApiKey(await org.as("owner"), {
      knowledgeBase: ["create", "read", "delete"],
    })
    client = createApi({ headers: { "x-api-key": key } })
    Object.assign(privateConfig, {
      accessKey: "test",
      secretKey: "test",
      bucket: "test",
      endpoint: "https://s3.example.com",
    })
  })

  afterEach(() => {
    Object.assign(privateConfig, unconfigured)
  })

  function upload(file: File, apiKey = key) {
    const body = new FormData()
    body.append("file", file)
    return api.request("/v1/knowledge-base/documents", {
      method: "POST",
      headers: { "x-api-key": apiKey },
      body,
    })
  }

  it("uploads, lists, downloads and deletes a document", async () => {
    const res = await upload(
      new File(["# Prices"], "prices.md", { type: "text/markdown" })
    )
    expect(res.status).toBe(201)
    const document = await res.json()
    expect(document).toEqual({
      id: expect.any(String),
      name: "prices.md",
      status: "processing",
      byteSize: 8,
      contentType: "text/markdown",
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    })
    expect(putPrivateObject).toHaveBeenCalledWith(
      `knowledge-base/${org.id}/${document.id}`,
      expect.any(Uint8Array),
      "text/markdown"
    )
    expect(knowledgeBaseQueue.add).toHaveBeenCalledWith("index", {
      documentId: document.id,
    })

    expect((await client.get("/v1/knowledge-base/documents")).body).toEqual([
      document,
    ])
    expect(
      (await client.get(`/v1/knowledge-base/documents/${document.id}`)).body
    ).toEqual(document)

    vi.mocked(getPrivateObject).mockResolvedValueOnce({
      Body: { transformToWebStream: () => new Blob(["# Prices"]).stream() },
    } as never)
    const file = await api.request(
      `/v1/knowledge-base/documents/${document.id}/file`,
      { headers: { "x-api-key": key } }
    )
    expect(file.headers.get("Content-Type")).toBe("text/markdown")
    expect(file.headers.get("Content-Disposition")).toBe(
      'attachment; filename="prices.md"'
    )
    expect(await file.text()).toBe("# Prices")

    const deleted = await client.delete(
      `/v1/knowledge-base/documents/${document.id}`
    )
    expect(deleted).toEqual({ status: 200, body: { id: document.id } })
    expect(deletePrivateObject).toHaveBeenCalledWith(
      `knowledge-base/${org.id}/${document.id}`
    )
    expect(knowledgeBaseQueue.add).toHaveBeenCalledWith("delete", {
      documentId: document.id,
      organizationId: org.id,
    })
    expect(
      (await client.get(`/v1/knowledge-base/documents/${document.id}`)).status
    ).toBe(404)
  })

  it("rejects unsupported files", async () => {
    const res = await upload(new File(["x"], "script.exe"))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toEqual([
      expect.objectContaining({ path: ["file"] }),
    ])
    expect(putPrivateObject).not.toHaveBeenCalled()
  })

  it("only reaches the key's organization", async () => {
    const other = await createOrganization()
    const otherKey = await createApiKey(await other.as("owner"), {
      knowledgeBase: ["create", "read"],
    })
    const document = await (
      await upload(new File(["x"], "notes.txt"), otherKey)
    ).json()

    expect((await client.get("/v1/knowledge-base/documents")).body).toEqual([])
    expect(
      (await client.get(`/v1/knowledge-base/documents/${document.id}`)).status
    ).toBe(404)
    expect(
      (await client.delete(`/v1/knowledge-base/documents/${document.id}`))
        .status
    ).toBe(404)
  })
})
