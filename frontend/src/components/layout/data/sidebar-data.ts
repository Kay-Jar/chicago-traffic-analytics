import {
  ArrowUpDown,
  CloudSun,
  Compass,
  LayoutDashboard,
  LineChart,
  MapPin,
  Trophy,
} from 'lucide-react'
import { queryLabel } from '@/lib/query-names'
import { type SidebarData } from '../types'

export const sidebarData: SidebarData = {
  navGroups: [
    {
      title: 'General',
      items: [{ title: 'Overview', url: '/', icon: LayoutDashboard }],
    },
    {
      title: 'Recorded + historical',
      items: [
        { title: queryLabel('q1'), url: '/nearby', icon: MapPin },
        { title: queryLabel('q6'), url: '/weather', icon: CloudSun },
      ],
    },
    {
      title: 'Historical',
      items: [
        { title: queryLabel('q2'), url: '/trends', icon: LineChart },
        { title: queryLabel('q3'), url: '/busy-segments', icon: Trophy },
        { title: queryLabel('q4'), url: '/volume-changes', icon: ArrowUpDown },
        {
          title: queryLabel('q5'),
          url: '/directional',
          icon: Compass,
        },
      ],
    },
  ],
}
