// Automatic ordering for the Equipment tab: group machines by type, then
// by model number within each type. Attachments/implements and trucks are
// sorted after the machines.

const TYPE_ORDER = [
  'excavator',
  'wheel_loader',
  'dozer',
  'motor_grader',
  'skid_steer',
  'compaction',
  'other',
  'truck',
  'attachment',
]

/** Model token at the start of the label, e.g. "336F (SSN10096)" → "336F". */
function modelOf(label) {
  return String(label || '').trim().split(/[\s(]/)[0].toUpperCase()
}

export function equipmentType(unit) {
  const label = String(unit?.label || '').toUpperCase()
  if (/ATTACHMENT|IMPLEMENT|BUCKET|HAMMER|BREAKER/.test(label)) return 'attachment'
  if (/^WT-|^F\d{3}-|TRUCK|TRAILER/.test(label)) return 'truck'
  if (/FORKLIFT/.test(label)) return 'other'

  const model = modelOf(label)
  if (/^D\d/.test(model)) return 'dozer'
  if (/^CS\d|^CP\s?\d|^CB\d|^815|^825/.test(label)) return 'compaction'

  const num = parseInt(model, 10)
  if (!Number.isNaN(num)) {
    if (num >= 300 && num < 400) return 'excavator'
    if (num >= 900 && num < 1000) return 'wheel_loader'
    if (num >= 120 && num < 200) return 'motor_grader'
    if (num >= 200 && num < 300) return 'skid_steer'
  }
  return 'other'
}

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })

/** Comparator: type group, then model number (natural), then full label. */
export function compareEquipment(a, b) {
  const t = TYPE_ORDER.indexOf(equipmentType(a)) - TYPE_ORDER.indexOf(equipmentType(b))
  if (t !== 0) return t
  const m = collator.compare(modelOf(a.label), modelOf(b.label))
  if (m !== 0) return m
  return collator.compare(a.label || '', b.label || '')
}
