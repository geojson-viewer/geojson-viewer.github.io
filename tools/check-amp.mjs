import validator from 'amphtml-validator'
import { readFile, readdir } from 'node:fs/promises'

const amp = await validator.getInstance(process.env.AMP_VALIDATOR || undefined)
const pages = ['amp/index.html', ...(await readdir('dist'))
  .filter(dir => /^[a-z]{2}$/.test(dir)).map(dir => dir + '/amp/index.html')]
for (const path of pages) {
  const result = amp.validateString(await readFile('dist/' + path, 'utf8'))
  if (result.status !== 'PASS') {
    for (const issue of result.errors) console.error(path, issue.line, issue.message)
    process.exitCode = 1
  }
}
console.log('Checked ' + pages.length + ' AMP pages')
