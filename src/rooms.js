import { initializeApp } from 'firebase/app'
import { getDatabase, onValue, ref, runTransaction } from 'firebase/database'
import { create, draw, join, transition } from './game.js'

const databaseURL = import.meta.env.VITE_DATABASE_URL || 'https://spy-game-778fe-default-rtdb.europe-west1.firebasedatabase.app'
const db = getDatabase(initializeApp({databaseURL}))
const root = code => 'games/impostor_v1_' + code
const token = length => Array.from(crypto.getRandomValues(new Uint8Array(length)),
  n => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n % 32]).join('')

export const watch = (path, receive, fail) => onValue(ref(db, path), snap => receive(snap.val()), fail)

export function watchRoom({code,id}, receive, card, fail) {
  const stopLobby = watch(root(code) + '/lobby', receive, fail)
  const stopCard = watch(root(code) + '/cards/' + id, card, fail)
  return () => { stopLobby(); stopCard() }
}

// Firebase retries a transaction when another device writes simultaneously.
async function update(path, edit) {
  const target = ref(db, path)
  let stop, error
  try {
    await new Promise((resolve, reject) => {
      stop = onValue(target, resolve, reject)
    })
    const result = await runTransaction(target, current => {
      try { return edit(current) }
      catch (e) { error = e; return undefined }
    }, {applyLocally:false})
    if (!result.committed) throw error || Error('Kod jest już zajęty. Spróbuj ponownie.')
  } finally { stop?.() }
}

export async function enter(name, invite) {
  const id = token(24)
  const code = invite === undefined ? token(6) : invite.toUpperCase().trim()
  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) throw Error('Kod pokoju składa się z 6 znaków.')
  if (invite === undefined) {
    const room = create(id, name)
    await update(root(code), current => current ? undefined : room)
  } else {
    await update(root(code) + '/lobby', lobby => join(lobby, id, name))
  }
  return {code,id}
}

export function send({code,id}, lobby, type, value) {
  const {round, phase, turn, lap} = lobby
  const event = {type, value: type === 'start' ? draw(lobby) : value, round, phase, turn, lap}
  // Normal player actions only require the shared lobby.
  if (['ready','next','again','openVote','count','leave'].includes(type)) {
    return update(root(code) + '/lobby', current => transition({lobby:current}, id, event).lobby)
  }
  return update(root(code), current => transition(current, id, event))
}
