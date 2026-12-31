import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { QRCodeSVG } from 'qrcode.react'
import { deck } from './deck.js'
import { maxAgents } from './game.js'
import { enter, send, watch, watchRoom } from './rooms.js'
import './style.css'

const storage = 'impostor-session-v1'
const invite = () => new URLSearchParams(location.hash.slice(1)).get('pokoj') || ''
const restore = () => {
  const saved = JSON.parse(sessionStorage.getItem(storage) || 'null')
  return invite() && invite() !== saved?.code ? null : saved
}
const gameUrl = code => location.href.split('#')[0] + '#pokoj=' + code

function Rules() {
  return <details className="panel rules">
    <summary>Jak grać?</summary>
    <p>Każdy gra na swoim telefonie, również gospodarz. Potrzeba minimum 3 osób. Od 6 osób gospodarz może ustawić do 3 impostorów.</p>
    <p>Sprawdź swoją kartę w tajemnicy. Wszyscy znają to samo hasło, a impostorzy dostają tylko wspólną podpowiedź.</p>
    <p>W swojej turze powiedz na głos jedno skojarzenie. Nie używaj hasła ani jego odmian. Jeśli blefujesz, spróbuj wtopić się w grupę.</p>
    <p>Po całej kolejce możecie mówić dalej lub przejść do głosowania. Do tego czasu każdy impostor ma jedną próbę wpisania hasła na swojej karcie. Trafienie od razu daje wygraną impostorom. Polskie znaki są opcjonalne.</p>
    <p>W głosowaniu każdy wskazuje tyle osób, ilu jest impostorów. Grupa wygrywa, jeśli wszyscy impostorzy dostaną więcej głosów niż każdy ze zwykłych graczy. Jeśli remis uniemożliwia rozstrzygnięcie, wygrywają impostorzy.</p>
  </details>
}

function Home({ run, busy, onEnter }) {
  const [name, setName] = useState('')
  const [code, setCode] = useState(invite)
  const [joining, setJoining] = useState(Boolean(invite()))
  return <>
    <a className="more" href="https://rafael0oo.github.io/party_games_site/">
      <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        {[2,12].flatMap(x => [2,12].map(y => <rect key={x+'-'+y} x={x} y={y} width="6" height="6" rx="1.5"/>))}
      </svg>Zobacz więcej gier
    </a>
    <Brand />
    <p className="intro">Kto zna hasło, a kto tylko udaje?</p>
    <section className="panel stack">
      <div className="row tabs">
        <button aria-pressed={!joining} onClick={() => setJoining(false)}>Nowy pokój</button>
        <button aria-pressed={joining} onClick={() => setJoining(true)}>Dołącz</button>
      </div>
      <form className="stack" onSubmit={e => {
        e.preventDefault()
        run(async () => onEnter(await enter(name, joining ? code : undefined)))
      }}>
        <label>Twoje imię<input required maxLength={24} placeholder="np. Maja" autoComplete="off" value={name}
          onChange={e => setName(e.target.value)}/></label>
        {joining && <label>Kod pokoju<input required maxLength={6} placeholder="6 znaków" autoComplete="off" autoCapitalize="characters"
          value={code} onChange={e => setCode(e.target.value.toUpperCase().replace(/\s/g,''))}/></label>}
        <button disabled={busy || !name.trim() || (joining && code.length !== 6)} className="primary">
          {joining ? 'Dołącz do gry' : 'Utwórz pokój'} <span aria-hidden="true">→</span>
        </button>
      </form>
      <p className="muted">Min. 3 osoby · Telefon dla każdego</p>
    </section>
    <section className="panel demo">
      <h2>Jedno hasło, dwie role</h2>
      <div className="row">
        <div className="sample"><small>Gracz · hasło</small><strong>kino</strong></div>
        <div className="sample coral"><small>Impostor · trop</small><strong>ciemność</strong></div>
      </div>
      <p>Każdy mówi jedno skojarzenie. Wytropcie impostora, zanim odgadnie hasło!</p>
    </section>
    <Rules/>
    <footer>{deck.length} haseł · {deck.length * 2} podpowiedzi</footer>
  </>
}

