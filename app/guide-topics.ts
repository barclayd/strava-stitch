const artwork = {
  image: '/images/merge-guide-social.png',
  imageAlt: 'Two separate activities become one, with the pause between them preserved.',
  updated: '2026-09-13',
}

// Public editorial metadata only. These topics have distinct examples and limitations.
export const guideTopics = {
  batteryGuide: {
    ...artwork,
    updated: '2026-12-28',
    path: '/guides/garmin-battery-died',
    label: 'Garmin battery',
    title: 'Garmin Died Mid-Ride? Join the Rest From Your Phone | Stitch',
    heading: 'My Garmin died during a ride. Can I add the rest from my phone?',
    description:
      'Check whether your Garmin saved the first part, spot an overlap and join the phone recording on Strava. See exactly what a gap does to time and distance.',
    intro:
      'Yes, if the Garmin saved the first part and your phone recorded the rest. Once both rides are on Strava, connect with Strava in Stitch to preview the gap on your phone without exporting files. Any unrecorded stretch stays missing.',
  },
  appleGuide: {
    ...artwork,
    updated: '2026-12-28',
    path: '/guides/combine-apple-watch-workouts',
    label: 'Apple Watch',
    title: 'Combine Apple Watch Workouts on Strava | Stitch',
    heading: 'How to combine two Apple Watch workouts on Strava',
    description:
      'Bring Apple Workout recordings into Strava, check the sport types and join consecutive workouts from your iPhone. Learn what stays in Apple Health.',
    intro:
      'Once both workouts appear on Strava, open Stitch in Safari on your iPhone. Connect with Strava, select both parts and preview the result without exporting files or installing another app. The originals in Apple Fitness and Health stay separate.',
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
    updated: '2026-12-28',
    path: '/guides/accidentally-stopped-workout',
    label: 'Accidental stop',
    title: 'Accidentally Ended a Workout? Recover the Recorded Parts | Stitch',
    heading: 'What to do when you hit Finish instead of Pause',
    description:
      'Work out what you saved after stopping a run, swim or ride. Check the time gap, handle overlapping recordings and combine the parts that still exist.',
    intro:
      'If you are still moving, start a fresh recording of the same sport when it is safe to do so. Keep the saved part. Once both are on Strava, select them in Stitch on your phone to check the gap without exporting files. Missing samples stay missing.',
  },
  compareGuide: {
    ...artwork,
    updated: '2026-12-28',
    path: '/guides/compare-strava-merge-methods',
    label: 'Compare methods',
    title: 'Stitch vs GOTOES, FIT File Tools and Sport Track Merger',
    heading: 'Which tool should I use to merge Strava activities?',
    description:
      'Compare Stitch, GOTOES, FIT File Tools and Sport Track Merger for synced Strava activities, overlapping recordings, local GPX files and phone apps.',
    intro:
      'Already on Strava? Stitch lets you preview consecutive activities on your phone for free without exporting files or installing an app. If your recordings overlap, you have files on your device or you prefer an installed app, the best starting point changes.',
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
    updated: '2026-12-28',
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
    updated: '2026-12-28',
    path: '/guides/combine-strava-runs',
    title: 'Combine Two Strava Runs into One | Stitch',
    heading: 'Combine two Strava runs after an accidental stop',
    label: 'Split runs',
    description:
      'Accidentally stopped your watch? Combine two Strava runs for free. See how a three-minute gap affects a 10 km run, its route, elapsed time and pace.',
    intro:
      'Stopped your watch halfway through a run? If both parts are on Strava, open Stitch on your phone and select both runs. Check the gap in the preview. You can send one merged run back to Strava without exporting either part first.',
  },
  rideGuide: {
    ...artwork,
    updated: '2026-12-28',
    path: '/guides/combine-strava-rides',
    title: 'Combine Two Strava Rides into One | Stitch',
    heading: 'Combine a Strava ride split across recordings',
    label: 'Split rides',
    description:
      'Merge Strava rides split by a stop or device restart. Preview the gap, check ride types and sensor limitations, then download or upload with Stitch for free.',
    intro:
      'One ride saved as two activities? Connect with Strava in your phone’s browser and choose both rides. Stitch lets you preview the gap for free without exporting files or installing an app. Both rides need the same sport type.',
  },
  garminGuide: {
    ...artwork,
    updated: '2026-12-28',
    path: '/guides/merge-garmin-activities-strava',
    title: 'How to Merge Garmin Activities into One Strava Activity | Stitch',
    heading: 'How to merge Garmin activities into one Strava activity',
    label: 'Garmin activities',
    description:
      'Combine separate Garmin rides or runs into one Strava activity for free. Sync the parts, preview the gaps, save backups and upload the merged activity with Stitch.',
    intro:
      'Once both Garmin recordings have synced to Strava, open Stitch on your phone and connect with Strava. Select the activities and preview the join. You can combine two to eight recordings of the same sport without exporting FIT files from Garmin Connect.',
  },
} as const

export type GuideTopic = keyof typeof guideTopics
export const guideTopicKeys = Object.keys(guideTopics) as GuideTopic[]
