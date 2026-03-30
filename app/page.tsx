'use client'

import { useState, useEffect, useCallback } from 'react'
import { getSupabase } from '@/lib/supabase'
import { PLAYERS } from '@/lib/players'

const ALL_DAYS = ['Friday', 'Saturday', 'Sunday', 'Monday']

type Round = { id: string; week_label: string; days: string[]; is_active: boolean }
type Availability = { id: string; round_id: string; player: string; available_days: string[] }
type CourseOption = { id: string; round_id: string; course_name: string; tee_time: string | null; price: string | null; added_by: string | null }
type Vote = { id: string; round_id: string; player: string; option_id: string }

export default function Home() {
  const [player, setPlayer] = useState<string | null>(null)
  const [round, setRound] = useState<Round | null>(null)
  const [availability, setAvailability] = useState<Availability[]>([])
  const [options, setOptions] = useState<CourseOption[]>([])
  const [votes, setVotes] = useState<Vote[]>([])
  const [loading, setLoading] = useState(true)

  // Form state
  const [showNewRound, setShowNewRound] = useState(false)
  const [roundLabel, setRoundLabel] = useState('')
  const [roundDays, setRoundDays] = useState<string[]>([])
  const [showAddCourse, setShowAddCourse] = useState(false)
  const [courseName, setCourseName] = useState('')
  const [teeTime, setTeeTime] = useState('')
  const [price, setPrice] = useState('')

  // Load saved player from localStorage
  useEffect(() => {
    const saved = localStorage.getItem('birdie-player')
    if (saved && PLAYERS.includes(saved)) setPlayer(saved)
  }, [])

  const selectPlayer = (name: string) => {
    setPlayer(name)
    localStorage.setItem('birdie-player', name)
  }

  // Fetch active round + all related data
  const fetchData = useCallback(async () => {
    const sb = getSupabase()
    const { data: rounds } = await sb
      .from('rounds')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(1)

    if (rounds && rounds.length > 0) {
      const r = rounds[0]
      setRound(r)
      const [a, o, v] = await Promise.all([
        sb.from('availability').select('*').eq('round_id', r.id),
        sb.from('course_options').select('*').eq('round_id', r.id).order('created_at', { ascending: true }),
        sb.from('votes').select('*').eq('round_id', r.id),
      ])
      setAvailability(a.data || [])
      setOptions(o.data || [])
      setVotes(v.data || [])
    } else {
      setRound(null)
      setAvailability([])
      setOptions([])
      setVotes([])
    }
    setLoading(false)
  }, [])

  // Initial fetch + realtime subscriptions
  useEffect(() => {
    fetchData()
    const sb = getSupabase()
    const channel = sb
      .channel('birdie-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rounds' }, fetchData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'availability' }, fetchData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'course_options' }, fetchData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'votes' }, fetchData)
      .subscribe()
    return () => { sb.removeChannel(channel) }
  }, [fetchData])

  // --- Actions ---

  const toggleDay = async (day: string) => {
    if (!player || !round) return
    const sb = getSupabase()
    const mine = availability.find(a => a.player === player)
    const days = mine?.available_days || []
    const updated = days.includes(day) ? days.filter(d => d !== day) : [...days, day]

    if (mine) {
      await sb.from('availability').update({ available_days: updated }).eq('id', mine.id)
    } else {
      await sb.from('availability').insert({ round_id: round.id, player, available_days: updated })
    }
    fetchData()
  }

  const createRound = async () => {
    if (!roundLabel.trim() || roundDays.length === 0) return
    const sb = getSupabase()
    await sb.from('rounds').update({ is_active: false }).eq('is_active', true)
    await sb.from('rounds').insert({ week_label: roundLabel.trim(), days: roundDays, is_active: true })
    setShowNewRound(false)
    setRoundLabel('')
    setRoundDays([])
    fetchData()
  }

  const addCourse = async () => {
    if (!courseName.trim() || !round) return
    await getSupabase().from('course_options').insert({
      round_id: round.id,
      course_name: courseName.trim(),
      tee_time: teeTime.trim() || null,
      price: price.trim() || null,
      added_by: player,
    })
    setShowAddCourse(false)
    setCourseName('')
    setTeeTime('')
    setPrice('')
    fetchData()
  }

  const vote = async (optionId: string) => {
    if (!player || !round) return
    const sb = getSupabase()
    const mine = votes.find(v => v.player === player)
    if (mine?.option_id === optionId) {
      await sb.from('votes').delete().eq('id', mine.id)
    } else if (mine) {
      await sb.from('votes').update({ option_id: optionId }).eq('id', mine.id)
    } else {
      await sb.from('votes').insert({ round_id: round.id, player, option_id: optionId })
    }
    fetchData()
  }

  const deleteCourse = async (optionId: string) => {
    const sb = getSupabase()
    await sb.from('votes').delete().eq('option_id', optionId)
    await sb.from('course_options').delete().eq('id', optionId)
    fetchData()
  }

  // --- Render ---

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <p className="text-green-500 text-xl animate-pulse">Loading...</p>
      </div>
    )
  }

  // Player picker screen
  if (!player) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <h1 className="text-4xl font-bold text-center mb-1 tracking-tight">Birdie</h1>
        <p className="text-green-500 text-center mb-10 text-sm tracking-widest uppercase">Weekend Golf Planner</p>
        <p className="text-gray-400 text-center mb-6">Who are you?</p>
        <div className="grid grid-cols-2 gap-3">
          {PLAYERS.map(name => (
            <button
              key={name}
              onClick={() => selectPlayer(name)}
              className="bg-green-600 hover:bg-green-500 active:bg-green-700 text-white font-semibold py-4 px-6 rounded-2xl text-lg transition-colors"
            >
              {name}
            </button>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-md mx-auto px-4 py-6 pb-24">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Birdie</h1>
          {round && <p className="text-green-400 text-sm">{round.week_label}</p>}
        </div>
        <button
          onClick={() => { setPlayer(null); localStorage.removeItem('birdie-player') }}
          className="text-gray-500 text-sm hover:text-white transition-colors"
        >
          {player} &times;
        </button>
      </div>

      {/* No active round */}
      {!round && !showNewRound && (
        <div className="text-center py-16">
          <p className="text-gray-500 mb-4">No round planned yet</p>
          <button
            onClick={() => setShowNewRound(true)}
            className="bg-green-600 hover:bg-green-500 text-white font-semibold py-3 px-8 rounded-2xl transition-colors"
          >
            Start New Round
          </button>
        </div>
      )}

      {/* New Round Form */}
      {showNewRound && (
        <div className="bg-gray-900 rounded-2xl p-5 mb-6">
          <h2 className="font-semibold mb-3">New Round</h2>
          <input
            type="text"
            placeholder='e.g. "This Weekend (Apr 4-6)"'
            value={roundLabel}
            onChange={e => setRoundLabel(e.target.value)}
            className="w-full bg-gray-800 rounded-xl px-4 py-3 mb-3 text-white placeholder-gray-500 outline-none focus:ring-2 focus:ring-green-500"
          />
          <p className="text-sm text-gray-400 mb-2">Which days?</p>
          <div className="flex gap-2 mb-4">
            {ALL_DAYS.map(day => (
              <button
                key={day}
                onClick={() =>
                  setRoundDays(prev =>
                    prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day]
                  )
                }
                className={`flex-1 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  roundDays.includes(day)
                    ? 'bg-green-600 text-white'
                    : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
                }`}
              >
                {day.slice(0, 3)}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button
              onClick={createRound}
              className="flex-1 bg-green-600 hover:bg-green-500 text-white font-semibold py-3 rounded-2xl transition-colors"
            >
              Create
            </button>
            <button
              onClick={() => setShowNewRound(false)}
              className="px-5 py-3 text-gray-400 hover:text-white transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Active Round */}
      {round && (
        <>
          {/* Availability Grid */}
          <div className="bg-gray-900 rounded-2xl p-4 mb-4">
            <h2 className="font-semibold mb-3">Who&apos;s In?</h2>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr>
                    <th className="text-left text-xs text-gray-500 pb-2 font-medium"></th>
                    {round.days.map(day => (
                      <th key={day} className="text-center text-xs text-gray-500 pb-2 px-2 font-medium">
                        {day.slice(0, 3)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {PLAYERS.map(name => {
                    const avail = availability.find(a => a.player === name)
                    const days = avail?.available_days || []
                    const isMe = name === player
                    return (
                      <tr key={name} className={isMe ? 'bg-gray-800/40 rounded-lg' : ''}>
                        <td className={`py-2 pr-3 text-sm ${isMe ? 'text-green-400 font-medium' : 'text-gray-300'}`}>
                          {name}
                        </td>
                        {round.days.map(day => (
                          <td key={day} className="text-center py-1.5 px-2">
                            {isMe ? (
                              <button
                                onClick={() => toggleDay(day)}
                                className={`w-11 h-11 rounded-xl transition-all font-medium ${
                                  days.includes(day)
                                    ? 'bg-green-600 text-white shadow-lg shadow-green-600/20'
                                    : 'bg-gray-800 text-gray-600 hover:bg-gray-700'
                                }`}
                              >
                                {days.includes(day) ? '✓' : ''}
                              </button>
                            ) : (
                              <div
                                className={`w-11 h-11 rounded-xl flex items-center justify-center mx-auto text-sm ${
                                  days.includes(day)
                                    ? 'bg-green-600/15 text-green-400'
                                    : 'bg-gray-800/40 text-gray-700'
                                }`}
                              >
                                {days.includes(day) ? '✓' : '–'}
                              </div>
                            )}
                          </td>
                        ))}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {/* Day totals */}
            <div className="flex mt-3 pt-3 border-t border-gray-800">
              <div className="flex-1"></div>
              {round.days.map(day => {
                const count = availability.filter(a => a.available_days.includes(day)).length
                return (
                  <div key={day} className="text-center px-2" style={{ width: '3.25rem' }}>
                    <span className={`text-xs font-medium ${count >= 4 ? 'text-green-400' : 'text-gray-500'}`}>
                      {count}/{PLAYERS.length}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Course Options & Voting */}
          <div className="bg-gray-900 rounded-2xl p-4 mb-4">
            <h2 className="font-semibold mb-3">Courses</h2>

            {options.length === 0 && !showAddCourse && (
              <p className="text-gray-600 text-sm mb-3">No courses added yet</p>
            )}

            {options.map(opt => {
              const voteCount = votes.filter(v => v.option_id === opt.id).length
              const myVote = votes.find(v => v.player === player)
              const isMyVote = myVote?.option_id === opt.id
              const voters = votes.filter(v => v.option_id === opt.id).map(v => v.player)
              return (
                <div
                  key={opt.id}
                  className={`border rounded-2xl p-4 mb-2 transition-all ${
                    isMyVote ? 'border-green-500 bg-green-600/10' : 'border-gray-800'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium">{opt.course_name}</p>
                      <div className="flex gap-3 text-sm text-gray-400 mt-1">
                        {opt.tee_time && <span>{opt.tee_time}</span>}
                        {opt.price && <span>${opt.price}</span>}
                      </div>
                      {voters.length > 0 && (
                        <p className="text-xs text-gray-500 mt-2">{voters.join(', ')}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 ml-3 shrink-0">
                      <button
                        onClick={() => vote(opt.id)}
                        className={`px-4 py-2.5 rounded-xl font-medium text-sm transition-all ${
                          isMyVote
                            ? 'bg-green-600 text-white shadow-lg shadow-green-600/20'
                            : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                        }`}
                      >
                        {voteCount}
                      </button>
                      {opt.added_by === player && (
                        <button
                          onClick={() => deleteCourse(opt.id)}
                          className="text-gray-700 hover:text-red-400 transition-colors p-1"
                        >
                          &times;
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}

            {/* Add Course Form */}
            {showAddCourse ? (
              <div className="mt-3 space-y-2">
                <input
                  type="text"
                  placeholder="Course name"
                  value={courseName}
                  onChange={e => setCourseName(e.target.value)}
                  className="w-full bg-gray-800 rounded-xl px-4 py-3 text-white placeholder-gray-500 outline-none focus:ring-2 focus:ring-green-500"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Tee time (e.g. 7:30am)"
                    value={teeTime}
                    onChange={e => setTeeTime(e.target.value)}
                    className="flex-1 bg-gray-800 rounded-xl px-4 py-3 text-white placeholder-gray-500 outline-none focus:ring-2 focus:ring-green-500"
                  />
                  <input
                    type="text"
                    placeholder="Price"
                    value={price}
                    onChange={e => setPrice(e.target.value)}
                    className="w-24 bg-gray-800 rounded-xl px-4 py-3 text-white placeholder-gray-500 outline-none focus:ring-2 focus:ring-green-500"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={addCourse}
                    className="flex-1 bg-green-600 hover:bg-green-500 text-white font-semibold py-3 rounded-2xl transition-colors"
                  >
                    Add
                  </button>
                  <button
                    onClick={() => setShowAddCourse(false)}
                    className="px-5 py-3 text-gray-400 hover:text-white transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setShowAddCourse(true)}
                className="w-full mt-2 py-3 border border-dashed border-gray-700 rounded-2xl text-gray-400 hover:border-green-500 hover:text-green-400 transition-colors"
              >
                + Add Course
              </button>
            )}
          </div>

          {/* New Round (bottom) */}
          <button
            onClick={() => setShowNewRound(true)}
            className="w-full py-3 text-gray-600 hover:text-gray-400 text-sm transition-colors"
          >
            Start New Round
          </button>
        </>
      )}
    </div>
  )
}
