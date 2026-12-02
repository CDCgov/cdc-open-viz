import { readFileSync, writeFileSync } from 'node:fs'

const topologyPath = new URL('../packages/map/src/components/WorldMap/data/world-topo.json', import.meta.url)
const boundaryIndexPath = new URL('../packages/map/src/data/world-boundaries.json', import.meta.url)
const { objects } = JSON.parse(readFileSync(topologyPath, 'utf8'))
const { geometries } = objects.countries ?? objects.Cove_World_Map_2026_corr ?? Object.values(objects)[0]

const boundaries = geometries.map(({ properties }) => {
  const legacy = properties.iso && properties.name
  const name = legacy ? properties.name : properties.SHORT_FORM || properties.name
  const code = legacy ? properties.iso : properties.GENC_3A_CO || properties.iso
  return [code || name, name]
})

boundaries.sort(([left], [right]) => left.localeCompare(right, 'en'))
writeFileSync(boundaryIndexPath, JSON.stringify(Object.fromEntries(boundaries), null, 2) + '\n')
