import {
  Building2Icon,
  CreditCardIcon,
  KeyRoundIcon,
  LockKeyholeIcon,
  ShieldIcon,
  UserIcon,
  UsersIcon,
  WebhookIcon,
} from "lucide-react"

import { env } from "@/lib/env"

export const settingsNav = [
  {
    title: "routes.settings.layout.nav.account",
    to: "/settings/account",
    icon: <UserIcon />,
  },
  {
    title: "routes.settings.layout.nav.organization",
    to: "/settings/organization",
    icon: <Building2Icon />,
  },
  ...(env.IS_CLOUD
    ? [
        {
          title: "routes.settings.layout.nav.billing",
          to: "/settings/billing",
          icon: <CreditCardIcon />,
        },
      ]
    : []),
  {
    title: "routes.settings.layout.nav.members",
    to: "/settings/members",
    icon: <UsersIcon />,
  },
  {
    title: "routes.settings.layout.nav.roles",
    to: "/settings/roles",
    icon: <ShieldIcon />,
  },
  {
    title: "routes.settings.layout.nav.api_keys",
    to: "/settings/api-keys",
    icon: <KeyRoundIcon />,
  },
  {
    title: "routes.settings.layout.nav.webhooks",
    to: "/settings/webhooks",
    icon: <WebhookIcon />,
  },
  ...(env.IS_CLOUD
    ? [
        {
          title: "routes.settings.layout.nav.sso",
          to: "/settings/sso",
          icon: <LockKeyholeIcon />,
        },
      ]
    : []),
]
