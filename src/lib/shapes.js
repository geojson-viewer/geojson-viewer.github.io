import { combine, parseDbf, parseShp } from 'shpjs'

// Supply only the chosen in-memory files. Never resolve paths or URLs in the archive.
export function shapes({ shp, dbf, prj, cpg }) {
  const header = new DataView(shp.buffer, shp.byteOffset, shp.byteLength)
  if (header.getUint32(0) !== 9994 || header.getUint32(24) * 2 !== shp.byteLength) throw Error()
  if (dbf) {
    const table = new DataView(dbf.buffer, dbf.byteOffset, dbf.byteLength)
    const start = table.getUint16(8, true)
    const size = table.getUint16(10, true)
    if (!size || start < 33 || start + table.getUint32(4, true) * size > dbf.byteLength) throw Error()
  }
  return combine([parseShp(shp, prj), dbf && parseDbf(dbf, cpg)])
}
