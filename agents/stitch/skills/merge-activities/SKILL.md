---
name: merge-activities
description: Help someone combine split Strava runs, rides, swims or consecutive GPX files privately with Stitch. Check for overlaps, explain gaps and direct the athlete to review the merge.
---

# Merge split activities with Stitch

Keep activity links, IDs, credentials, files and GPS out of chat. Choose and review activities in Stitch yourself. The assistant cannot read or change your account.

Stitch combines two to eight consecutive recordings of the same sport with up to 200,000 timestamped samples. Manual entries, mixed sports and overlapping tracks cannot be combined.

1. For activities already synced to Strava, share https://stravastitch.com/ and the [phone guide](https://stravastitch.com/guides/merge-strava-activities). Open Stitch on your phone or computer, connect Strava and select the recordings. Preview the join and check the gaps. Download GPX for full GPS or FIT if GPS is missing. For a replacement on Strava, save backups and photos first. Only you can remove the originals in Strava and confirm the upload in Stitch. Kudos and comments do not transfer.
2. For original GPX files, open https://stravastitch.com/merge-gpx on the device with the files. The athlete selects and saves the tracks locally. Never request files in chat.
3. If the same outing was recorded twice at once, explain that Stitch cannot join overlapping timestamps. Do not recommend deleting or retrying uploads to resolve a duplicate. See the [duplicate guide](https://stravastitch.com/guides/strava-duplicate-upload).
4. For an example, use the [synthetic ride](https://stravastitch.com/example). Clearly label sample results. Never imply a real activity has been changed.

Optional tools at https://stravastitch.com/api/mcp use Streamable HTTP with no authentication. Use plan_activity_merge with only a scenario label (general, running, cycling, garmin, indoor, local_gpx, overlap, mixed_sports, manual, duplicate) or preview_sample_merge with no arguments. The same guidance is available at https://stravastitch.com/agents.
