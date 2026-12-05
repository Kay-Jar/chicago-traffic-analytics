import { createFileRoute } from '@tanstack/react-router'
import { parseWeatherSearch } from '@/lib/search-params'
import { WeatherConditions } from '@/features/weather'

export const Route = createFileRoute('/_app/weather')({
  validateSearch: parseWeatherSearch,
  component: WeatherConditions,
})
