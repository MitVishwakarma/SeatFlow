import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { io } from 'socket.io-client'
import './style.css'

type Status = boolean | null
function Service({ name, up }: { name: string, up: Status }) {
  return <li className="flex items-center justify-between border-t border-white/10 py-5">
    {name}
    <span className={up === null ? 'text-slate-400' : up ? 'text-teal-300' : 'text-amber-300'}>
      {up === null ? 'Checking…' : up ? '● Online' : '○ Unavailable'}
    </span>
  </li>
}

function Monitor() {
  const [socket, setSocket] = useState<Status>(null)
  const [health, setHealth] = useState<{postgres:boolean, redis:boolean, api:boolean}>()
  const [busy, setBusy] = useState(false)
  async function check() {
    setBusy(true)
    try {
      const response = await fetch('/health/ready', { signal: AbortSignal.timeout(4000) })
      if (![200, 503].includes(response.status)) throw Error()
      setHealth({ ...await response.json(), api: true })
    } catch {
      setHealth({ api: false, postgres: false, redis: false })
    } finally { setBusy(false) }
  }
  useEffect(() => {
    const client = io()
    client.on('service:hello', () => setSocket(true))
    client.on('disconnect', () => setSocket(false))
    client.on('connect_error', () => setSocket(false))
    void check()
    const timer = setInterval(check, 15000)
    return () => { clearInterval(timer); client.close() }
  }, [])
  return <main className="max-w-5xl mx-auto px-6 py-10 md:py-20">
    <header className="flex justify-between items-center">
      <strong className="text-2xl tracking-tight">Seat<span className="text-teal-300">Flow</span></strong>
      <span className="font-mono text-xs text-slate-400">DEVELOPMENT / 01</span>
    </header>
    <section className="mt-12 grid md:grid-cols-2 items-center gap-12 bg-[#101a29] rounded-3xl p-7 md:p-12 border border-white/10">
      <div>
        <h1 className="text-4xl font-semibold tracking-tight">Service monitor</h1>
        <p className="text-slate-400 mt-3">Local cinema infrastructure · 15s refresh</p>
        <ul className="my-7" aria-live="polite">
          <Service name="Express API" up={health?.api ?? null}/>
          <Service name="PostgreSQL" up={health?.postgres ?? null}/>
          <Service name="Redis" up={health?.redis ?? null}/>
          <Service name="Socket.IO" up={socket}/>
        </ul>
        <button disabled={busy} onClick={check} className="cursor-pointer bg-teal-300 text-slate-950 font-semibold rounded-xl px-5 py-3 hover:bg-teal-200 disabled:opacity-60">{busy ? 'Checking…' : 'Refresh checks'}</button>
      </div>
      <div aria-hidden="true" className="mx-auto w-full max-w-80 pb-6">
        <div className="rounded-[50%] border-t-4 border-teal-200 shadow-[0_-8px_40px_#53dfce66] h-12"/>
        <div className="seats">{Array.from({length:66}, (_, i) => <i key={i}/>)}</div>
      </div>
    </section>
  </main>
}
createRoot(document.getElementById('root')!).render(<Monitor/>)
