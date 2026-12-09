declare global {
  var __ENV__: Record<string, string> | undefined
}

const runtimeEnv = { ...import.meta.env, ...globalThis.__ENV__ }

export const env = {
  FRONTEND_URL: runtimeEnv.VITE_FRONTEND_URL ?? "http://localhost:5173",
  API_URL: runtimeEnv.VITE_API_URL ?? "http://localhost:3000",
  IS_CLOUD: runtimeEnv.VITE_IS_CLOUD === "true",
  LIVEKIT_AGENT_NAME: runtimeEnv.VITE_LIVEKIT_AGENT_NAME ?? "voice-agent",
  PUBLIC_S3_URL: runtimeEnv.VITE_PUBLIC_S3_URL ?? "",
  TURNSTILE_SITE_KEY: runtimeEnv.VITE_TURNSTILE_SITE_KEY ?? "",
  POSTHOG_PROJECT_TOKEN: runtimeEnv.VITE_POSTHOG_PROJECT_TOKEN ?? "",
  POSTHOG_HOST: runtimeEnv.VITE_POSTHOG_HOST ?? "",
}
