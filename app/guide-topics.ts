const artwork = {
  image: '/images/merge-guide-social.png',
  imageAlt: 'Two separate activities become one, with the pause between them preserved.',
}

// Public editorial metadata only. These topics have distinct examples and limitations.
export const guideTopics = {
  batteryGuide: {
    ...artwork,
    updated: '2026-12-29',
    path: '/guides/garmin-battery-died',
    label: 'Garmin battery',
    title: 'Garmin Died Mid-Ride? Join the Rest From Your Phone | Stitch',
    heading: 'My Garmin died during a ride. Can I add the rest from my phone?',
    description:
      'Check whether your Garmin saved the first part, spot an overlap and join the phone recording on Strava. See exactly what a gap does to time and distance.',
    intro:
      'If your Garmin saved the first part, sync it to Strava along with the ride from your phone. You can join the two and keep the gap visible.',
  },
  appleGuide: {
    ...artwork,
    updated: '2026-12-29',
    path: '/guides/combine-apple-watch-workouts',
    label: 'Apple Watch',
    title: 'Combine Apple Watch Workouts on Strava | Stitch',
    heading: 'How to combine two Apple Watch workouts on Strava',
    description:
      'Bring Apple Workout recordings into Strava, check the sport types and join consecutive workouts from your iPhone. Learn what stays in Apple Health.',
    intro:
      'Sync both workouts to Strava, then join them in Stitch on your iPhone. Your Apple Fitness and Health records stay separate.',
  },
  heartGuide: {
    ...artwork,
    updated: '2026-12-29',
    path: '/guides/merge-strava-heart-rate',
    label: 'Heart rate',
    title: 'Merge Strava Activities With Heart Rate Data | Stitch',
    heading: 'Will my heart rate survive a Strava merge?',
    description:
      'Find out when heart rate survives in GPX or FIT, what happens if a strap disconnects and why an average cannot replace the original timed readings.',
    intro:
      'Yes, if Strava has the individual readings. Stitch keeps each recorded heart rate sample and leaves gaps where your sensor lost contact.',
  },
  fitGuide: {
    ...artwork,
    updated: '2026-12-29',
    path: '/guides/combine-fit-files-on-mobile',
    label: 'FIT files',
    title: 'Combine FIT Recordings on Your Phone via Strava | Stitch',
    heading: 'How to combine FIT recordings on your phone',
    description:
      'Sync FIT recordings to Strava before combining them on mobile. See when Stitch exports FIT, when it creates GPX and which device fields are left behind.',
    intro:
      'Sync each recording to Strava first. Stitch joins the synced activities on your phone and chooses GPX or FIT based on the GPS data available.',
  },
  stopGuide: {
    ...artwork,
    updated: '2026-12-29',
    path: '/guides/accidentally-stopped-workout',
    label: 'Accidental stop',
    title: 'Accidentally Ended a Workout? Recover the Recorded Parts | Stitch',
    heading: 'What to do when you hit Finish instead of Pause',
    description:
      'Work out what you saved after stopping a run, swim or ride. Check the time gap, handle overlapping recordings and combine the parts that still exist.',
    intro:
      'Keep the part you saved. When it’s safe, start a new recording of the same sport. Once both parts sync to Strava, you can join them in Stitch.',
  },
  compareGuide: {
    ...artwork,
    updated: '2026-12-29',
    path: '/guides/compare-strava-merge-methods',
    label: 'Compare methods',
    title: 'Stitch vs GOTOES, FIT File Tools and Sport Track Merger',
    heading: 'Which tool should I use to merge Strava activities?',
    description:
      'Compare Stitch, GOTOES, FIT File Tools and Sport Track Merger for synced Strava activities, overlapping recordings, local GPX files and phone apps.',
    intro:
      'For consecutive activities already on Strava, try Stitch. For overlapping tracks or files on your device, choose a tool that fits those recordings.',
  },
  duplicateGuide: {
    ...artwork,
    updated: '2026-12-29',
    path: '/guides/strava-duplicate-upload',
    title: 'How to Fix a Strava Duplicate Upload Error | Stitch',
    heading: 'How to fix a Strava duplicate upload error',
    label: 'Duplicate upload errors',
    description:
      'Seeing “duplicate of an uploading activity” on Strava? Check pending and completed uploads, understand duplicate errors, and safely retry a merged activity.',
    intro:
      'Pause before you retry. Check your activity list and the status of the first upload. Keep the originals until you know which recording Strava has.',
  },
  indoorGuide: {
    ...artwork,
    updated: '2026-12-29',
    path: '/guides/combine-indoor-workouts-and-swims',
    title: 'Combine Indoor Workouts and Swims on Strava | Stitch',
    heading: 'Combine indoor workouts and swims without a GPS route',
    label: 'Indoor workouts and swims',
    description:
      'Join recorded indoor workouts or swims of the same sport with Stitch. Learn when FIT is used, why timestamps matter, and which swimming and workout data is lost.',
    intro:
      'You can join two swims or two indoor workouts without a map. Each recording needs timestamps and the same Strava sport type.',
  },
  runGuide: {
    ...artwork,
    updated: '2026-12-29',
    path: '/guides/combine-strava-runs',
    title: 'Combine Two Strava Runs into One | Stitch',
    heading: 'Combine two Strava runs after an accidental stop',
    label: 'Split runs',
    description:
      'Accidentally stopped your watch? Combine two Strava runs for free. See how a three-minute gap affects a 10 km run, its route, elapsed time and pace.',
    intro:
      'Keep both runs and sync them to Strava. Stitch lets you check the gap, then send one merged run back to Strava from your phone.',
  },
  rideGuide: {
    ...artwork,
    updated: '2026-12-29',
    path: '/guides/combine-strava-rides',
    title: 'Combine Two Strava Rides into One | Stitch',
    heading: 'Combine a Strava ride split across recordings',
    label: 'Split rides',
    description:
      'Merge Strava rides split by a stop or device restart. Preview the gap, check ride types and sensor limitations, then download or upload with Stitch for free.',
    intro:
      'Sync both parts to Strava and check they have the same ride type. You can preview the route and the break before you merge.',
  },
  garminGuide: {
    ...artwork,
    updated: '2026-12-29',
    path: '/guides/merge-garmin-activities-strava',
    title: 'How to Merge Garmin Activities into One Strava Activity | Stitch',
    heading: 'How to merge Garmin activities into one Strava activity',
    label: 'Garmin activities',
    description:
      'Combine separate Garmin rides or runs into one Strava activity for free. Sync the parts, preview the gaps, save backups and upload the merged activity with Stitch.',
    intro:
      'Sync each recording from Garmin Connect to Strava. Stitch can join two to eight parts of the same sport without exporting files.',
  },
} as const

export type GuideTopic = keyof typeof guideTopics
export const guideTopicKeys = Object.keys(guideTopics) as GuideTopic[]
