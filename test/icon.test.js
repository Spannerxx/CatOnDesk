import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

test('plugin icon and DSH sidebar reuse the approved transparent sitting cat', async () => {
  const root = new URL('../', import.meta.url)
  const [asset, svg, client, source] = await Promise.all([
    readFile(new URL('desktop/tray-iconTemplate@3x.png', root)),
    ...['icon.svg','client.js','src/ui/client.js'].map(path => readFile(new URL(path, root), 'utf8'))
  ])
  const data = 'data:image/png;base64,' + asset.toString('base64')
  assert.ok(svg.includes('href="' + data + '"'))
  assert.ok(client.includes(JSON.stringify(data)))
  assert.match(source, /backgroundColor: 'currentColor', maskImage: mask/)
  assert.match(svg, /prefers-color-scheme: dark/)
  assert.doesNotMatch(svg, /#6FBFAD|#F2A7A7/)
})
