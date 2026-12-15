// Run after rebuilding the resource catalogue. The renderer can't inspect the
// contents of cross-origin PDF frames. Keep only missing counts, landscape
// ratios for fitting slides and any JPEGs incorrectly named .pdf.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'

const { items } = JSON.parse(readFileSync('src/shared/resources.json', 'utf8'))
const counts = {}
const landscape = {}
const images = []
for (const resource of items) {
  for (const [index, part] of (resource.parts ?? []).entries()) {
    if (part.format !== 'pdf') continue
    const id = resource.id + '/' + index
    const data = new Uint8Array(readFileSync(join('ClinicalResources', part.file)))
    if (data[0] === 0xff && data[1] === 0xd8) {
      images.push(id)
      continue
    }
    const task = getDocument({ data, verbosity: 0 })
    try {
      const pdf = await task.promise
      if (pdf.numPages !== (resource.pages ?? 1)) counts[id] = pdf.numPages
      const { width, height } = (await pdf.getPage(1)).getViewport({ scale: 1 })
      if (width > height && pdf.numPages > 1) landscape[id] = Number((width / height).toFixed(4))
    } finally {
      await task.destroy()
    }
  }
}
writeFileSync('src/renderer/src/lib/libraryPages.json', JSON.stringify({ counts, landscape, images }, null, 2) + '\n')
