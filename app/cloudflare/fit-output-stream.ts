// Wrangler redirects the FIT encoder's relative import here. The SDK exposes
// the buffer options on OutputStream, but not on Encoder.
// @ts-expect-error The SDK only publishes types for its public entry point.
import OutputStream from '@garmin/fitsdk/src/output-stream.js'

export default class FitOutputStream extends OutputStream {
  constructor() {
    // Workers reject the SDK's 500 MiB maximum even for an empty file.
    // 200,000 records fit in 16 MiB even with a new definition at every point.
    super({ maxByteLength: 16 * 1024 * 1024 })
  }
}
