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

Use the following tools only with anonymous categories or relative durations. Keep raw workouts, exact dates and locations on the device.
- check_merge_compatibility — Check general conditions for consecutive Strava recordings. Use only counts and categories. Never supply activity IDs, files, locations or exact times. This cannot validate an account.
- calculate_merge_gap — Subtract two relative offsets to distinguish a pause, identical timestamps and overlap. Use whole seconds from the same reference, up to 31 days. Never use dates, GPS or Unix timestamps.
- explain_merge_issue — Choose a known merge or upload issue to get safe next steps. Do not paste error logs, links, or activity data.
- recommend_export_format — Explain which format Stitch can produce based on the source and GPS coverage. No files, device identifiers or locations.
- get_merge_requirements — List supported Strava sport types, sample requirements, recording limits and timing rules. No personal inputs.

Optional tools at https://stravastitch.com/api/mcp use Streamable HTTP with no authentication. Use plan_activity_merge with only a scenario label (general, running, cycling, garmin, indoor, local_gpx, apple_watch, heart_rate, stopped, overlap, mixed_sports, manual, duplicate) or preview_sample_merge with no arguments. The same guidance is available at https://stravastitch.com/agents.
