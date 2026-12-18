import { createRequire } from 'node:module'

// Keep the worker and CLI on the same Playwright even when several are installed.
const require = createRequire(import.meta.url)
export const { test, expect } = require(process.env.GEOJSON_RUNNER || '@playwright/test')
