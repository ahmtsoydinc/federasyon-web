import { NextRequest, NextResponse } from 'next/server'
import { getTokenFromRequest } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export async function POST(req: NextRequest) {
  const user = getTokenFromRequest(req)
  if (!user || !['superadmin', 'moderator'].includes(user.role)) {
    return NextResponse.json({ error: 'Yetkisiz' }, { status: 401 })
  }

  const { competitionId } = await req.json()
  if (!competitionId) {
    return NextResponse.json({ error: 'competitionId zorunludur' }, { status: 400 })
  }

  const compId = parseInt(String(competitionId))
  if (isNaN(compId)) return NextResponse.json({ error: 'Gecersiz ID' }, { status: 400 })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const judgeScores = await (prisma as any).judgeScore.findMany({
    where: { competitionId: compId },
  })

  let updated = 0
  let skipped = 0

  for (const js of judgeScores) {
    // Sayisal puan degeri cikart (ornek: "95", "Opus 97" -> 97)
    const match = js.puan.match(/\d+(\.\d+)?/)
    const numericPuan = match ? parseFloat(match[0]) : null

    // Bu kafese ait CompetitionAnimal bul
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const animal = await (prisma as any).competitionAnimal.findFirst({
      where: { cageNumber: js.kafesNo, competitionId: compId },
    })

    if (!animal) { skipped++; continue }

    // Mevcut awards dizisine hakemden gelen odulu ekle
    let currentAwards: string[] = []
    try { currentAwards = JSON.parse(animal.awards || '[]') } catch { /* empty */ }
    if (js.odul && !currentAwards.includes(js.odul)) {
      currentAwards.push(js.odul)
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (prisma as any).competitionAnimal.update({
      where: { id: animal.id },
      data: {
        individualScore: numericPuan,
        awards: JSON.stringify(currentAwards),
      },
    })

    updated++
  }

  return NextResponse.json({ updated, skipped, total: judgeScores.length })
}
