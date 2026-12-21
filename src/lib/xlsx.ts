/** A reader for the first sheet of an .xlsx workbook, which is a zip of XML files. Dates arrive as Excel stores them: days since 1899-12-30. */

async function inflate(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Response(stream).text()
}

/** Reads the files of a zip through its central directory, the list at its end. */
async function unzip(buffer: ArrayBuffer, wanted: (name: string) => boolean): Promise<Map<string, string>> {
  const view = new DataView(buffer)
  let end = buffer.byteLength - 22
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw new Error('This is not an Excel workbook.')
  const files = new Map<string, string>()
  let at = view.getUint32(end + 16, true)
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    const [method, size, nameLength, extra, comment, local] = [view.getUint16(at + 10, true), view.getUint32(at + 20, true), view.getUint16(at + 28, true), view.getUint16(at + 30, true), view.getUint16(at + 32, true), view.getUint32(at + 42, true)]
    const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength))
    if (wanted(name)) {
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true)
      const bytes = new Uint8Array(buffer, start, size)
      files.set(name, method === 0 ? new TextDecoder().decode(bytes) : await inflate(bytes))
    }
    at += 46 + nameLength + extra + comment
  }
  return files
}

const xml = (text: string) => new DOMParser().parseFromString(text, 'application/xml')
/** "AB12" is column 27. */
const columnOf = (ref: string) => [...ref.replace(/\d/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1

export async function readXlsx(buffer: ArrayBuffer): Promise<string[][]> {
  const files = await unzip(buffer, (n) => n === 'xl/sharedStrings.xml' || /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
  const first = [...files.keys()].filter((n) => n.startsWith('xl/worksheets/')).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))[0]
  if (!first) throw new Error('The workbook has no sheet.')
  const textOf = (el: Element) => [...el.getElementsByTagName('t')].map((t) => t.textContent ?? '').join('')
  const shared = files.has('xl/sharedStrings.xml') ? [...xml(files.get('xl/sharedStrings.xml')!).getElementsByTagName('si')].map(textOf) : []
  return [...xml(files.get(first)!).getElementsByTagName('row')]
    .map((row) => {
      const cells: string[] = []
      for (const c of row.getElementsByTagName('c')) {
        const raw = c.getElementsByTagName('v')[0]?.textContent ?? ''
        const type = c.getAttribute('t')
        cells[columnOf(c.getAttribute('r') ?? '')] = (type === 's' ? (shared[Number(raw)] ?? '') : type === 'inlineStr' ? textOf(c) : raw).trim()
      }
      return Array.from(cells, (v) => v ?? '')
    })
    .filter((r) => r.some(Boolean))
}
