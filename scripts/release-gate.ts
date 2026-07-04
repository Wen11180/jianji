import { spawn } from 'node:child_process'

type Gate = {
  name: string
  command: string
  args: string[]
  displayCommand: string
}

const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const electronBuilderCommand = process.platform === 'win32' ? 'electron-builder.cmd' : 'electron-builder'

const gates: Gate[] = [
  { name: 'fixtures', command: npmCommand, args: ['run', 'fixtures'], displayCommand: 'npm run fixtures' },
  { name: 'typecheck', command: npmCommand, args: ['run', 'typecheck'], displayCommand: 'npm run typecheck' },
  { name: 'test', command: npmCommand, args: ['test'], displayCommand: 'npm test' },
  { name: 'build', command: npmCommand, args: ['run', 'build'], displayCommand: 'npm run build' },
  { name: 'test:e2e', command: npmCommand, args: ['run', 'test:e2e'], displayCommand: 'npm run test:e2e' },
  {
    name: 'test:export-regression',
    command: npmCommand,
    args: ['run', 'test:export-regression'],
    displayCommand: 'npm run test:export-regression'
  },
  { name: 'bench', command: npmCommand, args: ['run', 'bench'], displayCommand: 'npm run bench' },
  {
    name: 'package:win',
    command: electronBuilderCommand,
    args: ['--win', '--x64'],
    displayCommand: 'electron-builder --win --x64'
  },
  {
    name: 'release:verify-artifacts',
    command: npmCommand,
    args: ['run', 'release:verify-artifacts'],
    displayCommand: 'npm run release:verify-artifacts'
  },
  {
    name: 'release:smoke-packaged',
    command: npmCommand,
    args: ['run', 'release:smoke-packaged'],
    displayCommand: 'npm run release:smoke-packaged'
  },
  {
    name: 'release:verify-installer',
    command: npmCommand,
    args: ['run', 'release:verify-installer'],
    displayCommand: 'npm run release:verify-installer'
  },
  {
    name: 'release:installer-smoke',
    command: npmCommand,
    args: ['run', 'release:installer-smoke'],
    displayCommand: 'npm run release:installer-smoke'
  },
  {
    name: 'release:manifest',
    command: npmCommand,
    args: ['run', 'release:manifest'],
    displayCommand: 'npm run release:manifest'
  },
  {
    name: 'release:report',
    command: npmCommand,
    args: ['run', 'release:report'],
    displayCommand: 'npm run release:report'
  }
]

async function main(): Promise<void> {
  const args = process.argv.slice(2)

  if (args.includes('--help') || args.includes('-h')) {
    printHelp()
    return
  }

  if (args.some((arg) => arg !== '--dry-run')) {
    printHelp()
    throw new Error(`Unknown argument: ${args.find((arg) => arg !== '--dry-run')}`)
  }

  if (args.includes('--dry-run')) {
    printPlan()
    return
  }

  printPlan()

  for (const gate of gates) {
    console.log(`\n[release:gate] running ${gate.name}: ${formatCommand(gate)}`)
    await runGate(gate)
  }

  console.log(`\n[release:gate] completed ${gates.length} blocking gates.`)
}

function printHelp(): void {
  console.log('Usage: npm run release:gate -- [--dry-run] [--help]')
  console.log('')
  printPlan()
}

function printPlan(): void {
  console.log('[release:gate] blocking gates:')
  gates.forEach((gate, index) => {
    console.log(`${index + 1}. ${gate.name}: ${formatCommand(gate)}`)
  })
}

function formatCommand(gate: Gate): string {
  return gate.displayCommand
}

async function runGate(gate: Gate): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const command = process.platform === 'win32' ? 'cmd.exe' : gate.command
    const args = process.platform === 'win32'
      ? ['/d', '/s', '/c', formatWindowsCommand(gate)]
      : gate.args
    const child = spawn(command, args, { stdio: 'inherit' })

    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) {
        resolve()
        return
      }

      reject(new Error(`Gate failed: ${gate.name} exited with code ${code}`))
    })
  })
}

function formatWindowsCommand(gate: Gate): string {
  return [gate.command, ...gate.args].map(quoteWindowsArg).join(' ')
}

function quoteWindowsArg(value: string): string {
  if (!/[\s"]/u.test(value)) {
    return value
  }

  return `"${value.replace(/"/g, '\\"')}"`
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
