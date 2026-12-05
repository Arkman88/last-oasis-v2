import sectorA from '../../content/maps/sector-a.json'
import underground from '../../content/maps/underground.json'

const maps = { 'sector-a': sectorA, 'underground-demo': underground }
const mapId = new URLSearchParams(window.location.search).get('map')

export const selectedMap = mapId === 'underground-demo' ? maps['underground-demo'] : maps['sector-a']
