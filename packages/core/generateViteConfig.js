import { defineConfig, esmExternalRequirePlugin } from 'vite'

import react from '@vitejs/plugin-react'
import cssInjectedByJsPlugin from 'vite-plugin-css-injected-by-js'
import svgr from 'vite-plugin-svgr' // Svg Support
import dsv from '@rollup/plugin-dsv' // CSV Support
import dns from 'dns' // nodeJS
import fs from 'fs'
import * as path from 'path'
import { fileURLToPath } from 'url'

// Force load dev server on `localhost` vs 127.0.0.1
dns.setDefaultResultOrder('verbatim')

// Get __dirname equivalent in ES modules
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Path to dev template files
const devTemplatePath = path.join(__dirname, 'devTemplate')
const builtWrapperUrl = '/TemplatePackage/contrib/widgets/openVizWrapper/dist/'
const builtWrapperDist = process.env.COVE_WRAPPER_DIST
  ? path.resolve(process.env.COVE_WRAPPER_DIST)
  : path.resolve(__dirname, '../../../TemplatePackage/src/contrib/widgets/openVizWrapper/dist')

// Default editor padding CSS - can be overridden by passing custom CSS to devOptions
// Dashboard overrides this with .cove-visualization.type-dashboard:not(.is-dashboard-editor)
const DEFAULT_PACKAGE_CSS = `
      .cove-visualization:not(.is-editor) {
        padding: 1rem;
      }`

// Read dev template files
const readTemplate = () => {
  const html = fs.readFileSync(path.join(devTemplatePath, 'index.html'), 'utf-8')
  const previewHtml = fs.readFileSync(path.join(devTemplatePath, 'preview.html'), 'utf-8')
  const sidebarCss = fs.readFileSync(path.join(devTemplatePath, 'sidebar.css'), 'utf-8')
  const devJs = fs.readFileSync(path.join(devTemplatePath, 'dev.js'), 'utf-8')
  return { html, previewHtml, sidebarCss, devJs }
}

// Apply shared template replacements (sidebar CSS, dev JS, package CSS)
const applyTemplateReplacements = (template, packageCss, sidebarCss, devJs) => {
  return template
    .replace('/* {{PACKAGE_CSS}} */', packageCss)
    .replace('/* {{SIDEBAR_CSS}} */', sidebarCss)
    .replace('// {{DEV_JS}}', devJs)
}

// Generate dev index.html content by combining template files
const generateDevIndexHtml = (packageCss = DEFAULT_PACKAGE_CSS) => {
  const { html, sidebarCss, devJs } = readTemplate()
  return applyTemplateReplacements(html, packageCss, sidebarCss, devJs)
}

// Generate preview.html content - full CDC Template Package page
// Preview simulates production embedding, so skip the dev-only padding CSS
const generatePreviewIndexHtml = () => {
  const { previewHtml, sidebarCss, devJs } = readTemplate()
  return applyTemplateReplacements(previewHtml, '', sidebarCss, devJs)
}

const getAggregateExamplePackages = (packageRoot, packageNames) => {
  const packagesRoot = path.resolve(packageRoot, '..')
  const packageDirs = packageNames || fs.readdirSync(packagesRoot)

  return packageDirs
    .map(packageName => {
      const examplesDir = path.join(packagesRoot, packageName, 'examples')
      return { packageName, examplesDir }
    })
    .filter(({ examplesDir }) => fs.existsSync(examplesDir))
}

const isPathWithin = (candidatePath, rootPath) =>
  candidatePath === rootPath || candidatePath.startsWith(rootPath + path.sep)

const resolveAggregatedExamplePath = (packageRoot, packageNames, requestPath) => {
  const normalizedPath = requestPath.replace(/^\/examples\/?/, '')
  const [packageName, ...fileParts] = normalizedPath.split('/')
  if (!packageName || fileParts.length === 0) return null

  const examplePackage = getAggregateExamplePackages(packageRoot, packageNames).find(
    candidate => candidate.packageName === packageName
  )
  if (!examplePackage) return null

  const requestedFile = path.resolve(examplePackage.examplesDir, ...fileParts)
  const logicalExamplesRoot = path.resolve(examplePackage.examplesDir)
  if (!isPathWithin(requestedFile, logicalExamplesRoot)) return null

  try {
    return fs.realpathSync(requestedFile)
  } catch {
    return null
  }
}

// Vite plugin to serve /__examples endpoint
const examplesApiPlugin = ({ aggregatePackages } = {}) => ({
  name: 'cove-examples-api',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (req.url === '/__examples') {
        // Get the package root (where vite.config.js is)
        const packageRoot = server.config.root || process.cwd()

        try {
          const files = aggregatePackages
            ? getAggregateExamplePackages(packageRoot, aggregatePackages).flatMap(({ packageName, examplesDir }) =>
                listJsonFiles(examplesDir, examplesDir).map(file => `${packageName}/${file}`)
              )
            : listJsonFiles(path.join(packageRoot, 'examples'), path.join(packageRoot, 'examples'))
          res.setHeader('Content-Type', 'application/json')
          res.setHeader('Access-Control-Allow-Origin', '*')
          res.end(JSON.stringify(files))
        } catch (err) {
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify([]))
        }
        return
      }

      if (aggregatePackages && req.url?.startsWith('/examples/')) {
        const packageRoot = server.config.root || process.cwd()
        const url = new URL(req.url, 'http://localhost')
        const filePath = resolveAggregatedExamplePath(packageRoot, aggregatePackages, url.pathname)

        if (filePath) {
          res.setHeader('Access-Control-Allow-Origin', '*')
          if (filePath.endsWith('.json')) res.setHeader('Content-Type', 'application/json')
          fs.createReadStream(filePath).pipe(res)
          return
        }
      }

      next()
    })
  }
})

