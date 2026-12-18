import { App } from '@modelcontextprotocol/ext-apps'
import { createRoot } from 'remix/component'
import { Ride } from './ride.tsx'

declare const STITCH_CARD_CSS: string
const style = document.createElement('style')
style.textContent = STITCH_CARD_CSS
document.head.appendChild(style)
const host = new App({ name: 'Stitch sample ride', version: '1.1.0' })
const container = document.querySelector('main')!
container.replaceChildren()
const root = createRoot(container)
const example = 'https://stravastitch.com/example'
async function openExample() {
  try {
    return !(await host.openLink({ url: example })).isError
  } catch {
    return false
  }
}
// This viewer has no account actions. Never render model text or follow URLs supplied by a host.
host.ontoolresult = ({ structuredContent: result, isError }) => {
  if (
    !isError &&
    result &&
    typeof result === 'object' &&
    'synthetic' in result &&
    result.synthetic === true &&
    'previewUrl' in result &&
    result.previewUrl === example
  )
    root.render(<Ride openExample={openExample} />)
  else root.render(<p>This view only supports the Stitch sample ride.</p>)
}
host.onteardown = async () => {
  root.dispose()
  return {}
}
root.render(<p>Loading the sample ride…</p>)
void host
  .connect()
  .catch(() => root.render(<p>Try the sample in a browser at stravastitch.com/example.</p>))
