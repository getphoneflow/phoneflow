import type { FlowNodeConfig } from "@workspace/shared/api/agent-config/types"
import type { EditorFlowNode } from "@/components/flow/agent-config"

export const SIDE_PANEL_OFFSET_PX = 250
export const FOCUS_ZOOM = 0.9
const FLOW_NODE_GAP = 200
const DEFAULT_NODE_WIDTH = 256
const DEFAULT_NODE_HEIGHT = 160
const CONNECTED_VERTICAL_GAP = 130
const CONNECTED_HORIZONTAL_STEP = 300
const OVERLAP_MARGIN = 20

export function getNextNodePosition(nodes: FlowNodeConfig[]) {
  if (nodes.length === 0) {
    return { x: 100, y: 100 }
  }

  const bottomY = Math.max(...nodes.map((node) => node.position.y))
  const centerX =
    nodes.reduce((sum, node) => sum + node.position.x, 0) / nodes.length

  return { x: centerX, y: bottomY + FLOW_NODE_GAP }
}

function hasOverlap(
  x: number,
  y: number,
  nodes: Pick<EditorFlowNode, "position" | "measured">[]
) {
  return nodes.some((node) => {
    const width = node.measured?.width ?? DEFAULT_NODE_WIDTH
    const height = node.measured?.height ?? DEFAULT_NODE_HEIGHT

    return (
      x < node.position.x + width + OVERLAP_MARGIN &&
      x + DEFAULT_NODE_WIDTH + OVERLAP_MARGIN > node.position.x &&
      y < node.position.y + height + OVERLAP_MARGIN &&
      y + DEFAULT_NODE_HEIGHT + OVERLAP_MARGIN > node.position.y
    )
  })
}

export function getConnectedNodePosition(
  sourceNode: Pick<EditorFlowNode, "position" | "measured">,
  nodes: Pick<EditorFlowNode, "position" | "measured">[]
) {
  const sourceHeight = sourceNode.measured?.height ?? DEFAULT_NODE_HEIGHT
  const baseX = sourceNode.position.x
  const y = sourceNode.position.y + sourceHeight + CONNECTED_VERTICAL_GAP

  if (!hasOverlap(baseX, y, nodes)) {
    return { x: baseX, y }
  }

  for (let step = 1; step <= nodes.length + 1; step++) {
    const offset = step * CONNECTED_HORIZONTAL_STEP
    if (!hasOverlap(baseX + offset, y, nodes)) {
      return { x: baseX + offset, y }
    }
    if (!hasOverlap(baseX - offset, y, nodes)) {
      return { x: baseX - offset, y }
    }
  }

  return { x: baseX, y }
}
