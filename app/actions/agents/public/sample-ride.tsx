import { clientEntry } from 'remix/ui'
import { Ride } from './ride.tsx'
export const SampleRide = clientEntry('/client/sample-ride.js#SampleRide', function SampleRide() {
  return () => <Ride />
})
