import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'

// Keep these published assets reproducible from the lockfile.
const sources = {
  'leaflet.css': 'leaflet/dist/leaflet.css',
  'leaflet.js': 'leaflet/dist/leaflet.js',
  'leaflet.LICENSE.txt': 'leaflet/LICENSE',
  'fflate.js': 'fflate/umd/index.js',
  'fflate.LICENSE.txt': 'fflate/LICENSE',
  'dm-sans.woff2': '@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2',
  'dm-sans.LICENSE.txt': '@fontsource-variable/dm-sans/LICENSE',
}

await mkdir('vendor', { recursive: true })
for (const [name, path] of Object.entries(sources)) {
  const source = 'node_modules/' + path
  const target = 'vendor/' + name
  if (name === 'leaflet.js') {
    const code = await readFile(source, 'utf8')
    await writeFile(target, code.replace(/\/\/# sourceMappingURL=.*/, ''))
  } else {
    await copyFile(source, target)
  }
}
