import type { SVGProps } from "react"

export function HopperIcon({ ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" fill="none" {...props}>
      <rect x="1.5" y="1.5" width="29" height="29" rx="5.5" fill="white"></rect>
      <path
        d="M11.167 2.25V29.75M20.833 2.25V29.75M2.25 11.167H29.75M2.25 20.833H29.75"
        stroke="#111111"
        stroke-width="1.5"
      ></path>
      <rect
        x="1.5"
        y="1.5"
        width="29"
        height="29"
        rx="5.5"
        stroke="#111111"
        stroke-width="1.5"
      ></rect>
    </svg>
  )
}
