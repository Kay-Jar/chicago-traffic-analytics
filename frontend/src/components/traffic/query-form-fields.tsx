import { Field, PresetLocationSelect } from './form-fields'
import {
  type BusyFormValues,
  type LocationValues,
  type NearbyFormValues,
  WEATHER_MAX_MILES,
  type WeatherFormValues,
  milesToMeters,
  weatherFormMeters,
} from './query-forms'
import { type FieldErrors } from './utils'

const integer = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const oneDp = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })

/** "≈ 805 m" or "≈ 8 km" — the metric equivalent shown under radius fields. */
function metricEquivalent(meters: number): string {
  return meters >= 1000
    ? `≈ ${oneDp.format(meters / 1000)} km`
    : `≈ ${integer.format(meters)} m`
}

// ---- fields -----------------------------------------------------------------

type FieldsProps<V> = {
  idPrefix: string
  values: V
  errors: FieldErrors<keyof V & string>
  onChange: (next: V) => void
}

function LocationFields<V extends LocationValues>({
  idPrefix,
  values,
  errors,
  onChange,
}: FieldsProps<V>) {
  return (
    <>
      <PresetLocationSelect
        onSelect={(lat, lon) =>
          onChange({ ...values, latitude: String(lat), longitude: String(lon) })
        }
      />
      <Field
        id={`${idPrefix}-lat`}
        label='Latitude'
        inputMode='decimal'
        required
        value={values.latitude}
        error={errors.latitude}
        onChange={(e) => onChange({ ...values, latitude: e.target.value })}
      />
      <Field
        id={`${idPrefix}-lon`}
        label='Longitude'
        inputMode='decimal'
        required
        value={values.longitude}
        error={errors.longitude}
        onChange={(e) => onChange({ ...values, longitude: e.target.value })}
      />
    </>
  )
}

function RadiusMilesField<V extends LocationValues & { radiusMiles: string }>({
  idPrefix,
  values,
  errors,
  onChange,
  maxMiles = 50,
  toMeters = milesToMeters,
}: FieldsProps<V> & {
  maxMiles?: number
  toMeters?: (miles: string) => number | null
}) {
  const meters = toMeters(values.radiusMiles)
  return (
    <Field
      id={`${idPrefix}-radius`}
      label='Radius (miles)'
      inputMode='decimal'
      required
      value={values.radiusMiles}
      error={errors.radiusMiles}
      hint={
        meters
          ? `Miles, up to ${maxMiles} (${metricEquivalent(meters)}).`
          : `Miles, up to ${maxMiles}.`
      }
      onChange={(e) => onChange({ ...values, radiusMiles: e.target.value })}
    />
  )
}

export function NearbyFields(props: FieldsProps<NearbyFormValues>) {
  return (
    <>
      <LocationFields {...props} />
      <RadiusMilesField {...props} />
    </>
  )
}

export function BusyFields(props: FieldsProps<BusyFormValues>) {
  const { idPrefix, values, errors, onChange } = props
  return (
    <>
      <LocationFields {...props} />
      <RadiusMilesField {...props} />
      <Field
        id={`${idPrefix}-start`}
        label='Start date'
        type='date'
        value={values.startDate}
        error={errors.startDate}
        onChange={(e) => onChange({ ...values, startDate: e.target.value })}
      />
      <Field
        id={`${idPrefix}-end`}
        label='End date (exclusive)'
        type='date'
        value={values.endDate}
        error={errors.endDate}
        hint='This day is not included.'
        onChange={(e) => onChange({ ...values, endDate: e.target.value })}
      />
    </>
  )
}

export function WeatherFields(props: FieldsProps<WeatherFormValues>) {
  const { idPrefix, values, errors, onChange } = props
  return (
    <>
      <LocationFields {...props} />
      <RadiusMilesField
        {...props}
        maxMiles={WEATHER_MAX_MILES}
        toMeters={(miles) =>
          weatherFormMeters({
            radiusMiles: miles,
            exactMeters: values.exactMeters,
          })
        }
      />
      <Field
        id={`${idPrefix}-limit`}
        label='Max ranked segments'
        inputMode='numeric'
        required
        value={values.limit}
        error={errors.limit}
        hint='1 to 100. Limits the ranked list only, not the map.'
        onChange={(e) => onChange({ ...values, limit: e.target.value })}
      />
    </>
  )
}
