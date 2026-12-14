export const videoHost = 'https://www.youtube-nocookie.com'
export const mergeVideo = {
  title: 'How to merge two Strava activities into one ride',
  id: '6XGRaPMLKyQ',
  get url() {
    return `https://www.youtube.com/watch?v=${this.id}`
  },
  get embed() {
    return `${videoHost}/embed/${this.id}`
  },
  published: '2026-12-13',
  duration: 'PT1M2S',
  chapters: [
    {
      start: 0,
      heading: 'One ride, two activities',
      text: 'You went for one ride. So why are there two rides on Strava? Ever hit Finish when you meant to pause? Or started a second recording by accident?',
    },
    {
      start: 8,
      heading: 'When a recording stops',
      text: 'Your watch dies halfway through a run. You grab your phone and record the rest. A road’s closed, so you switch courses on your Garmin. Now your ride’s in two pieces. Maybe you’ve got three runs to join, or a swim you saved in parts. One workout. Two recordings.',
    },
    {
      start: 25,
      heading: 'Connect with Strava',
      text: 'Stitch makes it easy to bring them together. Once the parts have synced, open stravastitch.com on your phone. Tap “Connect with Strava”.',
    },
    {
      start: 34,
      heading: 'Preview the join',
      text: 'Choose your activities. You can join up to eight, all from the same sport. Tap Preview and check the gap.',
    },
    {
      start: 41,
      heading: 'Back up and upload',
      text: 'Back up the originals, then delete them in Strava. Confirm in Stitch, and your merged activity goes straight to Strava.',
    },
    {
      start: 48,
      heading: 'See the merged ride',
      text: 'And boom! One ride. All 26.5 kilometres, on your phone, desktop or tablet. Used by hundreds of athletes. Try it free at stravastitch.com.',
    },
  ],
}
