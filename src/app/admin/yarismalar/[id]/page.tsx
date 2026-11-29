'use client'

import { useEffect, useState, useCallback } from 'react'
import { useParams } from 'next/navigation'

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  pending: { label: 'Bekliyor', color: 'bg-amber-50 text-amber-700' },
  assoc_approved: { label: 'Başkan Onaylı', color: 'bg-blue-50 text-blue-700' },
  fed_approved: { label: 'Fed. Onaylı', color: 'bg-green-50 text-green-700' },
  rejected: { label: 'Reddedildi', color: 'bg-red-50 text-red-700' },
}

const TYPE_LABELS: Record<string, string> = {
  TAVUK: 'Tavuk', HOROZ: 'Horoz', ORDEK: 'Ördek', GUVERCIN: 'Güvercin',
  TAVSAN: 'Tavşan', KAZ: 'Kaz', HINDI: 'Hindi', BILDIRCIN: 'Bıldırcın',
}

interface Animal {
  id: number; animalType: string; breed: string | null; gender: string | null
  species: string; color: string; braceletYear: number | null; braceletNumber: string | null
  chipNumber: string | null; status: string; cageNumber: number | null
  individualScore: number | null; awards: string; entryType: string
  member: { id: number; name: string; phone: string | null; association: { id: number; name: string } }
  collectionGroup: { id: number; groupNumber: number; groupScore: number | null } | null
}

interface AwardType { id: number; name: string }

interface EditForm {
  animalType: string; breed: string; gender: string; species: string; color: string
  braceletYear: string; braceletNumber: string; chipNumber: string; cageNumber: string; status: string
  entryType?: string
  collectionGroupId?: string
}

