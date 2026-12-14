import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
const folder = 'dist'
const html = await readFile(join(folder, 'index.html'), 'utf8')
const license = await readFile('node_modules/three/LICENSE', 'utf8')
const asset = async (regex) => {
  const path = html.match(regex)?.[1]
  if (!path) throw Error('Missing Vite asset ' + regex)
  return readFile(join(folder, path))
}
const js = await asset(/src="([^"]+\.js)"/)
const css = await asset(/href="([^"]+\.css)"/)
const svg = await asset(/href="([^"]+\.svg)"/)
const result = html
  .replace(
    /(?:\.?)\/approach.mp4/,
    'data:video/mp4;base64,' + (await readFile(join(folder, 'approach.mp4'))).toString('base64'),
  )
  .replace(
    /(?:\.?)\/approach.jpg/,
    'data:image/jpeg;base64,' + (await readFile(join(folder, 'approach.jpg'))).toString('base64'),
  )
  .replace(
    /<script type="module"[^>]*><\/script>/,
    () =>
      '<script type="module">\n/*! ' +
      license +
      ' */\n' +
      js.toString().replaceAll('</script', '<\\/script') +
      '\n</script>',
  )
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + css + '</style>')
  .replace(/href="[^"]+\.svg"/g, () => 'href="data:image/svg+xml;base64,' + svg.toString('base64') + '"')
if (/(?:src|href)="\.\//.test(result)) throw Error('Local files are still referenced')
await mkdir('release', { recursive: true })
await writeFile('dist/THREE-LICENSE.txt', license)
await writeFile('release/Shiganshina.html', result)
