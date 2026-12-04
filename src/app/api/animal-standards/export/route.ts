import { NextRequest, NextResponse } from 'next/server'
import { getTokenFromRequest } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import * as XLSX from 'xlsx'

export async function GET(req: NextRequest) {
  const user = getTokenFromRequest(req)
  if (!user || !['superadmin', 'moderator'].includes(user.role)) {
    return NextResponse.json({ error: 'Yetkisiz' }, { status: 401 })
  }

  const standards = await (prisma as any).animalStandard.findMany({
    orderBy: [{ animalType: 'asc' }, { breed: 'asc' }, { species: 'asc' }],
  })

  const rows = standards.map((s: any) => ({
    AnimalType: s.animalType,
    Breed: s.breed ?? '',
    Species: s.species,
    Color: s.color,
  }))

  const ws = XLSX.utils.json_to_sheet(rows)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Standartlar')
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' })

  return new NextResponse(buf, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="hayvan-standartlari.xlsx"',
    },
  })
}
