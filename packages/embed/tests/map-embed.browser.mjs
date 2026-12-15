import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import react from '@vitejs/plugin-react'
import svgr from 'vite-plugin-svgr'

const repo = fileURLToPath(new URL('../../../', import.meta.url))
const fixture = '/packages/embed/tests/fixtures/map-wrapper.tsx'
const pageEntry = '/packages/embed/src/embed-page/index.tsx'
const helper = '/packages/core/helpers/embed/embedHelper.js'

const server = await createServer({
  root: repo,
  configFile: false,
  plugins: [react(), svgr({ include: '**/*.svg', exclude: '**/logo2.svg', svgrOptions: { exportType: 'default' } })],
  server: { host: 'localhost', port: 8080, strictPort: true },
  optimizeDeps: { entries: [fixture.slice(1), pageEntry.slice(1), helper.slice(1)] }
})

let browser
try {
  await server.listen()
  browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 } })
  const pageErrors = []
  page.on('pageerror', error => pageErrors.push(error))
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.hostname !== 'localhost') return route.abort()
    if (url.pathname === '/host') {
      return route.fulfill({
        contentType: 'text/html',
        body: await server.transformIndexHtml(
          url.pathname,
          `<!doctype html><html><body><main><div data-cove-embed data-config-url="/map-config.json"></div></main><script type="module" src="${helper}"></script></body></html>`
        )
      })
    }
    if (url.pathname === '/' && url.searchParams.has('configUrl')) {
      return route.fulfill({
        contentType: 'text/html',
        body: await server.transformIndexHtml(
          url.pathname,
          `<!doctype html><html><body><div id="cove-embed-root"></div><script type="module" src="${fixture}"></script><script type="module" src="${pageEntry}"></script></body></html>`
        )
      })
    }
    if (url.pathname === '/map-config.json') {
      return route.fulfill({
        json: {
          type: 'map',
          general: { type: 'data', geoType: 'us', title: 'State rates', showTitle: true },
          columns: {
            geo: { name: 'State', label: 'State', tooltip: true },
            primary: { name: 'Rate', label: 'Rate', tooltip: true }
          },
          data: [
            { State: 'Alabama', Year: '2019', Rate: 15 },
            { State: 'Alabama', Year: '2020', Rate: 42 }
          ],
          filters: [
            {
              id: 1,
              filterStyle: 'dropdown',
              columnName: 'Year',
              label: 'Year',
              defaultValue: '2019',
              active: '2019',
              values: ['2019', '2020'],
              showDropdown: true
            }
          ]
        }
      })
    }
    return route.continue()
  })

  await page.goto('http://localhost:8080/host')
  const iframe = page.getByTitle('CDC Data Visualization')
  const frame = page.frameLocator('iframe[data-cove-embed]')
  const year = frame.getByRole('combobox', { name: 'Filter by Year' })
  const alabama = frame.locator('g[data-name="Alabama"] > g.geo-group')
  await year.waitFor().catch(error => {
    throw new Error('The partner iframe did not render the map filter', { cause: pageErrors[0] || error })
  })
  assert.equal(await iframe.count(), 1)
  await page.waitForFunction(() => {
    const frame = document.querySelector('iframe[data-cove-embed]')
    const map = frame?.contentDocument?.querySelector('.map-container')
    return map && frame.style.height !== '' && frame.clientHeight >= map.getBoundingClientRect().bottom
  })
  assert.match(await alabama.getAttribute('data-tooltip-html'), /15/)
  await year.selectOption('2020')
  await alabama.filter({ visible: true }).waitFor()
  await frame.locator('g[data-name="Alabama"] > g.geo-group[data-tooltip-html*="42"]').waitFor()
  const desktopHeight = await iframe.evaluate(element => element.style.height)
  await page.setViewportSize({ width: 430, height: 900 })
  await page.waitForFunction(height => {
    const frame = document.querySelector('iframe[data-cove-embed]')
    const map = frame?.contentDocument?.querySelector('.map-container')
    return (
      map &&
      frame.clientWidth < 430 &&
      frame.style.height !== height &&
      frame.clientHeight >= map.getBoundingClientRect().bottom
    )
  }, desktopHeight)
  assert.deepEqual(pageErrors, [])
  process.stdout.write('Partner embed map passed\n')
} finally {
  await browser?.close()
  await server.close()
}
