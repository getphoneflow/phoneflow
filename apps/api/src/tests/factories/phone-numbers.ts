import { db } from "@workspace/db/client"
import { phoneNumbersTable } from "@workspace/db/schema/phone-numbers"
import { encrypt } from "@/lib/encryption"

// Phone numbers are unique across organizations
export function randomPhoneNumber() {
  const digits = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10))
  return `+1555${digits.join("")}`.slice(0, 13)
}

export async function createPhoneNumber(
  organizationId: string,
  overrides: Partial<typeof phoneNumbersTable.$inferInsert> = {}
) {
  const sipPassword = overrides.sipPassword ?? "sip-password"
  const [phoneNumber] = await db
    .insert(phoneNumbersTable)
    .values({
      id: crypto.randomUUID(),
      organizationId,
      number: randomPhoneNumber(),
      sipAddress: "sip.example.com",
      sipUsername: "sip-user",
      ...overrides,
      sipPassword: encrypt(sipPassword),
    })
    .returning()
  return { ...phoneNumber, sipPassword }
}
