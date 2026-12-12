import { readFile, writeFile } from 'node:fs/promises'

// Bundle runtime dependency notices with the distributable static app.
const pkg = JSON.parse(await readFile('package.json', 'utf8'))
const notices = await Promise.all(
  [...Object.keys(pkg.dependencies), 'scheduler'].map(async (name) => {
    const license = await readFile('node_modules/' + name + '/LICENSE', 'utf8')
    return name + '\n' + '='.repeat(name.length) + '\n\n' + license
  }),
)
await writeFile('dist/THIRD_PARTY.txt', notices.join('\n\n'))
