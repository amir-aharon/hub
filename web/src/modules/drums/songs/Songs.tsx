// Songs: ready to play along, or blocked, with one dot per needed skill (filled = done, ring = not yet).
import { useRef, useState } from 'react'
import { Sheet, useToast } from '../../../ui/motion'
import type { Category } from '../labels'
import { addSong, deleteSong, friendly, updateSong, usePool, useSongs, type SongStatus } from '../queries'
import { Check, Chev, Dot, ErrorLine, PageHeader, PlusButton, danger, field, group, link, primary, prow, sec, sheetGroup, t2, tile } from '../ui'

export default function Songs() {
  const songs = useSongs()
  const pool = usePool()
  const [editing, setEditing] = useState<SongStatus | 'new' | null>(null)
  const [open, setOpen] = useState(false)
  const opens = useRef(0)

  const cat = new Map<number, Category>((pool.data ?? []).map((s) => [s.skill_id, s.category]))
  const list = songs.data ?? []
  const ready = list.filter((s) => s.ready)
  const blocked = list.filter((s) => !s.ready)
  const reload = () => {
    songs.reload()
    pool.reload()
  }
  const edit = (s: SongStatus | 'new') => {
    opens.current++
    setEditing(s)
    setOpen(true)
  }

  const row = (s: SongStatus) => {
    const missing = s.skills.filter((k) => k.state !== 'done').map((k) => k.name)
    const sub = [s.artist, missing.length ? `needs ${missing.join(', ')}` : null].filter(Boolean).join(' · ')
    return (
      <button key={s.song_id} type="button" className={`press ${prow}`} onClick={() => edit(s)}>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] leading-5">{s.title}</span>
          {sub && <span className={`block ${t2}`}>{sub}</span>}
        </span>
        <span className="flex shrink-0 gap-1">
          {s.skills.map((k) => (
            <Dot key={k.skill_id} category={cat.get(k.skill_id) ?? 'technique'} hollow={k.state !== 'done'} />
          ))}
        </span>
        <Chev />
      </button>
    )
  }

  return (
    <div>
      <PageHeader
        kicker={`${ready.length} ready · ${blocked.length} blocked`}
        title="Songs"
        action={<PlusButton label="Add song" onClick={() => edit('new')} />}
      />
      <ErrorLine text={songs.error ?? pool.error} onRetry={reload} />

      {songs.data && list.length === 0 && (
        <div className={`${tile} p-4 ${t2}`}>Add a song and the skills it needs, to see where your skills lead.</div>
      )}
      {ready.length > 0 && (
        <>
          <div className={sec}>Ready to play along</div>
          <div className={group}>{ready.map(row)}</div>
        </>
      )}
      {blocked.length > 0 && (
        <>
          <div className={sec}>Blocked</div>
          <div className={group}>{blocked.map(row)}</div>
        </>
      )}
      {list.some((s) => s.skills.length > 0) && <p className={`${t2} mx-1 mt-2.5`}>Filled dot: done. Ring: not yet.</p>}

      <Sheet open={open} onClose={() => setOpen(false)}>
        {editing !== null && (
          <SongEditor
            key={opens.current}
            song={editing === 'new' ? null : editing}
            onClose={() => setOpen(false)}
            onSaved={reload}
          />
        )}
      </Sheet>
    </div>
  )
}

function SongEditor({ song, onClose, onSaved }: { song: SongStatus | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const pool = usePool()
  const [title, setTitle] = useState(song?.title ?? '')
  const [artist, setArtist] = useState(song?.artist ?? '')
  const [ids, setIds] = useState<number[]>(song?.skills.map((k) => k.skill_id) ?? [])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const options = (pool.data ?? []).filter((s) => s.state !== 'passed_on' || ids.includes(s.skill_id))
  const toggle = (id: number) => setIds(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id])

  async function save() {
    if (!title.trim() || busy) return
    setBusy(true)
    setError(null)
    try {
      const input = { title, artist: artist || null, skillIds: ids }
      if (song) await updateSong(song.song_id, input)
      else await addSong(input)
      toast.show(song ? 'Saved' : 'Song added')
      onSaved()
      onClose()
    } catch (e) {
      setError(friendly(e))
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!song || busy) return
    setBusy(true)
    try {
      await deleteSong(song.song_id)
      onSaved()
      onClose()
      const again = { title: song.title, artist: song.artist, skillIds: song.skills.map((k) => k.skill_id) }
      toast.show(`Deleted ${song.title}`, () => {
        addSong(again).then(onSaved, () => toast.show('Couldn’t restore it. Check your connection.'))
      })
    } catch (e) {
      setError(friendly(e))
      setBusy(false)
    }
  }

  return (
    <div className="pb-1">
      <div className="mt-3 flex items-center justify-between gap-3 px-1">
        <h2 className="m-0 text-[22px] font-bold leading-7 tracking-[-0.012em]">{song ? 'Edit song' : 'New song'}</h2>
        <button type="button" className={link} onClick={onClose}>
          Cancel
        </button>
      </div>
      <input className={`${field} mt-3`} aria-label="Title" placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
      <input className={`${field} mt-2`} aria-label="Artist" placeholder="Artist" value={artist} onChange={(e) => setArtist(e.target.value)} />
      <div className={sec}>Skills it needs</div>
      <div className={sheetGroup}>
        {pool.data === null && <div className={`py-3 ${t2}`}>Loading…</div>}
        {pool.data && options.length === 0 && <div className={`py-3 ${t2}`}>No skills in the pool yet.</div>}
        {options.map((s) => (
          <button key={s.skill_id} type="button" className={`press ${prow}`} aria-pressed={ids.includes(s.skill_id)} onClick={() => toggle(s.skill_id)}>
            <Dot category={s.category} hollow={s.state !== 'done'} />
            <span className="min-w-0 flex-1 text-[15px] leading-5">{s.name}</span>
            <Check on={ids.includes(s.skill_id)} />
          </button>
        ))}
      </div>
      <button type="button" className={`${primary} mt-4`} disabled={!title.trim() || busy} onClick={save}>
        {busy ? 'Saving…' : 'Save'}
      </button>
      {song && (
        <button type="button" className={`${danger} mt-2`} disabled={busy} onClick={remove}>
          Delete
        </button>
      )}
      <ErrorLine text={error} />
    </div>
  )
}