function Brand() {
  return <header><img src="./mask.svg" alt="" /><h1>Impostor<span>!</span></h1></header>
}

function Lobby({ lobby, session, act, host, busy }) {
  const [copied, setCopied] = useState(false)
  const ids = Object.keys(lobby.players)
  const link = gameUrl(session.code)
  return <>
    <section className="panel stack invite">
      <div className="row">
        <div><small>Kod pokoju</small><strong className="code">{session.code}</strong></div>
        <QRCodeSVG value={link} size={120} marginSize={3} title="Zeskanuj, żeby dołączyć"/>
      </div>
      <button onClick={async () => {
        try {
          await navigator.clipboard.writeText(link)
          setCopied(true)
          setTimeout(() => setCopied(false), 1800)
        } catch { window.prompt('Skopiuj link', link) }
      }}>{copied ? 'Skopiowano!' : 'Kopiuj link do pokoju'}</button>
    </section>
    <section className="panel stack">
      <h2>Gracze · {ids.length}</h2>
      <ul>{ids.map(id => <li key={id}><b>{lobby.players[id]}{session.id === id && ' (Ty)'}</b>
        {lobby.host === id ? <small>Gospodarz</small> : host &&
        <button disabled={busy} className="mini" onClick={() => act('leave',id)} aria-label={'Usuń ' + lobby.players[id]}>×</button>}
      </li>)}</ul>
      <h3>Liczba impostorów · {lobby.count}</h3>
      {host && maxAgents(ids.length) > 1 ?
        <div className="row">{[1,2,3].map(n => <button key={n} disabled={busy} aria-pressed={lobby.count === n}
          onClick={() => act('count',n)}>{n}</button>)}</div>
        : ids.length < 6 && <p className="muted">Od 6 osób można wybrać do 3 impostorów.</p>}
      {host ? <>
        <button className="primary" disabled={busy || ids.length < 3} onClick={() => act('start')}>Rozdaj karty</button>
        {ids.length < 3 && <p>Do startu potrzeba co najmniej 3 osób.</p>}
      </> : <p>Poczekaj, aż gospodarz rozda karty.</p>}
    </section>
  </>
}

function Role({ card, lobby, act, session, busy }) {
  const [shown, setShown] = useState(false)
  const [seen, setSeen] = useState(false)
  const [guess, setGuess] = useState('')
  useEffect(() => {
    const hide = () => { if (document.hidden) setShown(false) }
    document.addEventListener('visibilitychange', hide)
    return () => document.removeEventListener('visibilitychange', hide)
  }, [])
  if (!card || card.round !== lobby.round) return <p>Odbieranie karty…</p>
  const reading = lobby.phase === 'read'
  const ready = lobby.ready?.[session.id]
  return <section className="panel stack">
    {shown ? <div className={card.agent ? 'role coral' : 'role'}>
      <small>{card.agent ? 'Jesteś impostorem' : 'Jesteś graczem'}</small>
      <p>{card.agent ? 'Twoja podpowiedź' : 'Wspólne hasło'}</p>
      <strong>{card.text}</strong>
    </div> : reading && <p>Sprawdź kartę tak, żeby nikt inny jej nie widział.</p>}
    <button className={reading && !seen ? 'primary' : ''} onClick={() => {
      setShown(!shown)
      setSeen(true)
    }}>{shown ? 'Ukryj kartę' : 'Pokaż moją kartę'}</button>
    {shown && card.agent && !reading && (card.guessed ? <p>Nietrafione. Graj dalej i unikaj wykrycia!</p> :
      <form className="stack" onSubmit={e => {
        e.preventDefault()
        if (window.confirm('To Twoja jedyna próba. Zgadujesz „' + guess.trim() + '”?')) act('guess', guess)
      }}>
        <label>Odgadnij hasło · 1 próba<input maxLength={50} required autoComplete="off" value={guess}
          placeholder="Wpisz hasło" onChange={e => setGuess(e.target.value)}/></label>
        <button className="yellow" disabled={busy || !guess.trim()}>Zgaduję</button>
      </form>)}
    {reading && <>
      {!ready && <button className="yellow" disabled={busy || !seen} onClick={() => {
        setShown(false)
        act('ready')
      }}>Znam swoją rolę</button>}
      <p>Gotowość · {Object.keys(lobby.ready || {}).length}/{lobby.order.length}</p>
      {ready && <p className="muted">Czekamy na pozostałe osoby.</p>}
    </>}
  </section>
}

