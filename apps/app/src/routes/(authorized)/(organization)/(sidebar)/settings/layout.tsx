import {
  createFileRoute,
  Link,
  Outlet,
  useMatchRoute,
} from "@tanstack/react-router"
import { Suspense } from "react"

import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@workspace/ui/components/sidebar"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { PageHeader } from "@/components/page-header"
import { settingsNav } from "@/components/settings/settings-nav"
import { useTranslation } from "@/lib/i18n"

export const Route = createFileRoute(
  "/(authorized)/(organization)/(sidebar)/settings"
)({
  component: Layout,
})

function SettingsContentSkeleton() {
  return (
    <div className="mx-auto max-w-lg space-y-8">
      <Skeleton className="h-14 w-60" />
      <Skeleton className="h-120 w-full" />
    </div>
  )
}

function SettingsNav() {
  const { t } = useTranslation()
  const matchRoute = useMatchRoute()

  return (
    <SidebarMenu>
      {settingsNav.map((item) => {
        const isActive = Boolean(matchRoute({ to: item.to }))

        return (
          <SidebarMenuItem key={item.title}>
            <SidebarMenuButton
              isActive={isActive}
              render={<Link to={item.to} />}
            >
              {item.icon}
              <span>{t(item.title)}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        )
      })}
    </SidebarMenu>
  )
}

function Layout() {
  const { t } = useTranslation()
  const matchRoute = useMatchRoute()
  const activeItem = settingsNav.find((item) =>
    Boolean(matchRoute({ to: item.to }))
  )

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: t("routes.settings.layout.breadcrumb") },
          ...(activeItem ? [{ label: t(activeItem.title) }] : []),
        ]}
      />
      <div className="flex min-w-0 p-5 pb-25">
        <div className="w-60 shrink-0 pr-10">
          <SettingsNav />
        </div>
        <div className="min-w-0 flex-1 lg:pr-40">
          <Suspense fallback={<SettingsContentSkeleton />}>
            <Outlet />
          </Suspense>
        </div>
      </div>
    </>
  )
}
