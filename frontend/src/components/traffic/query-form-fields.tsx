import { Field, PresetLocationSelect } from './form-fields'
import { METERS_PER_MILE } from './map/map-data'
import {
  type BusyFormValues,
  type LocationValues,
  type NearbyFormValues,
  type WeatherFormValues,
  metersValue,
  milesToMeters,
} from './query-forms'
import { type FieldErrors } from './utils'

const integer = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const oneDp = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })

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
        value={values.latitude}
        error={errors.latitude}
        onChange={(e) => onChange({ ...values, latitude: e.target.value })}
      />
      <Field
        id={`${idPrefix}-lon`}
        label='Longitude'
        inputMode='decimal'
        value={values.longitude}
        error={errors.longitude}
        onChange={(e) => onChange({ ...values, longitude: e.target.value })}
      />
    </>
  )
}

function RadiusMilesField<V extends NearbyFormValues>({
  idPrefix,
  values,
  errors,
  onChange,
}: FieldsProps<V>) {
  const meters = milesToMeters(values.radiusMiles)
  return (
    <Field
      id={`${idPrefix}-radius`}
      label='Radius (miles)'
      inputMode='decimal'
      value={values.radiusMiles}
      error={errors.radiusMiles}
      hint={
        meters
          ? `Miles, up to 50 (≈ ${integer.format(meters)} m).`
          : 'Miles, up to 50.'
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
  const meters = metersValue(values.radiusMeters)
  return (
    <>
      <LocationFields {...props} />
      <Field
        id={`${idPrefix}-radius`}
        label='Radius (meters)'
        inputMode='numeric'
        value={values.radiusMeters}
        error={errors.radiusMeters}
        hint={
          meters
            ? `Meters, 1–50,000 (≈ ${oneDp.format(meters / METERS_PER_MILE)} mi).`
            : 'Meters, 1–50,000.'
        }
        onChange={(e) => onChange({ ...values, radiusMeters: e.target.value })}
      />
      <Field
        id={`${idPrefix}-limit`}
        label='Max results'
        inputMode='numeric'
        value={values.limit}
        error={errors.limit}
        hint='1 to 100.'
        onChange={(e) => onChange({ ...values, limit: e.target.value })}
      />
    </>
  )
}
