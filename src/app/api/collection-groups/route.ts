import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getMemberFromRequest } from '@/lib/memberAuth'
import { getTokenFromRequest } from '@/lib/auth'

export async function POST(req: NextRequest) {
  const adminUser = getTokenFromRequest(req)
  if (adminUser) {
    const { competitionId, memberId } = await req.json()
    if (!competitionId || !memberId) return NextResponse.json({ error: 'Yarışma ve üye ID zorunlu' }, { status: 400 })
    const lastGroup = await prisma.collectionGroup.findFirst({ where: { memberId: parseInt(memberId), competitionId: parseInt(competitionId) }, orderBy: { groupNumber: 'desc' } })
    const nextGroupNumber = (lastGroup?.groupNumber ?? 0) + 1
    const group = await prisma.collectionGroup.create({ data: { competitionId: parseInt(competitionId), memberId: parseInt(memberId), groupNumber: nextGroupNumber } })
    return NextResponse.json(group, { status: 201 })
  }
  const member = getMemberFromRequest(req)
  if (!member) return NextResponse.json({ error: 'Üye girişi gerekli' }, { status: 401 })
  const { competitionId } = await req.json()
  if (!competitionId) return NextResponse.json({ error: 'Yarışma ID zorunlu' }, { status: 400 })
  const lastGroup = await prisma.collectionGroup.findFirst({ where: { memberId: member.id, competitionId: parseInt(competitionId) }, orderBy: { groupNumber: 'desc' } })
  const nextGroupNumber = (lastGroup?.groupNumber ?? 0) + 1
  const group = await prisma.collectionGroup.create({ data: { competitionId: parseInt(competitionId), memberId: member.id, groupNumber: nextGroupNumber } })
  return NextResponse.json(group, { status: 201 })
}

export async function GET(req: NextRequest) {
  const adminUser = getTokenFromRequest(req)
  if (adminUser) {
    const { searchParams } = new URL(req.url)
    const competitionId = searchParams.get('competitionId')
    const groups = await prisma.collectionGroup.findMany({ where: { ...(competitionId && { competitionId: parseInt(competitionId) }) }, include: { animals: true }, orderBy: [{ memberId: 'asc' }, { groupNumber: 'asc' }] })
    return NextResponse.json(groups)
  }
  const member = getMemberFromRequest(req)
  if (!member) return NextResponse.json({ error: 'Yetkisiz' }, { status: 401 })
  const { searchParams } = new URL(req.url)
  const competitionId = searchParams.get('competitionId')
  const groups = await prisma.collectionGroup.findMany({ where: { memberId: member.id, ...(competitionId && { competitionId: parseInt(competitionId) }) }, include: { animals: true }, orderBy: { groupNumber: 'asc' } })
  return NextResponse.json(groups)
}
