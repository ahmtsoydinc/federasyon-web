import { NextRequest, NextResponse } from 'next/server'
import jwt from 'jsonwebtoken'
import { prisma } from '@/lib/prisma'
const SECRET = process.env.NEXTAUTH_SECRET || 'fed-secret'
function auth(req: NextRequest) {
  const t = req.cookies.get('admin_token')?.value
  if (!t) return null
  try { const p = jwt.verify(t, SECRET) as Record<string,unknown>; return (p.type==='admin'||p.role==='superadmin'||p.role==='editor') ? p : null } catch { return null }
}
export async function GET(req: NextRequest) {
  if (!auth(req)) return NextResponse.json({ error: 'Yetkisiz' }, { status: 401 })
  const { searchParams } = new URL(req.url)
  const competitionId = searchParams.get('competitionId')
  if (!competitionId) return NextResponse.json({ error: 'competitionId gerekli' }, { status: 400 })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scores = await (prisma as any).judgeScore.findMany({
    where: { competitionId: parseInt(competitionId) },
    include: { hakem: { select: { id:true, name:true, email:true } } },
    orderBy: { kafesNo: 'asc' },
  })
  const kafesNos = scores.map((s:{kafesNo:number}) => s.kafesNo)
  const animals = kafesNos.length ? await prisma.competitionAnimal.findMany({
    where: { competitionId: parseInt(competitionId), cageNumber: { in: kafesNos } },
    select: { cageNumber:true, animalType:true, species:true, color:true, braceletNumber:true },
  }) : []
  const aMap = new Map(animals.map(a => [a.cageNumber, a]))
  return NextResponse.json(scores.map((s:Record<string,unknown>) => ({ ...s, animal: aMap.get(s.kafesNo as number)||null })))
}
export async function DELETE(req: NextRequest) {
  if (!auth(req)) return NextResponse.json({ error: 'Yetkisiz' }, { status: 401 })
  const { searchParams } = new URL(req.url)
  const kafesNo = searchParams.get('kafesNo'); const competitionId = searchParams.get('competitionId')
  if (!kafesNo||!competitionId) return NextResponse.json({ error: 'kafesNo ve competitionId gerekli' }, { status: 400 })
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (prisma as any).judgeScore.delete({ where: { kafesNo_competitionId: { kafesNo:parseInt(kafesNo), competitionId:parseInt(competitionId) } } })
    return NextResponse.json({ success: true })
  } catch { return NextResponse.json({ error: 'Bulunamadi' }, { status: 404 }) }
}
