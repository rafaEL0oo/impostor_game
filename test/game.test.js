import test from 'node:test'
import assert from 'node:assert/strict'
import { create, draw, join, transition, maxAgents } from '../src/game.js'
import { deck } from '../src/deck.js'

function prepare(size = 3, count = 1) {
  const room = create('p0', 'Gracz 0')
  for (let i=1; i<size; i++) room.lobby = join(room.lobby, 'p'+i, 'Gracz '+i)
  return change(room, 'count', count)
}

function change(game, type, value, id='p0') {
  const { round, phase, turn, lap } = game.lobby
  return transition(game, id, { round, phase, turn, lap, type, value })
}

function deal(room) {
  return change(room, 'start', draw(room.lobby))
}

function ready(game) {
  for (const id of game.lobby.order) game = change(game, 'ready', null, id)
  return game
}

function discuss(game) {
  for (const id of game.lobby.order) game = change(game, 'next', null, id)
  assert.equal(game.lobby.phase, 'discuss')
  return game
}

test('każde hasło ma dwie różne podpowiedzi i nie jest własną podpowiedzią', () => {
  assert.equal(new Set(deck.map(c => c.word)).size, deck.length)
  for (const {word, hints} of deck) {
    assert.equal(hints.length, 2)
    assert.equal(new Set(hints).size, 2)
    assert.ok([word, ...hints].every(w => w && w.trim() === w))
    assert.ok(hints.every(h => !h.split(' ').includes(word)), word)
  }
})

test('walidacja poczekalni i uprawnień', () => {
  const g = prepare()
  assert.throws(() => join(g.lobby,'a','  gracz   1'))
  assert.throws(() => join(g.lobby,'a',' '))
  assert.throws(() => deal(prepare(2)))
  assert.throws(() => change(g,'count',2))
  assert.throws(() => change(g,'start',draw(g.lobby),'p1'))
  assert.throws(() => change(g,'close',null,'p2'))
  assert.throws(() => join(deal(g).lobby,'a','Nowa osoba'))
  assert.equal(change(prepare(6,3),'leave','p3').lobby.count,1)
  assert.equal(change(g,'close'),null)
})

test('liczba ról oraz wspólna wskazówka, bez hasła na karcie impostora', () => {
  for (const n of [3,4,5,6,8,12]) {
    for(let k=1; k<=maxAgents(n); k++) {
      const {lobby, cards, secret} = deal(prepare(n,k))
      assert.equal(new Set(lobby.order).size,n)
      assert.equal(Object.values(cards).filter(c=>c.agent).length,k)
      assert.ok(!('secret' in lobby))
      for(const card of Object.values(cards)) {
        assert.equal(card.text,card.agent ? secret.hint : secret.word)
        if(card.agent) assert.ok(!Object.values(card).includes(secret.word))
      }
    }
  }
})

test('tylko aktywny gracz lub gospodarz przekazuje turę i nie da się powtórzyć akcji', () => {
  const g = ready(deal(prepare()))
  const first = g.lobby.order[0]
  const wrong = g.lobby.order.find(id => id !== first && id !== g.lobby.host)
  assert.throws(() => change(g,'next',null,wrong))
  const event = { type:'next', round:1, phase:'talk', turn:0, lap:1 }
  const next = transition(g,first,event)
  assert.throws(() => transition(next,first,event))
  const lap = change(discuss(g),'again')
  assert.equal(lap.lobby.lap,2)
  assert.throws(() => transition(lap,first,event))
})

test('impostor zgaduje raz, gra akceptuje odpowiedź bez polskich znaków', () => {
  const lobby = prepare()
  const plan = draw(lobby.lobby)
  plan.options = [{ word:'żółw', hints:['ochrona','cierpliwość'] }]
  const g = ready(change(lobby,'start',plan))
  const id = plan.agents[0]
  const wrong = change(g,'guess','kot',id)
  assert.throws(() => change(wrong,'guess','żółw',id))
  const other = g.lobby.order.find(p=>p!==id)
  assert.throws(() => change(g,'guess','żółw',other))
  const result = change(g,'guess',' ZOLW ',id)
  assert.equal(result.lobby.result.winner,'agents')
  assert.equal(result.lobby.result.guessedBy,id)
})

test('remis, oddanie głosu dwa razy i głos na siebie', () => {
  const g = change(discuss(ready(deal(prepare()))),'openVote')
  assert.throws(()=>change(g,'vote',['p0']))
  const first = change(g,'vote',['p1'])
  assert.throws(()=>change(first,'vote',['p2']))
  const second = change(first,'vote',['p2'],'p1')
  const result = change(second,'vote',['p0'],'p2')
  assert.equal(result.lobby.result.tie,true)
  assert.equal(result.lobby.result.winner,'agents')
  assert.equal(result.ballots,undefined)
})

test('zgodne wskazanie dwóch impostorów wygrywa, rewanż usuwa głosy', () => {
  let g = change(discuss(ready(deal(prepare(6,2)))),'openVote')
  const agents = g.secret.agents
  const rest = g.lobby.order.filter(id=>!agents.includes(id))
  for (const id of g.lobby.order) g = change(g,'vote',agents.includes(id) ? rest.slice(0,2) : agents,id)
  assert.equal(g.lobby.result.winner,'players')
  const next = deal(g)
  assert.equal(next.lobby.round,2)
  assert.equal(next.lobby.voted,undefined)
  assert.equal(next.lobby.result,undefined)
  assert.equal(next.lobby.ready,undefined)
  assert.notEqual(next.secret.word,g.lobby.result.word)
})

test('pełna talia bez powtórzeń również po powrocie do poczekalni', () => {
  let g = prepare()
  const seen = new Set()
  for (let i=0; i<deck.length; i++) {
    g = deal(g)
    seen.add(g.secret.word)
    g = change(g,'reset')
  }
  assert.equal(seen.size,deck.length)
  assert.notEqual(deal(g).secret.word,g.used.at(-1))
})
