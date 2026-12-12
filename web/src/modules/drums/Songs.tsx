import { useState } from 'react'
import { Button, Empty, ErrorNote, Input, Loading } from '../../ui'
import type { SkillState } from './labels'
import { Chip, FieldLabel, SectionTitle, Sheet } from './parts'
import { addSong, deleteSong, friendly, updateSong, usePool, useSongs, type SongStatus } from './queries'

const MARK: Record<SkillState, string> = { done: '✓', in_progress: '◐', backlog: '○', passed_on: '○' }
const MARK_CLASS: Record<SkillState, string> = {
  done: 'text-emerald-400', in_progress: 'text-amber-300', backlog: 'text-zinc-500', passed_on: 'text-zinc-600',
}

export default function Songs() {
  const songs = useSongs()
  const [editing, setEditing] = useState<SongStatus | 'new' | null>(null)
  const ready = (songs.data ?? []).filter((s) => s.ready)
  const blocked = (songs.data ?? []).filter((s) => !s.ready)

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-zinc-50">Songs</h1>
        <Button variant="primary" size="sm" onClick={() => setEditing('new')}>+ Add song</Button>
      </header>

      <ErrorNote error={songs.error} />
      {songs.loading && !songs.data && <Loading />}
      {songs.data && songs.data.length === 0 && (
        <Empty>No songs yet. Add a song and the skills it needs to see where your skills lead.</Empty>
      )}

      {ready.length > 0 && <SongList title="Ready" songs={ready} onOpen={setEditing} />}
      {blocked.length > 0 && <SongList title="Blocked" songs={blocked} onOpen={setEditing} />}

      {editing !== null && (
        <SongSheet song={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={songs.reload} />
      )}
    </div>
  )
}

function SongList({ title, songs, onOpen }: { title: string; songs: SongStatus[]; onOpen: (s: SongStatus) => void }) {
  return (
    <section>
      <SectionTitle>{title}</SectionTitle>
      <div className="space-y-2">
        {songs.map((s) => (
          <button key={s.song_id} type="button" onClick={() => onOpen(s)}
            className="block w-full rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3 text-left hover:border-zinc-700">
            <div className={`font-semibold ${s.ready ? 'text-emerald-300' : 'text-zinc-100'}`}>
              {s.title}{s.artist ? <span className="font-normal text-zinc-500"> · {s.artist}</span> : null}
            </div>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
              {s.skills.length === 0 && <span className="text-zinc-500">no skills linked</span>}
              {s.skills.map((k) => (
                <span key={k.skill_id} className={MARK_CLASS[k.state]}>{MARK[k.state]} {k.name}</span>
              ))}
            </div>
          </button>
        ))}
      </div>
    </section>
  )
}

function SongSheet({ song, onClose, onSaved }: { song: SongStatus | null; onClose: () => void; onSaved: () => void }) {
  const pool = usePool()
  const [title, setTitle] = useState(song?.title ?? '')
  const [artist, setArtist] = useState(song?.artist ?? '')
  const [skillIds, setSkillIds] = useState<number[]>(song?.skills.map((k) => k.skill_id) ?? [])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const options = (pool.data ?? []).filter((s) => s.state !== 'passed_on' || skillIds.includes(s.skill_id))
  const toggle = (id: number) => setSkillIds(skillIds.includes(id) ? skillIds.filter((x) => x !== id) : [...skillIds, id])

  async function run(fn: () => Promise<void>) {
    setSaving(true)
    setError(null)
    try {
      await fn()
      onSaved()
      onClose()
    } catch (e) {
      setError(friendly(e))
      setSaving(false)
    }
  }

  const input = { title, artist: artist || null, skillIds }

  return (
    <Sheet title={song ? 'Edit song' : 'New song'} onClose={onClose}>
      <FieldLabel>Title</FieldLabel>
      <Input value={title} onChange={(e) => setTitle(e.target.value)} />
      <FieldLabel>Artist</FieldLabel>
      <Input value={artist} onChange={(e) => setArtist(e.target.value)} />
      <FieldLabel>Skills it needs</FieldLabel>
      {pool.loading && !pool.data ? <Loading /> : (
        <div className="flex flex-wrap gap-1.5">
          {options.length === 0 && <p className="text-sm text-zinc-500">No skills in the pool yet.</p>}
          {options.map((s) => (
            <Chip key={s.skill_id} on={skillIds.includes(s.skill_id)} onClick={() => toggle(s.skill_id)}>
              {MARK[s.state]} {s.name}
            </Chip>
          ))}
        </div>
      )}
      <div className="mt-3"><ErrorNote error={error} /></div>
      <div className="mt-4 flex gap-2">
        {song && (
          <Button variant="danger" disabled={saving}
            onClick={() => window.confirm(`Delete "${song.title}"?`) && run(() => deleteSong(song.song_id))}>Delete</Button>
        )}
        <Button variant="primary" className="flex-1" disabled={saving || !title.trim()}
          onClick={() => run(() => (song ? updateSong(song.song_id, input) : addSong(input)))}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </Sheet>
  )
}
