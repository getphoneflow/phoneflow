import crypto from "node:crypto"

import { env } from "@/lib/env"

const key = crypto.createHash("sha256").update(env.ENCRYPTION_KEY).digest()

export function encrypt(data: string) {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv)
  const encrypted = Buffer.concat([cipher.update(data, "utf8"), cipher.final()])
  return `${iv.toString("base64")}:${cipher.getAuthTag().toString("base64")}:${encrypted.toString("base64")}`
}

export function decrypt(data: string) {
  const [iv, tag, encrypted] = data.split(":")
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(iv, "base64")
  )
  decipher.setAuthTag(Buffer.from(tag, "base64"))
  return Buffer.concat([
    decipher.update(Buffer.from(encrypted, "base64")),
    decipher.final(),
  ]).toString("utf8")
}

export function encryptedLength(data: string) {
  return Buffer.from(data.split(":")[2], "base64").length
}
