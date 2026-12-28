import { checks, publicToolNames } from './checks.ts'
import { z } from 'zod'
import { publicOrigin, publicPages } from '../../seo.ts'
import {
  service,
  version,
  planDescription,
  sampleDescription,
  planOutput,
  sampleOutput,
  planInput,
  topics,
  limits,
  steps,
  privacy,
  docs,
  site,
  endpoint,
  prompts,
} from './guide.ts'

export const registry = {
  $schema: 'https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json',
  name: 'com.stravastitch/merge-activities-and-gpx',
  title: 'Stitch · Activity and GPX merge guide',
  version,
  description:
    'Plan a Strava activity merge or a local GPX merge. Check gaps and try a sample ride. Read-only.',
  websiteUrl: docs,
  repository: { url: 'https://github.com/barclayd/strava-stitch', source: 'github' },
  remotes: [{ type: 'streamable-http', url: endpoint }],
}

export const manifest = {
  entries: [
    {
      identifier: 'urn:air:stravastitch.com:server:stitch',
      displayName: registry.title,
      type: 'application/mcp-server-card+json',
      url: publicOrigin + service.registry.href(),
      description: registry.description,
      capabilities: publicToolNames,
      representativeQueries: prompts,
    },
    {
      identifier: 'urn:air:stravastitch.com:skill:merge-activities',
      displayName: 'Merge activities with Stitch',
      type: 'application/agent-skills+md',
      url: publicOrigin + service.skill.href(),
      description: 'Guide a split activity merge, flag overlaps and keep device files local.',
      representativeQueries: [prompts[0], prompts[2]],
    },
    {
      identifier: 'urn:air:stravastitch.com:plugin:stitch',
      displayName: 'Stitch activity merging plugin',
      type: 'application/agent-plugins+zip',
      url: publicOrigin + service.plugin.href(),
      description: 'Install the Stitch merge skill and the public read-only MCP server together.',
      representativeQueries: [
        'Help me merge two runs on Strava using an assistant',
        'Add a GPX merging guide to my assistant',
      ],
    },
  ],
}
export const catalog = {
  linkset: [
    {
      anchor: publicOrigin + service.capabilities.href(),
      'service-desc': [
        { href: publicOrigin + service.openapi.href(), type: 'application/vnd.oai.openapi+json' },
      ],
      'service-doc': [{ href: docs, type: 'text/html' }],
      'service-meta': [{ href: publicOrigin + service.registry.href(), type: 'application/json' }],
      'privacy-policy': [{ href: publicOrigin + publicPages.privacy.path }],
    },
  ],
}
export const links =
  '<' +
  service.catalog.href() +
  '>; rel="api-catalog"; type="application/linkset+json", <' +
  service.openapi.href() +
  '>; rel="service-desc"; type="application/vnd.oai.openapi+json", <' +
  publicPages.agents.path +
  '>; rel="service-doc"'
const skillName = 'merge-activities'
const skillDescription =
  'Help someone combine split Strava runs, rides, swims or consecutive GPX files privately with Stitch. Check for overlaps, explain gaps and direct the athlete to review the merge.'
