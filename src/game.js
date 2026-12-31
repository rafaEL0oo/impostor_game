import { deck } from './deck.js'

export const maxAgents = size => size >= 6 ? 3 : 1
export const clean = text => text.trim().normalize('NFC').replace(/\s+/gu, ' ')
const normalize = text => clean(text).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ł','l')
const check = (condition, reason = 'Stan pokoju się zmienił. Spróbuj ponownie.') => {
  if (!condition) throw new Error(reason)
}

export function shuffled(items) {
  const values = [...items]
  for (let i = values.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[values[i], values[j]] = [values[j], values[i]]
  }
  return values
}

function playerName(text) {
  const name = clean(text)
  check(name.length > 0 && name.length <= 24, 'Podaj imię do 24 znaków.')
  return name
}

export function create(host, name) {
  return {
    createdAt: Date.now(),
    lobby: { host, players: { [host]: playerName(name) }, count: 1, round: 0, phase: 'lobby' },
  }
}

export function join(lobby, id, name) {
  check(lobby?.host, 'Nie ma takiego pokoju. Sprawdź kod.')
  check(lobby.phase === 'lobby', 'Runda już trwa. Zaczekaj na powrót do poczekalni.')
  const nick = playerName(name)
  check(!Object.values(lobby.players).some(p => normalize(p) === normalize(nick)), 'To imię jest zajęte.')
  return { ...lobby, players: { ...lobby.players, [id]: nick } }
}

// Keep the draw outside the retryable Firebase transaction.
export function draw(lobby) {
  const players = Object.keys(lobby.players)
  return {
    order: shuffled(players),
    agents: shuffled(players).slice(0, lobby.count),
    options: shuffled(deck),
    hintIndex: Math.floor(Math.random() * 2),
  }
}

function start(game, plan) {
  const { host, players, round, count } = game.lobby
  const ids = Object.keys(players)
  check(ids.length >= 3, 'Potrzeba co najmniej 3 osób.')
  const { order, agents, options, hintIndex } = plan
  check(count <= maxAgents(ids.length) && agents.length === count)
  check(ids.length === order.length && ids.every(id => order.includes(id)))
  let used = game.used || []
  let entry = options.find(item => !used.includes(item.word))
  if (!entry) {
    entry = options.find(item => item.word !== used[used.length - 1])
    used = []
  }
  const word = entry.word
  const hint = entry.hints[hintIndex]
  const cards = Object.fromEntries(ids.map(id => [id, {
    round: round + 1, agent: agents.includes(id), text: agents.includes(id) ? hint : word,
  }]))
  return {
    createdAt: game.createdAt, used: [...used, word], cards,
    secret: { word, hint, agents },
    lobby: { host, players, round: round + 1, count, order, phase: 'read', lap: 1, turn: 0 },
  }
}

function finish(game, result) {
  const { word, agents, hint } = game.secret
  return {
    createdAt: game.createdAt, used: game.used,
    lobby: { ...game.lobby, phase: 'result', result: { word, agents, hint, ...result } },
  }
}

function cast(game, id, picks) {
  const l = game.lobby
  check(!game.ballots?.[id], 'Twój głos jest już zapisany.')
  check(picks.length === l.count && new Set(picks).size === l.count &&
    picks.every(p => p !== id && l.players[p]), 'Wybierz odpowiednią liczbę osób.')
  const ballots = { ...game.ballots, [id]: picks }
  const voted = { ...l.voted, [id]: true }
  const ids = Object.keys(l.players)
  if (Object.keys(ballots).length < ids.length) return { ...game, ballots, lobby: { ...l, voted } }

  const votes = Object.fromEntries(ids.map(p => [p, 0]))
  for (const p of Object.values(ballots).flat()) votes[p]++
  const ranking = ids.sort((a,b) => votes[b] - votes[a])
  const tie = votes[ranking[l.count - 1]] === votes[ranking[l.count]]
  const caught = !tie && game.secret.agents.every(p => ranking.slice(0, l.count).includes(p))
  return finish(game, { votes, tie, winner: caught ? 'players' : 'agents' })
}

export function transition(game, id, event) {
  const l = game?.lobby
  check(l?.players[id], 'Nie jesteś już w pokoju.')
  check(l.round === event.round && l.phase === event.phase)
  const { type, value } = event
  const host = l.host === id
  if (type === 'close' && host) return null
  if (type === 'reset' && host) {
    const { host, players, round, count } = l
    return { createdAt: game.createdAt, used: game.used || [], lobby: { host, players, round, count, phase:'lobby' } }
  }
  if (type === 'start' && host && ['lobby','result'].includes(l.phase)) return start(game, value)

  if (l.phase === 'lobby') {
    if (type === 'count' && host) {
      check(Number.isInteger(value) && value >= 1 && value <= maxAgents(Object.keys(l.players).length))
      return { ...game, lobby: { ...l, count: value } }
    }
    if (type === 'leave' && (id === value || host) && value !== l.host) {
      const players = { ...l.players }
      delete players[value]
      return { ...game, lobby: { ...l, players, count: Math.min(l.count, maxAgents(Object.keys(players).length)) } }
    }
  }
  if (l.phase === 'read' && type === 'ready') {
    const ready = { ...l.ready, [id]: true }
    const all = l.order.every(p => ready[p])
    return { ...game, lobby: { ...l, ready, phase: all ? 'talk' : 'read' } }
  }
  if (l.phase === 'talk' && type === 'next') {
    check(event.turn === l.turn && event.lap === l.lap)
    check(id === l.order[l.turn] || host)
    const turn = l.turn + 1
    return { ...game, lobby: { ...l, turn, phase: turn === l.order.length ? 'discuss' : 'talk' } }
  }
  if (['talk','discuss'].includes(l.phase) && type === 'guess') {
    const card = game.cards[id]
    check(card.agent && !card.guessed, 'Nie masz już próby.')
    check(clean(value).length > 0 && value.length <= 50, 'Wpisz odpowiedź.')
    if (normalize(value) === normalize(game.secret.word)) return finish(game, { winner:'agents', guessedBy:id })
    return { ...game, cards: { ...game.cards, [id]: { ...card, guessed:true } } }
  }
  if (l.phase === 'discuss' && host && event.lap === l.lap) {
    if (type === 'again') return { ...game, lobby: { ...l, lap:l.lap + 1, turn:0, phase:'talk' } }
    if (type === 'openVote') return { ...game, lobby: { ...l, phase:'vote' } }
  }
  if (l.phase === 'vote' && type === 'vote') return cast(game, id, value)
  throw new Error('Ta akcja nie jest teraz dostępna.')
}
