export function place(position, width, height, dock = null) {
  const x = dock === 'left' ? 0 : dock === 'right' ? 1 : position.x
  const y = dock === 'top' ? 0 : dock === 'bottom' ? 1 : position.y
  return { x: Math.round(Math.max(0, width - 164) * x), y: Math.round(Math.max(0, height - 228) * y) }
}
// Rank fitted bounds in DIP (or CSS pixels). Drag direction breaks corner ties.
export function dockCandidates(bounds, area, threshold, {dx=0, dy=0} = {}) {
  const x = bounds.x - area.x, y = bounds.y - area.y
  return [
    ['left', x, -dx], ['right', area.width - bounds.width - x, dx],
    ['top', y, -dy], ['bottom', area.height - bounds.height - y, dy]
  ].filter(([,distance]) => distance < threshold)
    .sort((a,b) => a[1]-b[1] || b[2]-a[2])
    .map(([edge]) => edge)
}
export function drop(x, y, width, height, motion) {
  const maxX = Math.max(0, width - 164), maxY = Math.max(0, height - 228)
  x = Math.min(maxX, Math.max(0, x)); y = Math.min(maxY, Math.max(0, y))
  const [dock = null] = dockCandidates({x,y,width:164,height:228}, {x:0,y:0,width,height}, 24, motion)
  return { position: { x: maxX ? x / maxX : 0, y: maxY ? y / maxY : 0 }, dock }
}

// Anchor the smaller viewport to the edge, centered along the original window.
export function dockViewport(edge, bounds, area) {
  const side = edge === 'left' || edge === 'right'
  const width = side ? 86 : edge === 'top' ? 100 : 132
  const height = side ? 118 : edge === 'top' ? 108 : 64
  const x = side ? area.x + (edge === 'left' ? 0 : area.width - width) : bounds.x + Math.round((bounds.width - width)/2)
  const y = side ? bounds.y + Math.round((bounds.height - height)/2) : area.y + (edge === 'top' ? 0 : area.height - height)
  return {x, y, width, height}
}
