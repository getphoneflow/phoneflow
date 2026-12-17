import { cn } from "cn"

type HighlightIndicatorOptions = {
  attribute: string
  selector: string
  className: string
}

export function createHighlightRef({
  attribute,
  selector,
  className,
}: HighlightIndicatorOptions) {
  return function highlightRef(node: HTMLElement | null) {
    if (!node) return
    const container = node

    const indicator = document.createElement("span")
    indicator.setAttribute("aria-hidden", "true")
    indicator.dataset.slot = "highlight-indicator"
    indicator.className = cn(
      "pointer-events-none absolute top-0 left-0 -z-1 opacity-0 transition-[translate,width,height,opacity,background-color] duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
      className
    )
    container.prepend(indicator)

    let visible = false

    function update() {
      const item = container.querySelector<HTMLElement>(selector)
      if (!item) {
        visible = false
        indicator.style.opacity = "0"
        return
      }

      const containerRect = container.getBoundingClientRect()
      const itemRect = item.getBoundingClientRect()
      if (!itemRect.width || !itemRect.height) return

      const scaleX = container.offsetWidth
        ? containerRect.width / container.offsetWidth
        : 1
      const scaleY = container.offsetHeight
        ? containerRect.height / container.offsetHeight
        : 1

      const left =
        (itemRect.left - containerRect.left) / scaleX +
        container.scrollLeft -
        container.clientLeft
      const top =
        (itemRect.top - containerRect.top) / scaleY +
        container.scrollTop -
        container.clientTop

      indicator.toggleAttribute(
        "data-destructive",
        item.dataset.variant === "destructive"
      )

      if (!visible) indicator.style.transition = "none"
      indicator.style.translate = `${left}px ${top}px`
      indicator.style.width = `${itemRect.width / scaleX}px`
      indicator.style.height = `${itemRect.height / scaleY}px`
      if (!visible) {
        void indicator.offsetHeight
        indicator.style.transition = ""
        indicator.style.opacity = "1"
        visible = true
      }
    }

    update()

    const observer = new MutationObserver(update)
    observer.observe(container, {
      attributes: true,
      attributeFilter: [attribute],
      childList: true,
      subtree: true,
    })

    const resizeObserver =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null
    resizeObserver?.observe(container)

    return function cleanup() {
      observer.disconnect()
      resizeObserver?.disconnect()
      indicator.remove()
    }
  }
}