export default function YarismaDetailPage() {
  const { id } = useParams()
  const [tab, setTab] = useState<'hayvanlar' | 'puanlar' | 'kafes'>('hayvanlar')
  const [animals, setAnimals] = useState<Animal[]>([])
  const [awards, setAwards] = useState<AwardType[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [assigning, setAssigning] = useState(false)
  const [assignResult, setAssignResult] = useState<string | null>(null)
  const [scores, setScores] = useState<Record<number, { score: string; groupScore: string; selectedAwards: string[] }>>({})
  const [saving, setSaving] = useState<number | null>(null)
  const [exporting, setExporting] = useState(false)
  // Koleksiyon dönüşüm state
  const [convertAnimal, setConvertAnimal] = useState<Animal | null>(null)
  const [convertGroups, setConvertGroups] = useState<any[]>([])
  const [convertGroupId, setConvertGroupId] = useState<string>("")
  const [converting, setConverting] = useState(false)

  // Rol kontrolü
  const [userRole, setUserRole] = useState<string | null>(null)
  const canEdit = userRole === 'superadmin' || userRole === 'editor'

  // Düzenleme modal
  const [editingAnimal, setEditingAnimal] = useState<Animal | null>(null)
  const [editForm, setEditForm] = useState<EditForm | null>(null)
  const [editSaving, setEditSaving] = useState(false)

  useEffect(() => {
    fetch('/api/auth/me').then(r => r.json()).then(d => setUserRole(d.user?.role ?? null))
  }, [])

  const fetchAnimals = useCallback(() => {
    setLoading(true)
    const params = new URLSearchParams({ competitionId: String(id) })
    if (statusFilter !== 'all') params.set('status', statusFilter)
    if (search) params.set('search', search)
    fetch(`/api/competition-animals?${params}`)
      .then(r => r.json())
      .then((data: Animal[]) => {
        setAnimals(data)
        const s: typeof scores = {}
        data.forEach(a => {
          s[a.id] = {
            score: a.individualScore !== null ? String(a.individualScore) : '',
            groupScore: a.collectionGroup?.groupScore !== null ? String(a.collectionGroup?.groupScore ?? '') : '',
            selectedAwards: (() => { try { return JSON.parse(a.awards) } catch { return [] } })(),
          }
        })
        setScores(s)
      })
      .finally(() => setLoading(false))
  }, [id, statusFilter, search])

  useEffect(() => { fetchAnimals() }, [fetchAnimals])
  useEffect(() => {
    fetch('/api/award-types').then(r => r.json()).then(setAwards)
  }, [])

  const handleFedApprove = async (animalId: number) => {
    await fetch(`/api/competition-animals/${animalId}/fed-approve`, { method: 'POST' })
    fetchAnimals()
  }

  const handleReject = async (animalId: number) => {
    const note = prompt('Red nedeni (opsiyonel):') ?? ''
    await fetch(`/api/competition-animals/${animalId}/reject`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note }),
    })
    fetchAnimals()
  }

  const handleBulkApprove = async () => {
    const toApprove = animals.filter(a => a.status === 'assoc_approved')
    await Promise.all(toApprove.map(a => fetch(`/api/competition-animals/${a.id}/fed-approve`, { method: 'POST' })))
    fetchAnimals()
  }

  const handleCageAssign = async () => {
    if (!confirm('Kafes ataması yapılsın mı? Mevcut atamalar sıfırlanacak.')) return
    setAssigning(true)
    setAssignResult(null)
    const res = await fetch(`/api/cage-assignment/${id}`, { method: 'POST' })
    const data = await res.json()
    setAssignResult(data.assigned ? `${data.assigned} hayvana kafes atandı.` : (data.error || 'Hata oluştu'))
    setAssigning(false)
    fetchAnimals()
  }

  const handleCageSwap = async (animal: any, newCage: number) => {
    if (!newCage || newCage === animal.cageNumber) return
    const target = animals.find((a: any) => a.cageNumber === newCage)
    await fetch(`/api/competition-animals/${animal.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cageNumber: newCage }),
    })
    if (target && target.id !== animal.id) {
      await fetch(`/api/competition-animals/${target.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cageNumber: animal.cageNumber }),
      })
    }
    fetchAnimals()
  }

  const handleSaveScore = async (animal: Animal) => {
    setSaving(animal.id)
    const s = scores[animal.id]
    await fetch(`/api/competition-animals/${animal.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        individualScore: s?.score !== '' ? Number(s?.score) : null,
        awards: s?.selectedAwards || [],
      }),
    })
    if (animal.collectionGroup && s?.groupScore !== '') {
      await fetch(`/api/collection-groups/${animal.collectionGroup.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ groupScore: Number(s?.groupScore) }),
      })
    }
    setSaving(null)
    fetchAnimals()
  }

  const toggleAward = (animalId: number, awardName: string) => {
    setScores(prev => {
      const current = prev[animalId]?.selectedAwards || []
      const updated = current.includes(awardName)
        ? current.filter(a => a !== awardName)
        : [...current, awardName]
      return { ...prev, [animalId]: { ...prev[animalId], selectedAwards: updated } }
    })
  }

  const openEdit = (animal: Animal) => {
    setEditingAnimal(animal)
    setEditForm({
      animalType: animal.animalType,
      breed: animal.breed ?? '',
      gender: animal.gender ?? '',
      species: animal.species,
      color: animal.color,
      braceletYear: animal.braceletYear ? String(animal.braceletYear) : '',
      braceletNumber: animal.braceletNumber ?? '',
      chipNumber: animal.chipNumber ?? '',
      cageNumber: animal.cageNumber ? String(animal.cageNumber) : '',
      status: animal.status,
      entryType: (animal as any).entryType ?? 'SINGLE',
      collectionGroupId: (animal as any).collectionGroupId ? String((animal as any).collectionGroupId) : '',
    })
    fetch(`/api/collection-groups?competitionId=${id}`).then(r => r.json()).then(data => {
      setConvertGroups(Array.isArray(data) ? data : [])
    }).catch(() => setConvertGroups([]))
  }

  const handleEditSave = async () => {
    if (!editingAnimal || !editForm) return
    setEditSaving(true)
    await fetch(`/api/competition-animals/${editingAnimal.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        animalType: editForm.animalType,
        breed: editForm.breed || null,
        gender: editForm.gender || null,
        species: editForm.species,
        color: editForm.color,
        braceletYear: editForm.braceletYear || null,
        braceletNumber: editForm.braceletNumber || null,
        chipNumber: editForm.chipNumber || null,
        cageNumber: editForm.cageNumber ? parseInt(editForm.cageNumber) : null,
        status: editForm.status,
        entryType: (editForm as any).entryType,
        collectionGroupId: (editForm as any).collectionGroupId ? parseInt((editForm as any).collectionGroupId) : null,
      }),
    })
    setEditSaving(false)
    setEditingAnimal(null)
    setEditForm(null)
    fetchAnimals()
  }

  const handleDelete = async (animal: Animal) => {
    if (!confirm(`"${TYPE_LABELS[animal.animalType] || animal.animalType} — ${animal.species} / ${animal.color}" kaydını kalıcı silmek istiyor musunuz?`)) return
    await fetch(`/api/competition-animals/${animal.id}`, { method: 'DELETE' })
    fetchAnimals()
  }

  const handleExport = async () => {
    setExporting(true)
    const res = await fetch(`/api/competitions/${id}/export`)
    if (res.ok) {
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      const cd = res.headers.get('Content-Disposition') || ''
      const match = cd.match(/filename\*=UTF-8''(.+)/)
      a.download = match ? decodeURIComponent(match[1]) : 'yarisma-sonuclari.xlsx'
      a.click()
      URL.revokeObjectURL(url)
    }
    setExporting(false)
  }

  const assocApprovedCount = animals.filter(a => a.status === 'assoc_approved').length

  // Koleksiyona çevir - modal aç
  const openConvertModal = async (animal: Animal) => {
    setConvertAnimal(animal)
    setConvertGroupId('')
    try {
      const res = await fetch(`/api/collection-groups?competitionId=${id}`)
      const data = await res.json()
      const available = Array.isArray(data) ? data.filter((g: any) => (g.animals?.length ?? 0) < 4) : []
      setConvertGroups(available)
    } catch {
      setConvertGroups([])
    }
  }

  // Teke çevir
  const handleConvertToSingle = async (animalId: number) => {
    if (!confirm('Bu hayvanı koleksiyondan çıkarıp Teke çevirmek istiyor musunuz?')) return
    try {
      await fetch(`/api/competition-animals/${animalId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entryType: 'SINGLE', collectionGroupId: null }),
      })
      fetchAnimals()
    } catch {
      alert('Hata oluştu')
    }
  }

  // Koleksiyona çevir - kaydet
  const handleConvertToCollection = async () => {
    if (!convertAnimal) return
    setConverting(true)
    try {
      let groupId: number | null = convertGroupId ? parseInt(convertGroupId) : null
      if (!groupId) {
        const res = await fetch('/api/collection-groups', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ competitionId: id, memberId: convertAnimal.member.id }),
        })
        const data = await res.json()
        if (!res.ok) { alert(data.error || 'Grup oluşturulamadı'); setConverting(false); return }
        groupId = data.id
      }
      const res2 = await fetch(`/api/competition-animals/${convertAnimal.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entryType: 'COLLECTION', collectionGroupId: groupId }),
      })
      if (!res2.ok) { const d = await res2.json(); alert(d.error || 'Dönüştürme başarısız') }
      else { setConvertAnimal(null); fetchAnimals() }
    } catch { alert('Hata oluştu') }
    setConverting(false)
  }


  return (
    <div>
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <h1 className="text-2xl font-bold text-gray-800">Yarışma Yönetimi</h1>
        <div className="flex gap-2 text-sm">
          <span className="bg-gray-100 text-gray-600 px-3 py-1.5 rounded-lg">{animals.length} hayvan</span>
          <button onClick={handleExport} disabled={exporting}
            className="bg-green-600 hover:bg-green-700 text-white font-medium px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50">
            {exporting ? '...' : '📥 Excel İndir'}
          </button>
        </div>
      </div>

      {/* Sekmeler */}
      <div className="flex border-b border-gray-200 mb-6">
        {(['hayvanlar', 'puanlar', 'kafes'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${tab === t ? 'border-primary-600 text-primary-700' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
            {t === 'hayvanlar' ? 'Hayvan Listesi' : t === 'puanlar' ? 'Puan & Ödül' : 'Kafes Atama'}
          </button>
        ))}
      </div>

      {/* ── Hayvan Listesi ── */}
      {tab === 'hayvanlar' && (
        <div>
          <div className="flex flex-wrap gap-3 mb-4">
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Üye, dernek, ırk, renk veya kimlik ara..."
              className="px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-400 w-56" />
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
              className="px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-400">
              <option value="all">Tüm Durumlar</option>
              <option value="pending">Bekliyor</option>
              <option value="assoc_approved">Başkan Onaylı</option>
              <option value="fed_approved">Fed. Onaylı</option>
              <option value="rejected">Reddedildi</option>
            </select>
            {assocApprovedCount > 0 && (
              <button onClick={handleBulkApprove}
                className="bg-green-600 hover:bg-green-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors">
                Tümünü Fed. Onayla ({assocApprovedCount})
              </button>
            )}
          </div>

          {loading ? (
            <div className="py-12 text-center text-gray-400">Yükleniyor...</div>
          ) : animals.length === 0 ? (
            <div className="py-12 text-center text-gray-400">Kayıt bulunamadı.</div>
          ) : (
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
                  <tr>
                    <th className="px-4 py-3 text-left">Kafes</th>
                    <th className="px-4 py-3 text-left">Tür / Irk</th>
                    <th className="px-4 py-3 text-left">Cins / Renk</th>
                    <th className="px-4 py-3 text-left">Kimlik</th>
                    <th className="px-4 py-3 text-left">Üye / Dernek</th>
                    <th className="px-4 py-3 text-left">Durum</th>
                    <th className="px-4 py-3 text-left">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {animals.map(a => {
                    const st = STATUS_LABELS[a.status]
                    return (
                      <tr key={a.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 font-mono font-bold text-gray-700">
                          {a.cageNumber ?? '—'}
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-medium">{TYPE_LABELS[a.animalType] || a.animalType}</span>
                          {a.breed && <span className="text-gray-400 ml-1 text-xs">({a.breed === 'DEV' ? 'Dev' : 'Cüce'})</span>}
                          {a.entryType === 'COLLECTION' && a.collectionGroup && (
                            <span className="ml-1 text-xs bg-purple-50 text-purple-700 px-1.5 py-0.5 rounded">
                              Kol.{a.collectionGroup.groupNumber}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-gray-600">
                          <div>{a.species}</div>
                          <div className="text-xs text-gray-400">{a.color}</div>
                        </td>
                        <td className="px-4 py-3 text-gray-600 text-xs">
                          {a.animalType === 'TAVSAN'
                            ? (a.chipNumber ? `Cip: ${a.chipNumber}` : '—')
                            : (a.braceletYear ? `${a.braceletYear}/${a.braceletNumber || '—'}` : '—')
                          }
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-gray-800">{a.member.name}</div>
                          <div className="text-xs text-gray-400">{a.member.association.name}</div>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`text-xs font-medium px-2 py-1 rounded-full ${st?.color}`}>{st?.label}</span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex gap-1 flex-wrap">
                            {a.status === 'assoc_approved' && (
                              <button onClick={() => handleFedApprove(a.id)}
                                className="text-xs bg-green-50 text-green-700 px-2 py-1 rounded hover:bg-green-100">Onayla</button>
                            )}
                            {(a.status === 'pending' || a.status === 'assoc_approved') && (
                              <button onClick={() => handleReject(a.id)}
                                className="text-xs bg-red-50 text-red-700 px-2 py-1 rounded hover:bg-red-100">Reddet</button>
                            )}
                            {canEdit && (
                              <>
                                <button onClick={() => openEdit(a)}
                                  className="text-xs bg-blue-50 text-blue-700 px-2 py-1 rounded hover:bg-blue-100">Düzenle</button>
                                <button onClick={() => handleDelete(a)}
                                  className="text-xs bg-red-50 text-red-600 px-2 py-1 rounded hover:bg-red-100">Sil</button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── Puan & Ödül ── */}
      {tab === 'puanlar' && (
        <div className="space-y-3">
          {animals.filter(a => a.status === 'fed_approved').length === 0 ? (
            <div className="py-12 text-center text-gray-400">Federasyon onaylı hayvan bulunmuyor.</div>
          ) : (
            animals.filter(a => a.status === 'fed_approved').map(a => {
              const s = scores[a.id] || { score: '', groupScore: '', selectedAwards: [] }
              return (
                <div key={a.id} className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                    <div>
                      <div className="font-bold text-gray-800">
                        {a.cageNumber ? `Kafes ${a.cageNumber} — ` : ''}{TYPE_LABELS[a.animalType]} {a.breed === 'DEV' ? '(Dev)' : a.breed === 'CUCE' ? '(Cüce)' : ''}
                      </div>
                      <div className="text-sm text-gray-500">{a.species} / {a.color}</div>
                      {a.entryType === 'COLLECTION' && a.collectionGroup && (
                        <div className="text-xs text-purple-600 mt-0.5">Koleksiyon {a.collectionGroup.groupNumber}</div>
                      )}
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                        <span className="text-xs text-gray-700 flex items-center gap-1">
                          <span className="text-gray-400">👤</span>
                          <span className="font-medium">{a.member.name}</span>
                        </span>
                        <span className="text-xs text-gray-600 flex items-center gap-1">
                          <span className="text-gray-400">🏛</span>
                          {a.member.association.name}
                        </span>
                        {a.member.phone && (
                          <span className="text-xs text-gray-600 flex items-center gap-1">
                            <span className="text-gray-400">📞</span>
                            {a.member.phone}
                          </span>
                        )}
                      </div>
                    </div>
                    <button onClick={() => handleSaveScore(a)} disabled={saving === a.id}
                      className="bg-primary-600 hover:bg-primary-700 text-white text-sm font-medium px-4 py-1.5 rounded-lg disabled:opacity-50">
                      {saving === a.id ? 'Kaydediliyor...' : 'Kaydet'}
                    </button>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-4 mb-4">
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Bireysel Puan</label>
                      <input type="number" value={s.score}
                        onChange={e => setScores(prev => ({ ...prev, [a.id]: { ...prev[a.id], score: e.target.value } }))}
                        placeholder="0 - 100"
                        className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-400" />
                    </div>
                    {a.entryType === 'COLLECTION' && (
                      <div>
                        <label className="block text-xs font-medium text-gray-600 mb-1">Grup Puanı</label>
                        <input type="number" value={s.groupScore}
                          onChange={e => setScores(prev => ({ ...prev, [a.id]: { ...prev[a.id], groupScore: e.target.value } }))}
                          placeholder="Koleksiyon grup puanı"
                          className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-400" />
                      </div>
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-600 mb-2">Ödüller</p>
                    <div className="flex flex-wrap gap-2">
                      {awards.map(award => (
                        <label key={award.id} className="flex items-center gap-1.5 cursor-pointer">
                          <input type="checkbox" checked={s.selectedAwards.includes(award.name)}
                            onChange={() => toggleAward(a.id, award.name)}
                            className="w-3.5 h-3.5 text-primary-600" />
                          <span className="text-xs text-gray-700">{award.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>
      )}

      {/* ── Kafes Atama ── */}
      {tab === 'kafes' && (
        <div className="w-full">
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <h2 className="font-semibold text-gray-700 mb-2">Kafes Ataması</h2>
            <p className="text-sm text-gray-500 mb-4">
              Federasyon onaylı tüm hayvanlara otomatik kafes numarası atanır.
              Sıralama: Dev Horoz/Tavuk → Cüce → Güvercin → Bıldırcın → Tavşan → Ördek → Kaz
            </p>
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 mb-5 text-xs text-amber-800">
              Mevcut kafes atamaları sıfırlanacak ve yeniden atama yapılacak.
            </div>
            <button onClick={handleCageAssign} disabled={assigning}
              className="bg-primary-600 hover:bg-primary-700 text-white font-medium px-6 py-2.5 rounded-lg text-sm transition-colors disabled:opacity-50">
              {assigning ? 'Atama Yapılıyor...' : 'Kafes Ataması Yap'}
            </button>
            {assignResult && (
              <div className="mt-4 p-3 bg-green-50 border border-green-200 rounded-lg text-sm text-green-700">
                {assignResult}
              </div>
            )}
            {animals.filter(a => a.cageNumber !== null).length > 0 && (
              <div className="mt-6">
                <h3 className="text-sm font-medium text-gray-700 mb-3">Mevcut Kafes Atamaları</h3>
                <div className="space-y-1 max-h-64 overflow-y-auto">
                  {animals
                    .filter(a => a.cageNumber !== null)
                    .sort((a, b) => (a.cageNumber ?? 0) - (b.cageNumber ?? 0))
                    .map(a => (
                      <div key={a.id} className="flex items-center gap-3 text-xs py-1 border-b border-gray-50">
                        <input type="number" defaultValue={a.cageNumber ?? ''} onBlur={e => { const v = parseInt(e.target.value); if (v && v !== a.cageNumber) handleCageSwap(a, v) }} className="font-mono font-bold w-14 text-center text-gray-700 border border-gray-300 rounded px-1 py-0.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary-400" />
                        <span className="text-gray-600">{TYPE_LABELS[a.animalType]} {a.breed === 'DEV' ? '(Dev)' : a.breed === 'CUCE' ? '(C)' : ''}</span>
                        <span className="text-gray-400">{a.species} / {a.color}</span>
                        {a.entryType === 'COLLECTION' && a.collectionGroup && (
                          <span className="text-purple-500">Kol.{a.collectionGroup.groupNumber}</span>
                        )}
                        {canEdit && (
                          <button onClick={() => openEdit(a)}
                            className="ml-auto text-xs text-blue-600 hover:underline">Düzenle</button>
                        )}
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Düzenleme Modal ── */}
      {editingAnimal && editForm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <h2 className="font-semibold text-gray-800">Hayvan Bilgilerini Düzenle</h2>
              <button onClick={() => { setEditingAnimal(null); setEditForm(null) }}
                className="text-gray-400 hover:text-gray-600 text-xl font-bold">×</button>
            </div>
            <div className="px-6 py-5 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Tür</label>
                  <select value={editForm.animalType} onChange={e => setEditForm(f => f ? { ...f, animalType: e.target.value } : f)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-400">
                    {Object.entries(TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Irk</label>
                  <select value={editForm.breed} onChange={e => setEditForm(f => f ? { ...f, breed: e.target.value } : f)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-400">
                    <option value="">—</option>
                    <option value="DEV">Dev</option>
                    <option value="CUCE">Cüce</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Cinsiyet</label>
                  <select value={editForm.gender} onChange={e => setEditForm(f => f ? { ...f, gender: e.target.value } : f)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-400">
                    <option value="">—</option>
                    <option value="ERKEK">Erkek</option>
                    <option value="DISI">Dişi</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Durum</label>
                  <select value={editForm.status} onChange={e => setEditForm(f => f ? { ...f, status: e.target.value } : f)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-400">
                    <option value="pending">Bekliyor</option>
                    <option value="assoc_approved">Başkan Onaylı</option>
                    <option value="fed_approved">Fed. Onaylı</option>
                    <option value="rejected">Reddedildi</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Cins (Irk Adı)</label>
                <input value={editForm.species} onChange={e => setEditForm(f => f ? { ...f, species: e.target.value } : f)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-400" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Renk</label>
                <input value={editForm.color} onChange={e => setEditForm(f => f ? { ...f, color: e.target.value } : f)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-400" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Bilezik Yılı</label>
                  <input value={editForm.braceletYear} onChange={e => setEditForm(f => f ? { ...f, braceletYear: e.target.value } : f)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-400" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Bilezik No</label>
                  <input value={editForm.braceletNumber} onChange={e => setEditForm(f => f ? { ...f, braceletNumber: e.target.value } : f)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-400" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Çip No (Tavşan)</label>
                <input value={editForm.chipNumber} onChange={e => setEditForm(f => f ? { ...f, chipNumber: e.target.value } : f)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-400" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Kafes No</label>
                <input type="number" value={editForm.cageNumber} onChange={e => setEditForm(f => f ? { ...f, cageNumber: e.target.value } : f)}
                  placeholder="Manuel kafes numarası"
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-400" />
              </div>
            </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Kayıt Tipi</label>
                <div className="flex gap-2 mb-2">
                  <button type="button"
                    onClick={() => setEditForm(f => f ? { ...f, entryType: 'SINGLE', collectionGroupId: '' } as any : f)}
                    className={`flex-1 py-2 text-sm font-medium rounded-lg border transition-colors ${(editForm as any)?.entryType !== 'COLLECTION' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'}`}>Tek</button>
                  <button type="button"
                    onClick={() => setEditForm(f => f ? { ...f, entryType: 'COLLECTION' } as any : f)}
                    className={`flex-1 py-2 text-sm font-medium rounded-lg border transition-colors ${(editForm as any)?.entryType === 'COLLECTION' ? 'bg-purple-600 text-white border-purple-600' : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'}`}>Koleksiyon</button>
                </div>
                {(editForm as any)?.entryType === 'COLLECTION' && (
                  <select value={(editForm as any)?.collectionGroupId ?? ''}
                    onChange={e => setEditForm(f => f ? { ...f, collectionGroupId: e.target.value } as any : f)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-purple-400 bg-white">
                    <option value="">Yeni Koleksiyon Oluştur</option>
                    {convertGroups.filter((g: any) => (g.animals?.length ?? 0) < 4 || String(g.id) === (editForm as any)?.collectionGroupId).map((g: any) => (
                      <option key={g.id} value={g.id}>Kol. {g.groupNumber} — {g.animals?.length ?? 0}/4 hayvan</option>
                    ))}
                  </select>
                )}
              </div>
            <div className="px-6 py-4 border-t border-gray-100 flex justify-end gap-3">
              <button onClick={() => { setEditingAnimal(null); setEditForm(null) }}
                className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800">İptal</button>
              <button onClick={handleEditSave} disabled={editSaving}
                className="px-5 py-2 bg-primary-600 hover:bg-primary-700 text-white text-sm font-medium rounded-lg disabled:opacity-50">
                {editSaving ? 'Kaydediliyor...' : 'Kaydet'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Koleksiyona Çevir Modal */}
      {convertAnimal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6">
            <h3 className="font-bold text-lg text-gray-800 mb-1">Koleksiyona Çevir</h3>
            <p className="text-sm text-gray-500 mb-4">
              <span className="font-medium text-gray-700">{convertAnimal.member.name}</span>
              {' — '}{convertAnimal.species} / {convertAnimal.color}
            </p>
            <div className="mb-5">
              <label className="block text-xs font-medium text-gray-600 mb-1.5">Koleksiyon Grubu</label>
              <select value={convertGroupId} onChange={e => setConvertGroupId(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-purple-400 bg-white">
                <option value="">Yeni Koleksiyon Oluştur</option>
                {convertGroups.map((g: any) => (
                  <option key={g.id} value={g.id}>Kol. {g.groupNumber} — {g.animals?.length ?? 0}/4 hayvan</option>
                ))}
              </select>
              {convertGroups.length === 0 && (
                <p className="text-xs text-gray-400 mt-1">Uygun koleksiyon grubu yok; yeni oluşturulacak.</p>
              )}
            </div>
            <div className="flex gap-3">
              <button onClick={handleConvertToCollection} disabled={converting}
                className="flex-1 bg-purple-600 hover:bg-purple-700 text-white font-semibold py-2.5 rounded-xl text-sm disabled:opacity-50 transition-colors">
                {converting ? 'Çevriliyor…' : 'Koleksiyona Çevir'}
              </button>
              <button onClick={() => setConvertAnimal(null)}
                className="border border-gray-300 text-gray-600 px-5 py-2.5 rounded-xl text-sm hover:bg-gray-50 transition-colors">
                İptal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
