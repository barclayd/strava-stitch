# Large recordings

Stitch accepts up to **200,000 samples across two to eight activities**. At one
sample per second that is 55 hours, 33 minutes and 20 seconds of samples.
Pauses and recording frequencies vary. A timestamp and all its sensors count as
one sample. Stitch reads at most 250,000 raw samples. Within an activity,
identical or complementary readings at the same timestamp count once towards
the 200,000 sample limit. Conflicting readings stop the merge. No points are
dropped to fit the limit.

## Resource limits

[Cloudflare Workers share 128 MB of memory per isolate](https://developers.cloudflare.com/workers/platform/limits/#memory).
Concurrent requests, validation, file generation and encryption all use that budget.
A selection within the sample limit must also fit the following bounds.

- Full Strava activity streams can be up to 16,000,000 bytes per response.
  Other JSON responses keep the 8,000,000-byte limit.
- Encrypted preview payloads must fit 24,000,000 base64 characters.
- [Serialized Durable Object RPC messages have a 32 MiB limit](https://developers.cloudflare.com/workers/runtime-apis/rpc/#limitations).

Stitch compresses points losslessly in batches of up to 2,048 samples before
sending them to the athlete's Durable Object. Each batch has a 1 MiB expansion
limit. The object encrypts the packed preview with AES-GCM and saves it in the
existing SQLite transaction. Older uncompressed previews remain readable until
their normal expiry. Editing metadata and claiming an upload return only metadata.
The Worker reuses the immutable records it already loaded for the same job.

## Exports

The preview checks the full export before saving. GPX validation consumes small
XML chunks. Downloads stream these chunks as UTF-8. For more than 30,000 points,
direct GPX uploads use [Strava's `gpx.gz` format](https://developers.strava.com/docs/reference/#api-Uploads-createUpload)
to avoid buffering the entire XML file in a multipart request. The ZIP backup
compresses each source and the merged file independently.

FIT encodes heart rate and temperature at whole-unit precision. Cadence and
record timestamps use 1/128-unit fractions where needed. Values outside the
supported range and timestamps that would coincide at that resolution stop
the export before saving. Gaps between recordings remain part of elapsed time.
The full interval must fit a FIT session duration (about 49.7 days).
See [analytics](analytics.md) for the fixed error categories.

## Local benchmark, 13 December 2026

Run each synthetic case in a fresh process from the repository root.

```sh
node --import remix/node-tsx scripts/benchmark-stitches.ts 200000 gpx
node --import remix/node-tsx scripts/benchmark-stitches.ts 200000 fit
```

Each case uses two recordings with distance, altitude, heart rate, cadence and
temperature. The GPS case also includes synthetic coordinates. The benchmark
bypasses the count guard to profile candidate sizes. It never calls Strava.

| 200,000 samples | GPS | Indoor |
| --- | ---: | ---: |
| Previous encrypted preview (4 October benchmark) | 36.1 MB | 28.1 MB |
| Packed encrypted preview | 7.3 MB | 5.1 MB |
| Upload file | 3.7 MB GPX.GZ | 3.2 MB FIT |
| ZIP with both originals and merged file | 7.7 MB | 2.6 MB |

Sizes vary with sensor availability, precision and compressibility. The script
runs several request stages in one Node process. Its heap and RSS figures include
multiple copies of the fixture and do not measure peak production Worker memory.

The local Worker and Durable Object tests cover the exact GPS limit, eviction
and reload, downloads, ZIP contents, confirmed upload to a mock, and completion.
The FIT round trip checks the maximum sample count with Garmin's decoder.
Oversized selections fail before saving a preview or sending an upload. Review
production resource usage and failure categories before any further increase.

## FIT on Cloudflare

The hosted runtime rejects the Garmin SDK's default 500 MiB maximum buffer
size at construction, even for a small file. Local workerd accepts it. The
Wrangler aliases in `wrangler.jsonc` keep Garmin's encoder and set the output
stream maximum to 16 MiB. Even a full record (26 bytes including its header)
and a fresh definition (36 bytes) per sample fit with room for summaries.
The SDK grows the buffer in 512 KiB increments.

For large ZIPs the same request encodes both the merged file and its sources.
Reuse the SDK's record field definitions per encoder to avoid repeated profile
scans. Only field layouts are cached. When upgrading the SDK, check both
internal import paths against the production bundle and run the byte comparison
in `app/cloudflare/fit.test.ts`.
