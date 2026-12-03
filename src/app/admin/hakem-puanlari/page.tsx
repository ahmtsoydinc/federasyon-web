'use client'
import { useState, useEffect } from 'react'

interface JudgeScoreRow {
  id: number
  kafesNo: number
  bilezik: string | null
  puan: string
  gucluYanlar: string | null
  tavsiyeler: string | null
  kusurlar: string | null
  odul: string | null
  eleme: number
  elemeNot: string | null
  createdAt: string
  hakem: { id: number; name: string; email: string }
  animal: { animalType: string; species: string; color: string; braceletNumber: string | null } | null
}

interface Competition { id: number; name: string }

const TYPE_LABELS: Record<string, string> = {
  TAVUK: 'Tavuk', HOROZ: 'Horoz', ORDEK: 'Ordek', GUVERCIN: 'Guvercin',
  TAVSAN: 'Tavsan', KAZ: 'Kaz', HINDI: 'Hindi', BILDIRCIN: 'Bildircin',
}

function exportToExcel(scores: JudgeScoreRow[], compName: string) {
  const headers = ['Kafes No', 'Hayvan Turu', 'Irk', 'Renk', 'Bilezik', 'Hakem Adi', 'Hakem Email', 'Puan', 'Eleme', 'Eleme Notu', 'Odul', 'Guclu Yanlar', 'Tavsiyeler', 'Kusurlar', 'Tarih']
  const rows = scores.map(r => [
    r.kafesNo,
    r.animal ? (TYPE_LABELS[r.animal.animalType] || r.animal.animalType) : '',
    r.animal?.species || '',
    r.animal?.color || '',
    r.bilezik || '',
    r.hakem.name,
    r.hakem.email,
    r.puan,
    r.eleme ? 'Evet' : 'Hayir',
    r.elemeNot || '',
    r.odul || '',
    r.gucluYanlar || '',
    r.tavsiyeler || '',
    r.kusurlar || '',
    new Date(r.createdAt).toLocaleString('tr-TR'),
  ])

  const csvContent = [headers, ...rows]
    .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n')

  const blob = new Blob(['﻿' + csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  const fileName = `hakem-puanlari-${compName.replace(/\s+/g, '-')}-${new Date().toISOString().slice(0,10)}.csv`
  a.href = url
  a.download = fileName
  a.click()
  URL.revokeObjectURL(url)
}

export default function HakemPuanlariPage() {
  const [competitions, setCompetitions] = useState<Competition[]>([])
  const [selectedCompId, setSelectedCompId] = useState<string>('')
  const [scores, setScores] = useState<JudgeScoreRow[]>([])
  const [loading, setLoading] = useState(false)
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [expanded, setExpanded] = useState<number | null>(null)
  const [transferring, setTransferring] = useState(false)
  const [transferResult, setTransferResult] = useState<{ updated: number; skipped: number } | null>(null)

  useEffect(() => {
    fetch('/api/competitions/active-all')
      .then(r => r.json())
      .then(d => {
        const c: Competition[] = d.competitions || []
        setCompetitions(c)
        if (c.length === 1) setSelectedCompId(String(c[0].id))
      })
  }, [])

  useEffect(() => {
    if (!selectedCompId) return
    setLoading(true)
    setTransferResult(null)
    fetch(`/api/admin/hakem-scores?competitionId=${selectedCompId}`)
      .then(r => r.json())
      .then(d => { setScores(Array.isArray(d) ? d : []); setLoading(false) })
      .catch(() => setLoading(false))
  }, [selectedCompId])

  const handleDelete = async (row: JudgeScoreRow) => {
    if (!confirm(`Kafes ${row.kafesNo} puani (${row.hakem.name}) silinsin mi? Bu kafesi tekrar aktif eder.`)) return
    setDeletingId(row.id)
    await fetch(`/api/admin/hakem-scores?kafesNo=${row.kafesNo}&competitionId=${selectedCompId}`, { method: 'DELETE' })
    setScores(prev => prev.filter(s => s.id !== row.id))
    setDeletingId(null)
  }

  const handleTransfer = async () => {
    const elenme = scores.filter(s => s.eleme).length
    const msg = `${scores.length} hakem puani uye hesaplarina aktarilacak.\n` +
      (elenme > 0 ? `(${elenme} eleme kaydi dahil)\n` : '') +
      `\nUyelerin yarisma-kayit sayfasinda puanlari gorunur hale gelecek.\nDevam etmek istiyor musunuz?`
    if (!confirm(msg)) return

    setTransferring(true)
    setTransferResult(null)
    try {
      const res = await fetch('/api/admin/hakem-scores/transfer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ competitionId: selectedCompId }),
      })
      const data = await res.json()
      if (res.ok) {
        setTransferResult({ updated: data.updated, skipped: data.skipped })
      } else {
        alert('Hata: ' + (data.error || 'Aktarim basarisiz'))
      }
    } catch {
      alert('Baglanti hatasi')
    }
    setTransferring(false)
  }

  const selectedComp = competitions.find(c => String(c.id) === selectedCompId)

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-800 mb-6">Hakem Puanlari</h1>

      <div className="mb-5 flex items-center gap-3 flex-wrap">
        <select
          value={selectedCompId}
          onChange={e => setSelectedCompId(e.target.value)}
          className="border border-gray-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-400"
        >
          <option value="">Yarisma secin</option>
          {competitions.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>

        {scores.length > 0 && selectedComp && (
          <>
            <button
              onClick={() => exportToExcel(scores, selectedComp.name)}
              className="flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                <polyline points="7 10 12 15 17 10"/>
                <line x1="12" y1="15" x2="12" y2="3"/>
              </svg>
              Excel Indir ({scores.length} kayit)
            </button>

            <button
              onClick={handleTransfer}
              disabled={transferring}
              className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 11 12 14 22 4"/>
                <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
              </svg>
              {transferring ? 'Aktariliyor...' : 'Onayla ve Uyelere Aktar'}
            </button>
          </>
        )}
      </div>

      {transferResult && (
        <div className="mb-5 bg-green-50 border border-green-200 rounded-xl px-4 py-3 flex items-center gap-3">
          <span className="text-green-700 text-xl">✓</span>
          <div>
            <p className="text-sm font-semibold text-green-800">
              {transferResult.updated} hayvanin puani basariyla aktarildi!
            </p>
            {transferResult.skipped > 0 && (
              <p className="text-xs text-green-600 mt-0.5">
                {transferResult.skipped} kayit atlandi (kafes numarasi eslesmeyen)
              </p>
            )}
            <p className="text-xs text-green-600 mt-0.5">
              Uyeler artik kendi puanlarini yarisma sayfasinda gorebilir.
            </p>
          </div>
        </div>
      )}

      {loading && <p className="text-sm text-gray-500">Yukleniyor...</p>}

      {!loading && selectedCompId && scores.length === 0 && (
        <div className="text-center py-16 text-gray-400">
          <div className="text-4xl mb-2">📋</div>
          <p className="text-sm">Bu yarisma icin henuz puan girilmemis</p>
        </div>
      )}

      {scores.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="bg-blue-50 px-4 py-2.5 flex items-center gap-4 border-b border-blue-100">
            <span className="text-xs font-semibold text-blue-700">Toplam: {scores.length} kafes</span>
            <span className="text-xs text-blue-600">Hakem: {new Set(scores.map(s => s.hakem.id)).size}</span>
            {scores.filter(s => s.eleme).length > 0 && (
              <span className="text-xs text-red-600">{scores.filter(s => s.eleme).length} eleme</span>
            )}
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50">
                {['Kafes', 'Hayvan', 'Hakem', 'Puan', 'Durum', 'Islem'].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {scores.map(row => (
                <>
                  <tr
                    key={row.id}
                    className="border-b border-gray-50 hover:bg-gray-50 cursor-pointer"
                    onClick={() => setExpanded(expanded === row.id ? null : row.id)}
                  >
                    <td className="px-4 py-3">
                      <span className="font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-lg">{row.kafesNo}</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600">
                      {row.animal ? `${TYPE_LABELS[row.animal.animalType] || row.animal.animalType} - ${row.animal.species}` : '-'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-xs font-semibold text-gray-800">{row.hakem.name}</div>
                      <div className="text-xs text-gray-400">{row.hakem.email}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`font-bold text-sm px-2 py-0.5 rounded-lg ${row.puan.startsWith('Op') ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700'}`}>
                        {row.puan}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {Boolean(row.eleme) && <span className="text-xs bg-red-100 text-red-600 px-2 py-0.5 rounded-lg font-medium">Eleme</span>}
                      {row.odul && <span className="text-xs bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded-lg ml-1">Odul: {row.odul}</span>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={e => { e.stopPropagation(); handleDelete(row) }}
                        disabled={deletingId === row.id}
                        className="text-xs text-red-600 hover:underline disabled:opacity-50"
                      >
                        {deletingId === row.id ? '...' : 'Sifirla'}
                      </button>
                    </td>
                  </tr>
                  {expanded === row.id && (
                    <tr key={`${row.id}-d`} className="bg-blue-50">
                      <td colSpan={6} className="px-4 py-3">
                        <div className="grid grid-cols-3 gap-3 text-xs">
                          {row.bilezik && <div><div className="font-semibold text-gray-600 mb-0.5">Bilezik</div><div>{row.bilezik}</div></div>}
                          {row.gucluYanlar && <div><div className="font-semibold text-gray-600 mb-0.5">Guclu Yanlar</div><div className="text-gray-700">{row.gucluYanlar}</div></div>}
                          {row.tavsiyeler && <div><div className="font-semibold text-gray-600 mb-0.5">Tavsiyeler</div><div className="text-gray-700">{row.tavsiyeler}</div></div>}
                          {row.kusurlar && <div><div className="font-semibold text-gray-600 mb-0.5">Kusurlar</div><div className="text-gray-700">{row.kusurlar}</div></div>}
                          {row.elemeNot && <div className="col-span-2"><div className="font-semibold text-red-600 mb-0.5">Eleme Notu</div><div className="text-red-700">{row.elemeNot}</div></div>}
                        </div>
                      </td>
                    </tr>
                  )}
                </>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
