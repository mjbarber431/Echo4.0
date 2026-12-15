import { execFileSync } from 'node:child_process'
import { accessSync, constants, existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

// For development only. Release builds always run SwiftPM for both helpers.
function isCurrent(dir, binary) {
  try {
    accessSync(binary, constants.X_OK)
    const built = statSync(binary)
    if (!built.isFile() || !built.size) return false

    const inputs = ['Package.swift', 'Sources']
    if (existsSync(join(dir, 'Package.resolved'))) inputs.push('Package.resolved')
    // Include directory timestamps for deletions and follow shared Swift source symlinks.
    for (const file of readdirSync(join(dir, 'Sources'), { recursive: true })) {
      inputs.push(join('Sources', file))
    }
    return inputs.every((file) => statSync(join(dir, file)).mtimeMs <= built.mtimeMs)
  } catch {
    return false
  }
}

for (const [name, helper] of [['transcriber', 'EchoTranscriber'], ['pointer', 'EchoPointer']]) {
  const dir = join('native', name)
  if (isCurrent(dir, join(dir, 'dist', helper))) {
    console.log(`Using existing ${helper}`)
  } else {
    console.log(`Building ${helper} with SwiftPM…`)
    execFileSync('npm', ['run', `build:${name}`], { stdio: 'inherit' })
  }
}
