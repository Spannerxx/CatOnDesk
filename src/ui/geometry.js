export function place(position, width, height) {
  return { x: Math.round(Math.max(0, width - 164) * position.x), y: Math.round(Math.max(0, height - 228) * position.y) }
}
export function drop(x, y, width, height) {
  const maxX = Math.max(0, width - 164), maxY = Math.max(0, height - 228)
  x = Math.min(maxX, Math.max(0, x)); y = Math.min(maxY, Math.max(0, y))
  const dock = x < 24 ? 'left' : maxX - x < 24 ? 'right' : y < 24 ? 'top' : maxY - y < 24 ? 'bottom' : null
  return { position: { x: maxX ? x / maxX : 0, y: maxY ? y / maxY : 0 }, dock }
}
