import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'

const CAT_YELLOW = [255, 205, 17]
const BLACK = [26, 26, 26]
const DARK_GRAY = [50, 50, 50]
const ROW_GRAY = [245, 245, 245]
const WHITE = [255, 255, 255]

/**
 * Generate a Rental History PDF for rentals that fall within a date range.
 * A rental is included if its date_out falls within [startDate, endDate]
 * OR if it was still active during the range.
 *
 * startDate / endDate are JS Date objects.
 */
export function generateRentalReport(allRentals, startDate, endDate) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' })
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const margin = 15
  const contentWidth = pageWidth - margin * 2

  const filtered = filterRentalsByDateRange(allRentals, startDate, endDate)
  const today = new Date()
  const dateStr = `${today.getMonth() + 1}/${today.getDate().toString().padStart(2, '0')}/${today.getFullYear()}`
  const rangeStr = `${formatDate(startDate)} — ${formatDate(endDate)}`

  // ── Header ─────────────────────────────────────────────
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(20)
  doc.setTextColor(...BLACK)
  doc.text('OE Construction Corp', margin + 2, 20)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(100, 100, 100)
  doc.text('Rental History Report', pageWidth - margin, 16, { align: 'right' })
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(...BLACK)
  doc.text(rangeStr, pageWidth - margin, 22, { align: 'right' })

  // Yellow rule
  doc.setDrawColor(...CAT_YELLOW)
  doc.setLineWidth(1.5)
  doc.line(margin, 28, pageWidth - margin, 28)
  doc.setDrawColor(0, 0, 0)
  doc.setLineWidth(0.2)

  // Section header
  let y = 36
  doc.setFillColor(...DARK_GRAY)
  doc.rect(margin, y, contentWidth, 7, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.setTextColor(...WHITE)
  doc.text(`RENTAL HISTORY — ${filtered.length} RENTAL${filtered.length !== 1 ? 'S' : ''}`, margin + 3, y + 5)
  y += 9

  // ── Table ──────────────────────────────────────────────
  if (filtered.length === 0) {
    doc.setFont('helvetica', 'italic')
    doc.setFontSize(10)
    doc.setTextColor(150, 150, 150)
    doc.text('No rentals in the selected date range.', pageWidth / 2, y + 10, { align: 'center' })
  } else {
    const rows = filtered.map((r) => [
      r.equipment || '',
      r.vendor || '',
      r.agreement_num || '',
      r.id_num || '',
      r.job || '',
      r.date_out || '',
      r.date_returned || r.billed_thru || '—',
      r.authorized_by || '',
      r.duration || '',
      r.notes || '',
    ])

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['EQUIPMENT', 'VENDOR', 'AGR #', 'ID #', 'JOB', 'DATE OUT', 'RETURNED', 'AUTH', 'DURATION', 'NOTES']],
      body: rows,
      theme: 'plain',
      styles: {
        fontSize: 7.5,
        cellPadding: { top: 2, bottom: 2, left: 2, right: 2 },
        textColor: [40, 40, 40],
        lineColor: [220, 220, 220],
        lineWidth: 0.2,
      },
      headStyles: {
        fontSize: 7,
        fontStyle: 'bold',
        textColor: [80, 80, 80],
        fillColor: false,
      },
      columnStyles: {
        0: { cellWidth: 40, fontStyle: 'bold' },
        9: { cellWidth: 50, fontSize: 6.5 },
      },
      alternateRowStyles: { fillColor: ROW_GRAY },
      didParseCell: function (data) {
        // Highlight returned rentals with a subtle green tint in date col
        if (data.section === 'body' && data.column.index === 6) {
          const row = filtered[data.row.index]
          if (row.date_returned) {
            data.cell.styles.textColor = [46, 125, 50]
            data.cell.styles.fontStyle = 'bold'
          }
        }
      },
    })
  }

  // ── Footer ─────────────────────────────────────────────
  const totalPages = doc.internal.getNumberOfPages()
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i)
    doc.setDrawColor(...CAT_YELLOW)
    doc.setLineWidth(1)
    doc.line(margin, pageHeight - 14, pageWidth - margin, pageHeight - 14)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.setTextColor(150, 150, 150)
    doc.text(
      'OE Construction Corp \u00B7 Confidential Rental History \u00B7 Generated ' + dateStr,
      pageWidth / 2,
      pageHeight - 10,
      { align: 'center' }
    )
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 10, { align: 'right' })
  }

  const filename = `OE_Rental_History_${formatFilenameDate(startDate)}_to_${formatFilenameDate(endDate)}.pdf`
  doc.save(filename)
}

