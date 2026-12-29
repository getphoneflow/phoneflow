import { create } from "zustand"
import { persist } from "zustand/middleware"

type CopilotView = "chat" | "history"

type CopilotStore = {
  open: boolean
  view: CopilotView
  conversationId: string | null
  width: number
  toggle: () => void
  openHistory: () => void
  openConversation: (conversationId: string) => void
  startNewConversation: () => void
  getConversationId: () => string | null
  getWidth: () => number
  setWidth: (width: number) => void
}

export const useCopilotStore = create<CopilotStore>()(
  persist(
    (set, get) => ({
      open: false,
      view: "chat",
      conversationId: null,
      width: 380,
      toggle: () => set((state) => ({ open: !state.open })),
      openHistory: () => set({ view: "history" }),
      openConversation: (conversationId) =>
        set({ conversationId, view: "chat" }),
      startNewConversation: () => set({ conversationId: null, view: "chat" }),
      getConversationId: () => get().conversationId,
      getWidth: () => get().width,
      setWidth: (width) => set({ width: Math.round(width) }),
    }),
    {
      name: "phoneflow:copilot",
    }
  )
)
