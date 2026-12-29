import { createFileRoute, Outlet } from "@tanstack/react-router"
import { Suspense } from "react"

import { SidebarInset, SidebarProvider } from "@workspace/ui/components/sidebar"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { CopilotLayout } from "@/components/copilot/copilot-layout"
import { AppSidebar } from "@/components/sidebar/app-sidebar"

export const Route = createFileRoute("/(authorized)/(organization)/(sidebar)")({
  component: Layout,
})

function PageContentSkeleton() {
  return (
    <>
      <header className="flex h-18 items-center gap-3 px-5">
        <Skeleton className="size-6" />
        <Skeleton className="h-4 w-20" />
        <Skeleton className="ml-auto h-8 w-40" />
      </header>
      <div className="space-y-5 p-5 pt-0">
        <Skeleton className="h-8 w-80" />
        <Skeleton className="h-120 w-full" />
      </div>
    </>
  )
}

function Layout() {
  return (
    <SidebarProvider className="h-screen">
      <AppSidebar />
      <CopilotLayout>
        <SidebarInset className="h-full min-w-0">
          <Suspense fallback={<PageContentSkeleton />}>
            <Outlet />
          </Suspense>
        </SidebarInset>
      </CopilotLayout>
    </SidebarProvider>
  )
}
