const artwork = {
  image: '/images/merge-guide-social.png',
  imageAlt: 'Two separate activities become one, with the pause between them preserved.',
  updated: '2026-09-13',
}

// Public editorial metadata only. These topics have distinct examples and limitations.
export const guideTopics = {
  batteryGuide: {
    ...artwork,
    updated: '2026-12-14',
    path: '/guides/garmin-battery-died',
    label: 'Garmin battery',
    title: 'Garmin Died Mid-Ride? Join the Rest From Your Phone | Stitch',
    heading: 'My Garmin died during a ride. Can I add the rest from my phone?',
    description:
      'Check whether your Garmin saved the first part, spot an overlap and join the phone recording on Strava. See exactly what a gap does to time and distance.',
    intro:
      'Yes, if the Garmin saved the first part and your phone recorded the rest. Find both activities on Strava and compare their times. An unrecorded stretch stays missing, even when both ends are on the same road.',
  },
  appleGuide: {
    ...artwork,
    updated: '2026-12-14',
    path: '/guides/combine-apple-watch-workouts',
    label: 'Apple Watch',
    title: 'Combine Apple Watch Workouts on Strava | Stitch',
    heading: 'How to combine two Apple Watch workouts on Strava',
    description:
      'Bring Apple Workout recordings into Strava, check the sport types and join consecutive workouts from your iPhone. Learn what stays in Apple Health.',
    intro:
      'You can combine two workouts on your iPhone once both appear on Strava. Stitch creates a merged activity for Strava. The two workouts in Apple Fitness and Health remain separate.',
  },
  heartGuide: {
    ...artwork,
    updated: '2026-12-14',
    path: '/guides/merge-strava-heart-rate',
    label: 'Heart rate',
    title: 'Merge Strava Activities With Heart Rate Data | Stitch',
    heading: 'Will my heart rate survive a Strava merge?',
    description:
      'Find out when heart rate survives in GPX or FIT, what happens if a strap disconnects and why an average cannot replace the original timed readings.',
    intro:
      'Stitch can keep the individual heart rate readings Strava makes available for each part. It leaves missing readings blank. If those samples matter, use the connected Strava workflow and keep your original device files.',
  },
  fitGuide: {
    ...artwork,
    updated: '2026-12-14',
    path: '/guides/combine-fit-files-on-mobile',
    label: 'FIT files',
    title: 'Combine FIT Recordings on Your Phone via Strava | Stitch',
    heading: 'How to combine FIT recordings on your phone',
    description:
      'Sync FIT recordings to Strava before combining them on mobile. See when Stitch exports FIT, when it creates GPX and which device fields are left behind.',
    intro:
      'Start by syncing the recordings to Strava. Stitch reads synced activities and cannot open raw FIT files directly. It produces FIT when GPS coverage is incomplete and GPX when every sample has a position.',
  },
  stopGuide: {
    ...artwork,
    updated: '2026-12-14',
    path: '/guides/accidentally-stopped-workout',
    label: 'Accidental stop',
    title: 'Accidentally Ended a Workout? Recover the Recorded Parts | Stitch',
    heading: 'What to do when you hit Finish instead of Pause',
    description:
      'Work out what you saved after stopping a run, swim or ride. Check the time gap, handle overlapping recordings and combine the parts that still exist.',
    intro:
      'If you are still moving, start a fresh recording of the same sport when it is safe to do so. Keep the saved part. You can join the recordings later, but a merge cannot retrieve samples the watch never captured.',
  },
  compareGuide: {
    ...artwork,
    updated: '2026-12-14',
    path: '/guides/compare-strava-merge-methods',
    label: 'Compare methods',
    title: 'Compare Ways to Merge Strava Activities and GPX Files | Stitch',
    heading: 'Which way should I combine my activities?',
    description:
      'Compare joining synced Strava activities, merging GPX files locally and keeping separate recordings. Choose by privacy, sensor data and the result you need.',
    intro:
      'For one activity on Strava, start with the synced recordings. For a single track file without signing in, join timed GPX files on your device. Keep the originals separate if preserving their individual comments and kudos matters most.',
  },
  duplicateGuide: {
    ...artwork,
    updated: '2026-12-13',
    path: '/guides/strava-duplicate-upload',
    title: 'How to Fix a Strava Duplicate Upload Error | Stitch',
    heading: 'How to fix a Strava duplicate upload error',
    label: 'Duplicate upload errors',
    description:
      'Seeing “duplicate of an uploading activity” on Strava? Check pending and completed uploads, understand duplicate errors, and safely retry a merged activity.',
    intro:
      'If Strava says “duplicate of an uploading activity”, pause before retrying. Check the upload status and your activity list first. Keep the originals while you work out which recording Strava already has.',
  },
  indoorGuide: {
    ...artwork,
    path: '/guides/combine-indoor-workouts-and-swims',
    title: 'Combine Indoor Workouts and Swims on Strava | Stitch',
    heading: 'Combine indoor workouts and swims without a GPS route',
    label: 'Indoor workouts and swims',
    description:
      'Join recorded indoor workouts or swims of the same sport with Stitch. Learn when FIT is used, why timestamps matter, and which swimming and workout data is lost.',
    intro:
      'A map is optional when combining activities. Stitch can join indoor workouts or swims of the same sport when Strava provides recorded timestamps. The merged activity uses FIT when GPS is missing; swimming lengths, workout sets and intervals are not reconstructed.',
  },
  runGuide: {
    ...artwork,
    updated: '2026-12-13',
    path: '/guides/combine-strava-runs',
    title: 'Combine Two Strava Runs into One | Stitch',
    heading: 'Combine two Strava runs after an accidental stop',
    label: 'Split runs',
    description:
      'Accidentally stopped your watch? Combine two Strava runs for free. See how a three-minute gap affects a 10 km run, its route, elapsed time and pace.',
    intro:
      'If you ended a run on your watch and recorded the rest as a second activity, Stitch can combine the recorded parts. Select two to eight runs with matching sport types, review the gap, then download the merged file or confirm an upload to Strava.',
  },
  rideGuide: {
    ...artwork,
    updated: '2026-09-20',
    path: '/guides/combine-strava-rides',
    title: 'Combine Two Strava Rides into One | Stitch',
    heading: 'Combine a Strava ride split across recordings',
    label: 'Split rides',
    description:
      'Merge Strava rides split by a stop or device restart. Preview the gap, check ride types and sensor limitations, then download or upload with Stitch for free.',
    intro:
      'A café stop, an accidental finish or restarting a bike computer can leave one outing in separate activities. Stitch joins consecutive rides of the same sport type, keeps the original timestamps and lets you check every gap before uploading.',
  },
  garminGuide: {
    ...artwork,
    updated: '2026-12-13',
    path: '/guides/merge-garmin-activities-strava',
    title: 'How to Merge Garmin Activities into One Strava Activity | Stitch',
    heading: 'How to merge Garmin activities into one Strava activity',
    label: 'Garmin activities',
    description:
      'Combine separate Garmin rides or runs into one Strava activity for free. Sync the parts, preview the gaps, save backups and upload the merged activity with Stitch.',
    intro:
      'Recorded one outing as several Garmin activities? Once each part has synced to Strava, Stitch can merge two to eight recordings of the same sport into one Strava activity, for free.',
  },
} as const

export type GuideTopic = keyof typeof guideTopics
export const guideTopicKeys = Object.keys(guideTopics) as GuideTopic[]