export function skill() {
  return [
    '---',
    'name: ' + skillName,
    'description: ' + skillDescription,
    '---',
    '',
    '# Merge split activities with Stitch',
    '',
    privacy,
    '',
    limits,
    '',
    '1. For activities already synced to Strava, share ' +
      site +
      ' and the [phone guide](' +
      publicOrigin +
      publicPages.guide.path +
      '). ' +
      steps.join(' '),
    '2. For original GPX files, open ' +
      publicOrigin +
      publicPages.files.path +
      ' on the device with the files. The athlete selects and saves the tracks locally. Never request files in chat.',
    '3. If the same outing was recorded twice at once, explain that Stitch cannot join overlapping timestamps. Do not recommend deleting or retrying uploads to resolve a duplicate. See the [duplicate guide](' +
      publicOrigin +
      publicPages.duplicateGuide.path +
      ').',
    '4. For an example, use the [synthetic ride](' +
      publicOrigin +
      '/example). Clearly label sample results. Never imply a real activity has been changed.',
    '',
    'Use the following tools only with anonymous categories or relative durations. Keep raw workouts, exact dates and locations on the device.',
    ...checks.map((check) => '- ' + check.name + ' — ' + check.description),
    '',
    'Optional tools at ' +
      endpoint +
      ' use Streamable HTTP with no authentication. Use plan_activity_merge with only a scenario label (' +
      topics.join(', ') +
      ') or preview_sample_merge with no arguments. The same guidance is available at ' +
      docs +
      '.',
    '',
  ].join('\n')
}
export async function skillIndex() {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(skill()))
  return {
    $schema: 'https://schemas.agentskills.io/discovery/0.2.0/schema.json',
    skills: [
      {
        name: skillName,
        type: 'skill-md',
        description: skillDescription,
        url: service.skill.href(),
        digest:
          'sha256:' +
          Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join(''),
      },
    ],
  }
}
export function readingList() {
  return [
    '# Stitch',
    '',
    '> Free, mobile-friendly activity merging. ' + limits,
    '',
    ...steps,
    '',
    privacy,
    '',
    '## Guides',
    '',
    ...Object.values(publicPages).map(
      (page) => '- [' + page.title + '](' + publicOrigin + page.path + '): ' + page.description,
    ),
    '',
    '## Developer resources',
    '',
    '- [Public API](' + publicOrigin + service.openapi.href() + ')',
    '- [MCP server](' + endpoint + '): Streamable HTTP, read-only guidance and synthetic examples.',
    '- [Agent skill](' + publicOrigin + service.skill.href() + ')',
    '',
  ].join('\n')
}

function schema(shape: z.ZodType) {
  const { $schema, ...json } = z.toJSONSchema(shape, { target: 'draft-2020-12' })
  return json
}
const json = (response: object) => ({
  '200': {
    description: 'Successful response',
    content: { 'application/json': { schema: response } },
  },
  '400': { description: 'Unexpected or missing parameter' },
})
export function openapi() {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Stitch activity merge guide',
      version,
      description: privacy,
      termsOfService: publicOrigin + publicPages.terms.path,
    },
    externalDocs: { url: docs },
    servers: [{ url: publicOrigin }],
    security: [],
    paths: {
      ...Object.fromEntries(
        checks.map((check) => [
          check.path,
          {
            [check.path === service.requirements.href() ? 'get' : 'post']: {
              operationId: check.name,
              summary: check.title,
              description: check.description,
              ...(check.path === service.requirements.href()
                ? {}
                : {
                    requestBody: {
                      required: true,
                      content: { 'application/json': { schema: schema(check.input) } },
                    },
                  }),
              responses: json(schema(check.output)),
            },
          },
        ]),
      ),
      [service.capabilities.href()]: {
        get: {
          operationId: 'get_merge_capabilities',
          summary: 'Find supported scenarios, formats and limits',
          responses: json({
            type: 'object',
            properties: {
              version: { type: 'string' },
              scenarios: { type: 'array', items: { type: 'string' } },
              limits: { type: 'object' },
              accountAccess: { const: false },
              uploads: { const: false },
              deletion: { const: false },
              localGpx: { type: 'string', format: 'uri' },
            },
          }),
        },
      },
      [service.plan.href()]: {
        get: {
          operationId: 'plan_activity_merge',
          summary: 'Plan an activity merge',
          description: planDescription,
          parameters: [
            {
              name: 'scenario',
              in: 'query',
              required: true,
              schema: schema(planInput.shape.scenario),
            },
          ],
          responses: json(schema(planOutput)),
        },
      },
      [service.sample.href()]: {
        get: {
          operationId: 'preview_sample_merge',
          summary: 'Preview a synthetic ride',
          description: sampleDescription,
          responses: json(schema(sampleOutput)),
        },
      },
      [service.gpx.href()]: {
        get: {
          operationId: 'download_sample_gpx',
          summary: 'Download the synthetic ride only',
          responses: {
            '200': {
              description: 'Two synthetic segments in one GPX file',
              content: { 'application/gpx+xml': { schema: { type: 'string' } } },
            },
          },
        },
      },
    },
  }
}
