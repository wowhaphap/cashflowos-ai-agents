'use client'
import dynamic from 'next/dynamic'
import type { Ride } from './Park3D'

// three.js needs the browser, so the park only renders on the client.
const Park3D = dynamic(() => import('./Park3D'), {
  ssr: false,
  loading: () => <div className="park"><div className="park-loading">Building your park…</div></div>,
})

export default function ParkClient(props: { rides: Ride[]; name: string }) {
  return <Park3D {...props} />
}