/**
 * Generate a Rental History Excel workbook styled to match the PDF report:
 * same header block, yellow rule, dark section bar, columns, alternating rows,
 * green returned dates, and footer. All cells wrap text. Same date-range
 * filter as the PDF.
 *
 * exceljs is loaded on demand so it isn't part of the initial app bundle.
 *
 * @returns {Promise<number>} count of rentals exported
 */
export async function generateRentalSpreadsheet(allRentals, startDate, endDate) {
  const { default: ExcelJS } = await import('exceljs')

  const filtered = filterRentalsByDateRange(allRentals, startDate, endDate)
  const today = new Date()
  const dateStr = formatDate(today)
  const rangeStr = `${formatDate(startDate)} — ${formatDate(endDate)}`

  const argb = (rgb) => 'FF' + rgb.map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase()
  const FONT = 'Arial'
  const fill = (rgb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: argb(rgb) } })
  const gridBorder = { style: 'thin', color: { argb: argb([220, 220, 220]) } }
  const cellBorder = { top: gridBorder, left: gridBorder, bottom: gridBorder, right: gridBorder }

  const columns = [
    { header: 'EQUIPMENT', width: 28 },
    { header: 'VENDOR', width: 18 },
    { header: 'AGR #', width: 12 },
    { header: 'ID #', width: 10 },
    { header: 'JOB', width: 14 },
    { header: 'DATE OUT', width: 11 },
    { header: 'RETURNED', width: 11 },
    { header: 'AUTH', width: 12 },
    { header: 'DURATION', width: 11 },
    { header: 'NOTES', width: 42 },
  ]
  const lastCol = columns.length
  const DATE_COLS = [6, 7]
  const RETURNED_COL = 7
  const NOTES_COL = 10

  const wb = new ExcelJS.Workbook()
  wb.creator = 'OE Maintenance Hub'
  wb.created = today

  const HEADER_ROW = 6
  const ws = wb.addWorksheet('Rental History', {
    views: [{ state: 'frozen', ySplit: HEADER_ROW, showGridLines: false }],
    pageSetup: {
      paperSize: 1, // Letter
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      printTitlesRow: `${HEADER_ROW}:${HEADER_ROW}`,
      margins: { left: 0.6, right: 0.6, top: 0.5, bottom: 0.75, header: 0.3, footer: 0.3 },
    },
    headerFooter: {
      oddFooter:
        `&C&"Arial"&7&K969696OE Construction Corp \u00B7 Confidential Rental History \u00B7 Generated ${dateStr}` +
        '&R&"Arial"&7&K969696Page &P of &N',
    },
  })
  ws.columns = columns.map((c) => ({ width: c.width }))

  // ── Header block (rows 1-2) ───────────────────────────
  ws.mergeCells(1, 1, 2, 5)
  const title = ws.getCell(1, 1)
  title.value = 'OE Construction Corp'
  title.font = { name: FONT, size: 20, bold: true, color: { argb: argb(BLACK) } }
  title.alignment = { vertical: 'middle', horizontal: 'left' }

  ws.mergeCells(1, 6, 1, lastCol)
  const subtitle = ws.getCell(1, 6)
  subtitle.value = 'Rental History Report'
  subtitle.font = { name: FONT, size: 10, color: { argb: argb([100, 100, 100]) } }
  subtitle.alignment = { vertical: 'bottom', horizontal: 'right' }

  ws.mergeCells(2, 6, 2, lastCol)
  const range = ws.getCell(2, 6)
  range.value = rangeStr
  range.font = { name: FONT, size: 11, bold: true, color: { argb: argb(BLACK) } }
  range.alignment = { vertical: 'top', horizontal: 'right' }
  ws.getRow(1).height = 18
  ws.getRow(2).height = 18

  // ── Yellow rule (row 3) + spacer (row 4) ──────────────
  ws.getRow(3).height = 5
  for (let c = 1; c <= lastCol; c++) ws.getCell(3, c).fill = fill(CAT_YELLOW)
  ws.getRow(4).height = 8

  // ── Section bar (row 5) ───────────────────────────────
  ws.mergeCells(5, 1, 5, lastCol)
  const bar = ws.getCell(5, 1)
  bar.value = `RENTAL HISTORY — ${filtered.length} RENTAL${filtered.length !== 1 ? 'S' : ''}`
  bar.font = { name: FONT, size: 9, bold: true, color: { argb: argb(WHITE) } }
  bar.fill = fill(DARK_GRAY)
  bar.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
  ws.getRow(5).height = 20

  // ── Column headers (row 6) ────────────────────────────
  const headRow = ws.getRow(HEADER_ROW)
  columns.forEach((c, i) => {
    const cell = headRow.getCell(i + 1)
    cell.value = c.header
    cell.font = { name: FONT, size: 8, bold: true, color: { argb: argb([80, 80, 80]) } }
    cell.alignment = { vertical: 'bottom', horizontal: 'left', wrapText: true }
    cell.border = { bottom: gridBorder }
  })
  headRow.height = 18

  // ── Data rows ─────────────────────────────────────────
  if (filtered.length === 0) {
    const r = HEADER_ROW + 1
    ws.mergeCells(r, 1, r, lastCol)
    const empty = ws.getCell(r, 1)
    empty.value = 'No rentals in the selected date range.'
    empty.font = { name: FONT, size: 10, italic: true, color: { argb: argb([150, 150, 150]) } }
    empty.alignment = { horizontal: 'center', vertical: 'middle' }
    ws.getRow(r).height = 30
  } else {
    filtered.forEach((r, idx) => {
      const row = ws.getRow(HEADER_ROW + 1 + idx)
      row.values = [
        r.equipment || '',
        r.vendor || '',
        r.agreement_num || '',
        r.id_num || '',
        r.job || '',
        toCellDate(r.date_out),
        toCellDate(r.date_returned || r.billed_thru) || '—',
        r.authorized_by || '',
        r.duration || '',
        r.notes || '',
      ]
      const striped = idx % 2 === 1
      for (let c = 1; c <= lastCol; c++) {
        const cell = row.getCell(c)
        cell.font = {
          name: FONT,
          size: c === NOTES_COL ? 8 : 9,
          bold: c === 1,
          color: { argb: argb([40, 40, 40]) },
        }
        cell.alignment = { vertical: 'top', horizontal: 'left', wrapText: true }
        cell.border = cellBorder
        if (striped) cell.fill = fill(ROW_GRAY)
        if (DATE_COLS.includes(c) && cell.value instanceof Date) cell.numFmt = 'm/d/yyyy'
      }
      if (r.date_returned) {
        const ret = row.getCell(RETURNED_COL)
        ret.font = { name: FONT, size: 9, bold: true, color: { argb: argb([46, 125, 50]) } }
      }
    })
    ws.autoFilter = {
      from: { row: HEADER_ROW, column: 1 },
      to: { row: HEADER_ROW + filtered.length, column: lastCol },
    }
  }

  const filename = `OE_Rental_History_${formatFilenameDate(startDate)}_to_${formatFilenameDate(endDate)}.xlsx`
  const buffer = await wb.xlsx.writeBuffer()
  downloadBlob(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    filename
  )

  return filtered.length
}

