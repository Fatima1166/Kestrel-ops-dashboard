// Best-effort PDF table extraction. pdfjs is imported lazily so it lands in its
// own chunk and never weighs down the app or the test run.
//
// There is no such thing as a "table" inside a PDF — only positioned text runs.
// We rebuild rows by clustering text items on their y coordinate, then split a
// row into cells where the horizontal gap is large. It reads simple, aligned
// export PDFs well and garbled layouts poorly; the mapping preview lets the user
// correct or abandon it either way.

let pdfjsPromise = null

async function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      const pdfjs = await import('pdfjs-dist/build/pdf.mjs')
      const workerUrl = (await import('pdfjs-dist/build/pdf.worker.mjs?url')).default
      pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
      return pdfjs
    })().catch((e) => {
      pdfjsPromise = null // allow a retry after a failed load
      throw e
    })
  }
  return pdfjsPromise
}

// Group one page's positioned items into a matrix of cell strings.
function itemsToMatrix(items) {
  const rows = []
  const TOL = 3 // px: items this close vertically are the same line
  for (const it of items) {
    const str = String(it.str ?? '')
    if (!str.trim()) continue
    const x = it.transform[4]
    const y = it.transform[5]
    let row = rows.find((r) => Math.abs(r.y - y) <= TOL)
    if (!row) { row = { y, items: [] }; rows.push(row) }
    row.items.push({ x, str })
  }
  rows.sort((a, b) => b.y - a.y) // PDF origin is bottom-left, so higher y is higher up
  return rows.map((r) => splitCells(r.items.sort((a, b) => a.x - b.x)))
}

function splitCells(sortedItems) {
  if (!sortedItems.length) return []
  const GAP = 14 // px of horizontal whitespace that separates two columns
  const cells = []
  let cur = { start: sortedItems[0].x, last: sortedItems[0].x, parts: [sortedItems[0].str] }
  for (let i = 1; i < sortedItems.length; i++) {
    const { x, str } = sortedItems[i]
    if (x - cur.last > GAP) {
      cells.push(cur.parts.join(' ').trim())
      cur = { start: x, last: x, parts: [str] }
    } else {
      cur.parts.push(str)
      cur.last = x + str.length * 4 // rough advance so trailing width feeds the gap test
    }
  }
  cells.push(cur.parts.join(' ').trim())
  return cells
}

const pad = (matrix) => {
  const width = matrix.reduce((m, r) => Math.max(m, r.length), 0)
  return matrix.map((r) => [...r, ...Array(Math.max(0, width - r.length)).fill('')])
}

// file (PDF) -> { headers, rows }, the same shape parseTable() returns.
export async function pdfToTable(file) {
  const pdfjs = await loadPdfjs()
  const data = new Uint8Array(await file.arrayBuffer())
  const doc = await pdfjs.getDocument({ data, isEvalSupported: false }).promise
  const matrix = []
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p)
      const content = await page.getTextContent()
      matrix.push(...itemsToMatrix(content.items))
    }
  } finally {
    await doc.destroy()
  }
  const clean = pad(matrix.filter((r) => r.some((c) => c !== '')))
  if (!clean.length) return { headers: [], rows: [] }
  return { headers: clean[0], rows: clean.slice(1) }
}
