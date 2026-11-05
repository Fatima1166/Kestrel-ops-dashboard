import { SegmentedControl } from './ui.jsx'
import { useData } from '../context/DataContext.jsx'

const OPTIONS = [{ value: 7, label: '7D' }, { value: 30, label: '30D' }, { value: 90, label: '90D' }]

export default function DateRangeFilter() {
  const { range, setRange } = useData()
  return <SegmentedControl options={OPTIONS} value={range} onChange={setRange} />
}
