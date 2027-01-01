import type { PreviewMetrics } from '../analytics.ts'
import type { Merge } from '../actions/stitches/merge.ts'
import { runtime } from './runtime.ts'
import type { PhotoManifest } from './photos.ts'

export type Account = {
  connectionId?: string
  requiresConnectionId?: boolean
  id: number
  firstname: string
  scope: string[]
  access_token: string
  refresh_token: string
  expires_at: number
}
export type Job = {
  assistant?: true
  metrics?: PreviewMetrics
  downloaded?: true
  uploadStartedAt?: number
  id: string
  owner: number
  created: number
  title: string
  description?: string
  merge: Merge
  state: 'ready' | 'submitting' | 'processing' | 'duplicate' | 'failed' | 'unknown' | 'complete'
  uploadId?: number
  activityId?: number
  bikeChoice?: string
  pendingBike?: { id: string; sourceIds: number[]; checkAt: number; attempts: number }
  error?: string
  removalConfirmed?: boolean
  photos?: PhotoManifest
}
export type JobMetadata = Omit<Job, 'merge'>
export type JobPatch = Partial<
  Pick<
    Job,
    | 'title'
    | 'description'
    | 'state'
    | 'uploadId'
    | 'activityId'
    | 'bikeChoice'
    | 'pendingBike'
    | 'error'
    | 'removalConfirmed'
    | 'photos'
    | 'downloaded'
  >
>
export type JobSummary = Pick<Job, 'id' | 'title' | 'state'>
export interface Store {
  account(id: number): Promise<Account | undefined>
  saveAccount(value: Account, expectedConnection?: string): Promise<string>
  forgetAccount(id: number): Promise<void>
  invalidateAccount(id: number, accessToken: string): Promise<void>
  verifyDeauthorization(id: number): Promise<void>
  newJob(
    owner: number,
    merge: Merge,
    assistant?: boolean,
    metrics?: PreviewMetrics,
  ): Promise<JobMetadata>
  job(id: string, owner: number): Promise<Job | undefined>
  jobs(owner: number): Promise<JobSummary[]>
  patchJob(
    id: string,
    owner: number,
    patch: JobPatch,
    expectedState?: Job['state'],
  ): Promise<JobMetadata | undefined>
  claimUpload(
    id: string,
    owner: number,
    title: string,
    description?: string,
  ): Promise<JobMetadata | undefined>
  credentials(id: number): Promise<Account | undefined>
}
export const account = (id: number) => runtime().store.account(id)
export const saveAccount = (value: Account, expectedConnection?: string) =>
  runtime().store.saveAccount(value, expectedConnection)
export const forgetAccount = (id: number) => runtime().store.forgetAccount(id)
export const newJob = (
  owner: number,
  merge: Merge,
  assistant?: boolean,
  metrics?: PreviewMetrics,
) => runtime().store.newJob(owner, merge, assistant, metrics)
export const job = (id: string, owner: number) => runtime().store.job(id, owner)
export const jobs = (owner: number) => runtime().store.jobs(owner)
export const patchJob = (
  id: string,
  owner: number,
  patch: JobPatch,
  expectedState?: Job['state'],
) => runtime().store.patchJob(id, owner, patch, expectedState)
export const claimUpload = (id: string, owner: number, title: string, description?: string) =>
  runtime().store.claimUpload(id, owner, title, description)
