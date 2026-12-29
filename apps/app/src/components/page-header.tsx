import { Link, type LinkProps } from "@tanstack/react-router"
import { Fragment, type ReactNode } from "react"

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@workspace/ui/components/breadcrumb"
import { Separator } from "@workspace/ui/components/separator"
import { SidebarTrigger } from "@workspace/ui/components/sidebar"
import { CopilotTrigger } from "@/components/copilot/copilot-trigger"

type PageHeaderBreadcrumb = {
  label: ReactNode
  to?: LinkProps["to"]
}

export function PageHeader({
  breadcrumbs,
  children,
}: {
  breadcrumbs: PageHeaderBreadcrumb[]
  children?: ReactNode
}) {
  const parents = breadcrumbs.slice(0, -1)
  const current = breadcrumbs.at(-1)

  return (
    <header className="flex h-18 shrink-0 items-center gap-2 px-5">
      <SidebarTrigger className="-ml-1" />
      <Separator
        orientation="vertical"
        className="mr-2 data-[orientation=vertical]:h-4 data-[orientation=vertical]:self-center"
      />
      <Breadcrumb className="min-w-0">
        <BreadcrumbList className="flex-nowrap">
          {parents.map((item, index) => (
            <Fragment key={index}>
              <BreadcrumbItem className="hidden md:block">
                {item.to ? (
                  <BreadcrumbLink render={<Link to={item.to} />}>
                    {item.label}
                  </BreadcrumbLink>
                ) : (
                  item.label
                )}
              </BreadcrumbItem>
              <BreadcrumbSeparator className="hidden md:block" />
            </Fragment>
          ))}
          <BreadcrumbItem className="min-w-0">
            <BreadcrumbPage className="flex min-w-0">
              {current?.label}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <div className="ml-auto flex shrink-0 items-center gap-3">
        {children}
        <CopilotTrigger />
      </div>
    </header>
  )
}
