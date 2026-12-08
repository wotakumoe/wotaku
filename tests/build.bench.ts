import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from 'vitest'

const root = resolve(import.meta.dirname, '..')
const output = resolve(root, 'node_modules/.bench/production')
const runs = Number(process.env.BENCH_RUNS || 3)
const results: { seconds: number; maxRSSMiB: number; status: number }[] = []

test('fresh-process production build', async ({ bench }) => {
  mkdirSync(output, { recursive: true })
  const benchmark = await bench(
    'client + SSR + prerendered routes',
    { writeResult: 'node_modules/.bench/production/vitest.json' },
    () => {
      const runOutput = resolve(output, `run-${results.length}`)
      const result = spawnSync(process.execPath, ['tools/benchmark-build.mjs'], {
        cwd: root,
        env: { ...process.env, BENCH_RUNS: '1', BENCH_OUTPUT: runOutput },
        encoding: 'utf8'
      })
      if (result.status !== 0) {
        throw new Error(result.stdout + result.stderr)
      }
      const [measurement] = JSON.parse(
        readFileSync(resolve(runOutput, 'results.json'), 'utf8')
      )
      results.push(measurement)
      expect(measurement.status).toBe(0)
    }
  ).run({ iterations: runs, time: 1, warmup: false })
  // Tinybench probes the function before the measured iterations.
  const samples = results.slice(-benchmark.latency.samplesCount)
  writeFileSync(resolve(output, 'samples.json'), JSON.stringify(samples, null, 2))
  const median = (values: number[]) =>
    values.sort((a, b) => a - b)[Math.floor(values.length / 2)]
  console.log(
    JSON.stringify({
      builds: samples.length,
      medianSeconds: median(samples.map((result) => result.seconds)),
      medianRSSMiB: median(samples.map((result) => result.maxRSSMiB))
    })
  )
})
