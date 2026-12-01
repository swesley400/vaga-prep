import { app, BrowserWindow } from 'electron'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const PX_PER_MM = 12
const out = fileURLToPath(new URL('./premium-assets.json', import.meta.url))

import { assets } from './premium-art.mjs'

app.whenReady().then(async () => {
  const window = new BrowserWindow({ show: false, webPreferences: { offscreen: true } })
  await window.loadURL('data:text/html,<html><body></body></html>')
  const result = {}
  for (const asset of assets) {
    const scale = asset.width * asset.height > 1500 ? 4 : PX_PER_MM
    const width = Math.round(asset.width * scale)
    const height = Math.max(2, Math.round(asset.height * scale))
    result[asset.name] = await window.webContents.executeJavaScript(`(async () => {
      const image = new Image()
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(${JSON.stringify(asset.svg)})
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = ${width}
      canvas.height = ${height}
      canvas.getContext('2d').drawImage(image, 0, 0, ${width}, ${height})
      return canvas.toDataURL('image/png')
    })()`)
  }
  writeFileSync(out, JSON.stringify(result) + '\n')
  console.log(`${Object.keys(result).length} imagens geradas em ${out}`)
  app.quit()
})
