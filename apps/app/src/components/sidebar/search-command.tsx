import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { SearchIcon, WorkflowIcon } from "lucide-react"
import { useEffect, useState } from "react"

import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@workspace/ui/components/command"
import { Kbd, KbdGroup } from "@workspace/ui/components/kbd"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@workspace/ui/components/sidebar"
import { settingsNav } from "@/components/settings/settings-nav"
import { nav } from "@/components/sidebar/nav-main"
import { agentsListQueryOptions } from "@/lib/agents"
import { useTranslation } from "@/lib/i18n"

const AGENTS_LIMIT = 5

export function SearchCommand() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { setOpenMobile } = useSidebar()
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState("")
  const { data: agents = [] } = useQuery({
    ...agentsListQueryOptions(),
    enabled: open,
  })
  const matchingAgents = agents
    .filter((agent) =>
      agent.name.toLowerCase().includes(search.trim().toLowerCase())
    )
    .slice(0, AGENTS_LIMIT)

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
        setOpen((open) => !open)
      }
    }

    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  function close() {
    setOpen(false)
    setSearch("")
    setOpenMobile(false)
  }

  return (
    <SidebarMenu className="mt-2">
      <SidebarMenuItem>
        <SidebarMenuButton
          tooltip={t("components.sidebar.search_command.trigger")}
          className="h-9 cursor-pointer border bg-background text-muted-foreground"
          onClick={() => setOpen(true)}
        >
          <SearchIcon />
          <span className="whitespace-nowrap">
            {t("components.sidebar.search_command.trigger")}
          </span>
          <KbdGroup className="ml-auto group-data-[collapsible=icon]:hidden">
            <Kbd className="border bg-transparent">⌘</Kbd>
            <Kbd className="border bg-transparent">K</Kbd>
          </KbdGroup>
        </SidebarMenuButton>
      </SidebarMenuItem>

      <CommandDialog
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen)
          setSearch("")
        }}
        title={t("components.sidebar.search_command.title")}
        description={t("components.sidebar.search_command.description")}
      >
        <Command loop>
          <CommandInput
            autoFocus
            value={search}
            onValueChange={setSearch}
            placeholder={t("components.sidebar.search_command.placeholder")}
          />
          <CommandList>
            <CommandEmpty>
              {t("components.sidebar.search_command.empty")}
            </CommandEmpty>
            {matchingAgents.length ? (
              <>
                <CommandGroup
                  heading={t("components.sidebar.search_command.agents")}
                >
                  {matchingAgents.map((agent) => (
                    <CommandItem
                      key={agent.id}
                      value={`agent:${agent.id}`}
                      keywords={[agent.name]}
                      onSelect={() => {
                        close()
                        navigate({
                          to: "/agents/$agentId",
                          params: { agentId: agent.id },
                        })
                      }}
                    >
                      <WorkflowIcon />
                      <span className="truncate">{agent.name}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
                <CommandSeparator />
              </>
            ) : null}
            <CommandGroup
              heading={t("components.sidebar.search_command.pages")}
            >
              {nav.top.flatMap((section) =>
                section.items.map((item) => (
                  <CommandItem
                    key={item.url}
                    value={`page:${item.url}`}
                    keywords={[t(item.title)]}
                    onSelect={() => {
                      close()
                      navigate({ to: item.url })
                    }}
                  >
                    {item.icon}
                    {t(item.title)}
                  </CommandItem>
                ))
              )}
              {settingsNav.map((item) => (
                <CommandItem
                  key={item.to}
                  value={`settings:${item.to}`}
                  keywords={[t(item.title)]}
                  onSelect={() => {
                    close()
                    navigate({ to: item.to })
                  }}
                >
                  {item.icon}
                  {t(item.title)}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
    </SidebarMenu>
  )
}
