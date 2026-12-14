import { randomUUID, createHash } from 'node:crypto'
import { mergedTitle, type Merge } from '../../app/actions/stitches/merge.ts'
import { uploadFile, type UploadFile } from '../../app/actions/stitches/export.ts'

export type Decision = 'approve' | 'cancel'
export type Phase = 'review' | 'approved' | 'cancelled' | 'simulated' | 'expired'

export class Preview {
  readonly id = randomUUID()
  readonly csrf = randomUUID()
  readonly expires = Date.now() + 10 * 60_000
  readonly ride: Merge
  readonly title: string
  private state: Phase = 'review'
  private file?: UploadFile
  private receipt?: { bytes: number; sha256: string }
  private pending?: Promise<void>

  constructor(ride: Merge) {
    this.ride = ride
    this.title = mergedTitle(ride)
  }

  get phase(): Phase {
    return Date.now() >= this.expires ? 'expired' : this.state
  }

  decide(decision: Decision) {
    if (this.phase !== 'review') return false
    this.state = decision === 'approve' ? 'approved' : 'cancelled'
    return true
  }

  status() {
    return { demo: true, phase: this.phase, ...(this.phase === 'simulated' && this.receipt) }
  }

  get download() {
    return this.phase === 'simulated' ? this.file?.data : undefined
  }

  async simulateUpload() {
    if (this.phase === 'simulated') return this.status()
    if (this.phase !== 'approved') throw new Error('Review and approve this preview first.')
    // Concurrent retries share one upload, even while the encoder is running.
    this.pending ??= this.prepare().finally(() => {
      this.pending = undefined
    })
    await this.pending
    return this.status()
  }

  private async prepare() {
    const file = await uploadFile(this.ride.records, this.title)
    const body = new FormData()
    body.set('file', file.data, 'stitched.' + file.format)
    body.set('name', this.title)
    body.set('data_type', file.format)
    body.set('sport_type', file.sport)
    // Exercise the multipart boundary in memory. No HTTP request is sent.
    const received = (await new Response(body).formData()).get('file')
    if (!(received instanceof Blob) || !received.size) throw new Error('Missing demo file.')
    const sha256 = createHash('sha256')
      .update(await received.bytes())
      .digest('hex')
    if (this.phase !== 'approved') throw new Error('Preview expired.')
    this.file = file
    this.receipt = { bytes: received.size, sha256 }
    this.state = 'simulated'
  }
}
