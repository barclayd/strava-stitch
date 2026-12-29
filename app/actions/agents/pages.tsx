import { SampleRide } from './public/sample-ride.tsx'
import type { Handle } from 'remix/component'
import { routes } from '../../routes.ts'
import type { PageSeo } from '../../seo.ts'
import { Shell } from '../../ui/shell.tsx'
import { endpoint, service } from './guide.ts'
import { FileMerger } from './public/gpx-files.tsx'
import { sampleLimit } from '../stitches/merge.ts'
import { mcpPath } from '../../data/oauth.ts'
import { publicOrigin } from '../../seo.ts'

const accountEndpoint = publicOrigin + mcpPath

type Props = { csrf: string; seo: PageSeo; firstname?: string }
export function AgentsPage(handle: Handle<Props>) {
  return () => (
    <Shell {...handle.props} analyticsPage="agents" clientFeatures="agents">
      <main id="main" class="guide-page agent-page">
        <nav class="breadcrumbs" aria-label="Breadcrumb">
          <a data-rmx-document href="/">
            Stitch
          </a>
          <span aria-hidden="true">/</span>
          <span>AI assistants</span>
        </nav>
        <div class="agent-intro">
          <header>
            <h1>
              One ride.
              <br />
              Two recordings?
            </h1>
            <p class="guide-deck">
              Ask your assistant how to merge Strava activities. Stitch checks which steps fit your
              situation. You choose the recordings and approve any upload yourself, right on your
              phone.
            </p>
            <div class="agent-actions">
              <a
                data-rmx-document
                class="button button-dark"
                href={routes.home.href()}
                data-funnel="stitch_click"
                data-funnel-placement="agents"
              >
                {handle.props.firstname ? 'Your Activities' : 'Open Stitch'} →
              </a>
              <a data-rmx-document class="inline-link" href={routes.files.href()}>
                Merge GPX files locally
              </a>
            </div>
          </header>
          <SampleRide />
        </div>
        <section class="agent-section" aria-labelledby="agent-setup">
          <div>
            <h2 id="agent-setup">Connect your assistant</h2>
            <p>
              Use Stitch’s free, read-only MCP server to check compatibility, calculate a gap,
              choose an export, troubleshoot an upload or try a sample ride. No API key or Strava
              sign-in is needed here.
            </p>
            <code class="agent-endpoint">{endpoint}</code>
            <p>
              Once connected, try “Show me a sample ride split in two” or “Can I combine a Run and a
              Trail Run?”
            </p>
            <p>
              Keep files, GPS, activity links and passwords out of chat. These tools can’t access
              your account, delete originals or upload to Strava.
            </p>
          </div>
          <div class="agent-platforms">
            <details>
              <summary>Claude</summary>
              <p>
                In Claude, open Connectors and choose Add custom connector. Name it Stitch and paste
                the server URL. Your workspace owner may need to enable it.
              </p>
              <p>In Claude Code, run</p>
              <code>claude mcp add --transport http stitch {endpoint}</code>
              <a
                class="inline-link"
                href="https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors-using-remote-mcp"
              >
                Claude connector guide ↗
              </a>
            </details>
            <details>
              <summary>Codex</summary>
              <p>
                In the Codex CLI, add Stitch as a remote server. Check it appears with{' '}
                <strong>codex mcp list</strong>, then start a new session.
              </p>
              <code>codex mcp add stitch --url {endpoint}</code>
              <a class="inline-link" href="https://developers.openai.com/codex/mcp/">
                Codex MCP guide ↗
              </a>
            </details>
            <details>
              <summary>ChatGPT</summary>
              <p>
                Where your plan and workspace allow it, open Plugins, choose + and Add custom MCP
                server. Use the name Stitch, enter the server URL and choose no authentication.
                Review the tools before creating the plugin.
              </p>
              <a
                class="inline-link"
                href="https://developers.openai.com/plugins/deploy/connect-chatgpt"
              >
                ChatGPT setup guide ↗
              </a>
            </details>
            <details>
              <summary>Gemini</summary>
              <p>
                For eligible US personal accounts, open Connected Apps on the web. Under Custom
                apps, add the server URL and review the tools. Availability varies by region. If you
                use Gemini CLI, add this entry to your settings.
              </p>
              <code>
                {JSON.stringify({ mcpServers: { stitch: { httpUrl: endpoint } } }, null, 2)}
              </code>
              <a class="inline-link" href="https://support.google.com/gemini/answer/17209137?hl=en">
                Gemini custom apps guide ↗
              </a>
            </details>
            <p>
              Can’t add a server?{' '}
              <a class="inline-link" data-rmx-document href={routes.guide.href()}>
                Follow the phone guide
              </a>{' '}
              or{' '}
              <a
                class="inline-link"
                data-rmx-document
                href={routes.demo.href()}
                data-funnel="example_click"
                data-funnel-placement="agents"
              >
                try a sample ride
              </a>
              .
            </p>
          </div>
        </section>
        <section class="agent-section" aria-labelledby="agent-account">
          <div>
            <h2 id="agent-account">Let it prepare your stitch</h2>
            <p>
              Optional. Add a second connector and approve it on Stitch. Your assistant can then
              preview a stitch from your own activities. It can’t upload, edit or delete anything on
              Strava.
            </p>
            <code class="agent-endpoint">{accountEndpoint}</code>
            <p>
              Removing your Stitch connection disconnects every assistant.{' '}
              <a class="inline-link" href={routes.privacy.href() + '#assistants'}>
                What it can see
              </a>
            </p>
          </div>
          <ol class="agent-steps">
            <li>
              Add the server as a custom connector, or in Claude Code run
              <code>claude mcp add --transport http stitch-account {accountEndpoint}</code>
            </li>
            <li>
              Your assistant opens Stitch in your browser. Connect Strava if asked, then allow it.
            </li>
            <li>
              Ask it to merge your split ride. It can find the activities with the Strava connector,
              or you can paste their links.
            </li>
            <li>
              Open the review link yourself. Check the joins, keep the backup, delete the originals
              in Strava and confirm the upload.
            </li>
          </ol>
        </section>
        <section class="agent-section" aria-labelledby="agent-api">
          <div>
            <h2 id="agent-api">Build with Stitch</h2>
            <p>
              Use the public API for the same guidance without MCP. Use a category, a count or a
              relative time. No tool needs a recording. Each returns links you can open on any
              device.
            </p>
          </div>
          <div class="agent-resources">
            <a href={service.plan.href() + '?scenario=running'}>
              Plan a split run <span>JSON ↗</span>
            </a>
            <a href={service.sample.href()}>
              Preview two sample rides <span>JSON ↗</span>
            </a>
            <a href={service.requirements.href()}>
              Sports and merge limits <span>JSON ↗</span>
            </a>
            <a data-rmx-document href={routes.compareGuide.href()}>
              Compare merge methods <span>Guide ↗</span>
            </a>
            <a href={service.openapi.href()}>
              API reference <span>OpenAPI 3.1 ↗</span>
            </a>
            <a href={service.skill.href()}>
              Activity merging skill <span>Markdown ↗</span>
            </a>
            <a href="https://github.com/barclayd/strava-stitch/blob/main/docs/agents.md#local-gpx-server">
              Local GPX server <span>Setup ↗</span>
            </a>
            <a data-rmx-document download="stitch-plugin.zip" href={service.plugin.href()}>
              Download the plugin <span>ZIP ↓</span>
            </a>
            <a href="https://github.com/barclayd/strava-stitch/tree/main/agents/stitch">
              Inspect the plugin <span>GitHub ↗</span>
            </a>
          </div>
        </section>
      </main>
    </Shell>
  )
}
export function FilesPage(handle: Handle<Props>) {
  return () => (
    <Shell {...handle.props} analyticsPage="files" clientFeatures="files">
      <main id="main" class="guide-page agent-page">
        <nav class="breadcrumbs" aria-label="Breadcrumb">
          <a data-rmx-document href="/">
            Stitch
          </a>
          <span aria-hidden="true">/</span>
          <span>Merge GPX files</span>
        </nav>
        <div class="agent-intro">
          <header>
            <h1>Merge GPX files on your device</h1>
            <p class="guide-deck">
              Join two to eight consecutive recordings of the same sport for free. Your browser
              creates one GPX file. Nothing from your files is sent to Stitch or an assistant.
            </p>
            <p>
              Already on Strava?{' '}
              <a class="inline-link" data-rmx-document href="/">
                Merge from your account
              </a>
              .
            </p>
          </header>
          <FileMerger />
        </div>
        <section class="agent-section" aria-labelledby="gpx-limits">
          <h2 id="gpx-limits">What stays in the file?</h2>
          <div>
            <p>
              Stitch keeps track segments, coordinates, timestamps and available elevation. Gaps
              stay unconnected. Distance here is estimated from recorded GPS points. Sensor
              extensions, waypoints, names and descriptions are left out. Keep the originals.
            </p>
            <p>
              Choose one timed track per file, up to 24 MB and {sampleLimit} points in total. Every
              segment needs at least two points. Overlapping times and planned routes without
              timestamps won’t work.
            </p>
            <p>
              Your download contains location data. Check who can see it before sharing.{' '}
              <a class="inline-link" href={routes.privacy.href()}>
                Privacy and your data
              </a>
            </p>
          </div>
        </section>
      </main>
    </Shell>
  )
}
