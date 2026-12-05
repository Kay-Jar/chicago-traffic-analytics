import {
  ArrowUpDown,
  CloudSun,
  Compass,
  LayoutDashboard,
  LineChart,
  MapPin,
  Trophy,
} from 'lucide-react'
import { type SidebarData } from '../types'

export const sidebarData: SidebarData = {
  navGroups: [
    {
      title: 'General',
      items: [{ title: 'Overview', url: '/', icon: LayoutDashboard }],
    },
    {
      title: 'Live + historical',
      items: [
        { title: 'Nearby traffic', url: '/nearby', icon: MapPin },
        { title: 'Weather & slowdowns', url: '/weather', icon: CloudSun },
      ],
    },
    {
      title: 'Historical',
      items: [
        { title: 'Segment trends', url: '/trends', icon: LineChart },
        { title: 'Busiest segments', url: '/busy-segments', icon: Trophy },
        { title: 'Volume changes', url: '/volume-changes', icon: ArrowUpDown },
        { title: 'Directional comparison', url: '/directional', icon: Compass },
      ],
    },
  ],
}