function toCellDate(str) {
  if (!str) return ''
  return parseRentalDate(str) || str
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// ── Helpers ────────────────────────────────────────────

function filterRentalsByDateRange(rentals, startDate, endDate) {
  if (!startDate || !endDate) return rentals
  const start = startDate.getTime()
  const end = endDate.getTime()

  return rentals.filter((r) => {
    const out = parseRentalDate(r.date_out)
    const returned = parseRentalDate(r.date_returned)

    if (!out) return false

    // Rental overlaps the range if:
    //   - it started before the range ended AND
    //   - it returned after the range started (or is still active)
    const outTime = out.getTime()
    const returnedTime = returned ? returned.getTime() : Date.now()

    return outTime <= end && returnedTime >= start
  })
}

function parseRentalDate(str) {
  if (!str) return null
  // Try MM/DD/YYYY, M/D/YYYY, YYYY-MM-DD
  const slashMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/)
  if (slashMatch) {
    let [, m, d, y] = slashMatch
    y = y.length === 2 ? `20${y}` : y
    return new Date(Number(y), Number(m) - 1, Number(d))
  }
  const isoMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (isoMatch) {
    const [, y, m, d] = isoMatch
    return new Date(Number(y), Number(m) - 1, Number(d))
  }
  const parsed = new Date(str)
  return isNaN(parsed.getTime()) ? null : parsed
}

function formatDate(d) {
  if (!d) return ''
  return `${d.getMonth() + 1}/${d.getDate().toString().padStart(2, '0')}/${d.getFullYear()}`
}

function formatFilenameDate(d) {
  if (!d) return ''
  return `${d.getMonth() + 1}-${d.getDate().toString().padStart(2, '0')}-${d.getFullYear()}`
}