function Talk({ lobby, session, host, act, busy }) {
  const current = lobby.order[lobby.turn]
  const mine = current === session.id
  return <section className="panel stack">
    <small>Kolejka {lobby.lap} · {lobby.turn + 1} z {lobby.order.length}</small>
    <div className="speaker"><h2>{mine ? 'Twoja kolej!' : lobby.players[current]}</h2>
      <p>{mine ? 'Powiedz na głos jedno skojarzenie.' : 'Teraz ta osoba mówi skojarzenie.'}</p>
    </div>
    <div className="order">{lobby.order.map((id,i) => <span className={current === id ? 'now' : ''} key={id}>
      {i < lobby.turn ? '✓ ' : ''}{lobby.players[id]}
    </span>)}</div>
    {mine ? <button className="primary" disabled={busy} onClick={() => act('next')}>Przekaż turę</button> :
      host && <button disabled={busy} onClick={() => { if (window.confirm('Przejść do kolejnej osoby?')) act('next') }}>Pomiń turę</button>}
  </section>
}

function Vote({ lobby, session, act, busy }) {
  const [picks,setPicks] = useState([])
  const voted = lobby.voted?.[session.id]
  return <section className="panel stack">
    <h2>{voted ? 'Głos zapisany' : 'Kto blefuje?'}</h2>
    {!voted && <>
      <p>Wybierz {lobby.count === 1 ? 'jedną osobę' : lobby.count + ' osoby'}.</p>
      {lobby.order.filter(id => id !== session.id).map(id => {
        const picked = picks.includes(id)
        return <button key={id} aria-pressed={picked} disabled={busy}
          onClick={() => setPicks(picked ? picks.filter(p => p !== id) : [...picks,id].slice(-lobby.count))}>
          {lobby.players[id]}{picked && ' ✓'}
        </button>
      })}
      <button disabled={busy || picks.length !== lobby.count} className="primary" onClick={() => act('vote',picks)}>Oddaj głos</button>
    </>}
    <p>Zagłosowało · {Object.keys(lobby.voted || {}).length}/{lobby.order.length}</p>
    <p className="muted">Trzeba wskazać wszystkich impostorów. Nierozstrzygnięty remis oznacza ich wygraną.</p>
  </section>
}

function Result({ lobby, host, busy, act }) {
  const { agents, word, hint, winner, guessedBy, votes, tie } = lobby.result
  return <section className="panel stack">
    <h2>{winner === 'players' ? 'Grupa wygrywa!' : agents.length === 1 ? 'Impostor wygrywa!' : 'Impostorzy wygrywają!'}</h2>
    {guessedBy && <p>Trafna odpowiedź · {lobby.players[guessedBy]}</p>}
    {tie && <p>Remis w głosowaniu. Nie udało się wskazać wszystkich impostorów.</p>}
    <div className="row">
      <div className="sample"><small>Hasło</small><strong>{word}</strong></div>
      <div className="sample coral"><small>Podpowiedź</small><strong>{hint}</strong></div>
    </div>
    <h3>{agents.length === 1 ? 'Impostor' : 'Impostorzy'} · {agents.map(id => lobby.players[id]).join(', ')}</h3>
    {votes && <ul>{[...lobby.order].sort((a,b) => votes[b]-votes[a]).map(id =>
      <li key={id}><b>{lobby.players[id]}</b><span>{votes[id]} gł.</span></li>)}</ul>}
    {host ? <>
      <button disabled={busy} className="primary" onClick={() => act('start')}>Następna runda</button>
      <button disabled={busy} onClick={() => act('reset')}>Wróć do poczekalni</button>
    </> : <p>Poczekaj na gospodarza.</p>}
  </section>
}

