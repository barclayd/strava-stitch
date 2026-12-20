import { Profile, type RecordMesg } from '@garmin/fitsdk'
// @ts-expect-error The SDK only publishes types for its public entry point.
import MesgDefinition from '@garmin/fitsdk/src/mesg-definition.js'

// Garmin otherwise scans the full profile for every field of every sample.
// The SDK creates one fieldDescriptions object per encoder. Cache only layout
// metadata for its lifetime, never messages, sensor readings or positions.
const templates = new WeakMap<object, Map<string, object>>()

export default class FitMessageDefinition {
  constructor(num: number, message: RecordMesg, options: { fieldDescriptions: object }) {
    // Stitch uses only fixed-width, present scalar fields on record messages.
    // Leave variable-length fields and all other message types to the SDK.
    if (
      num !== Profile.MesgNum.RECORD ||
      Object.values(message).some((value) => typeof value !== 'number' && !(value instanceof Date))
    ) {
      return new MesgDefinition(num, message, options)
    }
    const owner = options.fieldDescriptions
    let definitions = templates.get(owner)
    if (!definitions) {
      definitions = new Map()
      templates.set(owner, definitions)
    }
    const key = Object.keys(message).join(',')
    let template = definitions.get(key)
    if (!template) {
      template = new MesgDefinition(num, message, options) as object
      definitions.set(key, template)
    }
    // The SDK assigns a local message number to each instance.
    return Object.create(template)
  }
}