// Serve webpack's production output at its compiled publicPath. Keeping the
// files on the package dev server's origin lets ?bundle=production use real lazy chunks.
const builtWrapperPlugin = () => ({
  name: 'cove-built-wrapper',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (!req.url || !['GET', 'HEAD'].includes(req.method)) return next()
      const pathname = new URL(req.url, 'http://localhost').pathname
      if (!pathname.startsWith(builtWrapperUrl)) return next()

      let relativePath
      let filePath
      let distRoot
      try {
        relativePath = decodeURIComponent(pathname.slice(builtWrapperUrl.length))
        distRoot = fs.realpathSync(builtWrapperDist)
        filePath = fs.realpathSync(path.resolve(builtWrapperDist, relativePath))
      } catch {
        // A missing build, missing asset, or malformed path all produce a useful 404.
      }
      if (!filePath || !isPathWithin(filePath, distRoot) || !fs.statSync(filePath).isFile()) {
        res.statusCode = 404
        res.end(`Built wrapper asset not found: ${relativePath}. Run the full build pipeline first.`)
        return
      }

      const contentType = {
        '.js': 'text/javascript',
        '.css': 'text/css',
        '.html': 'text/html',
        '.svg': 'image/svg+xml',
        '.json': 'application/json'
      }[path.extname(filePath)] || 'application/octet-stream'
      res.setHeader('Content-Type', contentType)
      res.setHeader('Cache-Control', 'no-store')
      if (req.method === 'HEAD') return res.end()
      fs.createReadStream(filePath).pipe(res)
    })
  }
})

function isTraversableDirectory(entry, fullPath) {
  if (entry.isDirectory()) return true
  if (!entry.isSymbolicLink()) return false

  try {
    return fs.statSync(fullPath).isDirectory()
  } catch {
    return false
  }
}

// Recursively list JSON files in a directory
function listJsonFiles(dir, baseDir, ancestorRealPaths = new Set()) {
  const files = []
  if (!fs.existsSync(dir)) return files

  let realDir
  try {
    realDir = fs.realpathSync(dir)
  } catch {
    return files
  }

  // Prevent cycles when a symlink points back to an ancestor directory.
  if (ancestorRealPaths.has(realDir)) return files

  const nextAncestorRealPaths = new Set(ancestorRealPaths)
  nextAncestorRealPaths.add(realDir)

  const entries = fs.readdirSync(dir, { withFileTypes: true })
  for (const entry of entries) {
    if (entry.name === '__data__') continue

    const fullPath = path.join(dir, entry.name)
    if (isTraversableDirectory(entry, fullPath)) {
      files.push(...listJsonFiles(fullPath, baseDir, nextAncestorRealPaths))
    } else if (entry.name.endsWith('.json')) {
      // Get relative path from examples dir
      files.push(path.relative(baseDir, fullPath))
    }
  }

  return files.sort()
}

// Vite plugin to transform index.html for development
// Uses transformIndexHtml so React plugin can still inject its preamble
// Checks ?preview=true to serve the full CDC Template Package page instead
const coveDevIndexPlugin = css => ({
  name: 'cove-dev-index',
  transformIndexHtml: {
    order: 'pre',
    handler(html, ctx) {
      // Check if preview mode is requested via URL parameter
      const url = new URL(ctx.originalUrl, 'http://localhost')
      if (url.searchParams.get('preview') === 'true') {
        return generatePreviewIndexHtml()
      }
      return generateDevIndexHtml(css)
    }
  }
})

// DEV NOTE: Modifications made to this file will not be hot-loaded through HMR for component.
// - Active dev servers ('lerna run start') must be restarted in order to view the changed settings.
const generateViteConfig = (componentName, configOptions = {}, reactOptions = {}, devOptions = {}) => {
  const { css: devCss, aggregateExamples } = devOptions
  let configOptionsDefault = {
    define: {
      __COVE_PACKAGE_NAME__: JSON.stringify(componentName)
    },
    css: {
      preprocessorOptions: {
        scss: {
          // Suppress legacy JS API warnings from Vite's internal Sass usage
          quietDeps: true,
          silenceDeprecations: ['legacy-js-api', 'import']
        }
      }
    },
    server: {
      port: 8080,
      headers: {
        'Access-Control-Allow-Origin': '*'
      }
    },
    optimizeDeps: {
      entries: ['src/index.{js,jsx,ts,tsx}']
    },
    build: {
      minify: true, // toggle this line for debugging
      commonjsOptions: {
        include: [/@cdc\/core/, /node_modules/]
      },
      sourcemap: false,
      lib: {
        entry: `src/${componentName}`,
        formats: ['es'],
        fileName: format => `${componentName.toLowerCase()}.js`
      },
      rollupOptions: {
        plugins: [esmExternalRequirePlugin({ external: ['react', 'react-dom', '@cdc/core/helpers/html2canvas.js'] })],
        output: {
          chunkFileNames: `${componentName.toLowerCase()}-[hash].[format].js`,
          globals: {
            react: 'React',
            'react-dom': 'ReactDOM'
          }
        }
      }
    },
    plugins: [
      examplesApiPlugin({ aggregatePackages: aggregateExamples }),
      builtWrapperPlugin(),
      coveDevIndexPlugin(devCss),
      react(reactOptions),
      svgr({
        svgrOptions: {
          exportType: 'default',
          ref: true,
          svgo: false,
          titleProp: true
        },
        include: '**/*.svg'
      }),
      cssInjectedByJsPlugin(),
      dsv()
    ],
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: path.resolve(__dirname, 'testing-setup.js')
    },
    ...configOptions
  }

  return defineConfig({
    ...configOptionsDefault,
    ...configOptions
  })
}

export default generateViteConfig