function Room(props) {
  const { session, lobby, busy, act, host } = props
  const phase = lobby.phase
  return <>
    <Brand/>
    {phase !== 'lobby' && <p className="meta">Runda {lobby.round} · {lobby.players[session.id]} · {lobby.count === 1 ? '1 impostor' : lobby.count + ' impostorów'}</p>}
    {phase === 'lobby' && <Lobby {...props}/>}
    {phase === 'talk' && <Talk {...props}/>}
    {phase === 'discuss' && <section className="panel stack">
      <h2>Wszyscy zabrali głos!</h2>
      <p>Omówcie podejrzenia. To ostatni moment na zgadywanie hasła, jeśli przechodzicie do głosowania.</p>
      {host ? <>
        <button className="primary" disabled={busy} onClick={() => act('openVote')}>Otwórz głosowanie</button>
        <button disabled={busy} onClick={() => act('again')}>Jeszcze jedna kolejka</button>
      </> : <p>Gospodarz wybiera kolejny krok.</p>}
    </section>}
    {['read','talk','discuss'].includes(phase) && <Role key={lobby.round + (phase === 'read' ? 'read' : 'play')} {...props}/>}
    {phase === 'vote' && <Vote {...props}/>}
    {phase === 'result' && <Result {...props}/>}
    <Rules/>
    {host && !['lobby','result'].includes(phase) && <button disabled={busy} className="link" onClick={() => {
      if (window.confirm('Przerwać rundę i wrócić do poczekalni?')) act('reset')
    }}>Przerwij rundę</button>}
    {host ? <button disabled={busy} className="link danger" onClick={() => {
      if (window.confirm('Zamknąć pokój dla wszystkich?')) act('close')
    }}>Zamknij pokój</button> : phase === 'lobby' &&
      <button disabled={busy} className="link" onClick={() => act('leave',session.id)}>Opuść pokój</button>}
  </>
}

function App() {
  const [session,setSession] = useState(restore)
  const [lobby,setLobby] = useState(null)
  const [card,setCard] = useState(null)
  const [connected,setConnected] = useState(null)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const lock = useRef(false)

  function exit(message) {
    sessionStorage.removeItem(storage)
    history.replaceState(null, '', location.pathname)
    setCard(null)
    setLobby(null)
    setSession(null)
    setError(message)
  }
  useEffect(() => watch('.info/connected',setConnected,() => setConnected(false)),[])
  useEffect(() => {
    if (!session) return
    return watchRoom(session, data => {
      if (!data) return exit('Pokój został zamknięty lub wygasł.')
      if (!data.players?.[session.id]) return exit('Nie jesteś już w pokoju.')
      setLobby(data)
    }, setCard, () => exit('Nie można odczytać pokoju. Sprawdź połączenie.'))
  }, [session])
  useEffect(() => { if (lobby?.phase) setError('') }, [lobby?.phase])

  async function run(action) {
    if (lock.current || !connected) return
    lock.current = true
    setBusy(true)
    setError('')
    try { await action() }
    catch (e) { setError(e.code || e instanceof TypeError ? 'Błąd połączenia z bazą. Spróbuj ponownie.' : e.message) }
    finally { lock.current = false; setBusy(false) }
  }
  function onEnter(next) {
    sessionStorage.setItem(storage, JSON.stringify(next))
    history.replaceState(null,'',gameUrl(next.code))
    setSession(next)
  }
  const act = (type,value) => run(() => send(session, lobby, type, value))
  const disabled = busy || !connected
  return <main className={session ? 'inside' : ''}>
    {connected !== true && <p role="status">{connected === null ? 'Łączenie…' : 'Przywracanie połączenia…'}</p>}
    {error && <p role="alert">{error}</p>}
    {!session ? <Home run={run} onEnter={onEnter} busy={disabled}/> : lobby ?
      <Room {...{session,lobby,act,card}} busy={disabled} host={session.id === lobby.host}/> :
      <button onClick={() => exit('')}>Anuluj wczytywanie pokoju</button>}
  </main>
}

createRoot(document.getElementById('root')).render(<React.StrictMode><App/></React.StrictMode>)
