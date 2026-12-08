import { createWorker } from "@/lib/workers"
import { deliver } from "@/webhooks/jobs/deliver"

export const webhooksWorker = createWorker("webhooks", async (job) => {
  switch (job.name) {
    case "deliver":
      return deliver(job.data)
    default:
      throw new Error(`Unknown job: ${job.name}`)
  }
})
