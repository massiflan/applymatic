import { useState, type FormEvent } from 'react'
import { connect, savedConnection } from './api.ts'
import { Dialog } from './Dialog.tsx'
import { parseRepo } from './github.ts'

const NEW_REPO = 'https://github.com/new?name=applymatic-data&visibility=private'
const NEW_KEY = 'https://github.com/settings/personal-access-tokens/new?name=Applymatic&description=Guardar+mis+postulaciones&expires_in=365&contents=write'

export function ConnectDialog({ fromLocal, onClose, onConnected }: { fromLocal: boolean; onClose(): void; onConnected(): void }) {
  const [repo, setRepo] = useState(() => savedConnection()?.repo ?? '')
  const [token, setToken] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const name = parseRepo(repo)
    if (!name) return setError('Escribí el repo como usuario/applymatic-data.')
    setBusy(true)
    setError('')
    try {
      await connect({ repo: name, token: token.trim() })
      onConnected()
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }
  return (
    <Dialog title="Conectar tus datos" onClose={onClose}>
      <p className="role">Tus postulaciones se guardan en un repo privado de tu cuenta de GitHub. Esta página se comunica directo con GitHub.</p>
      <ol className="guide">
        <li><a href={NEW_REPO} target="_blank" rel="noreferrer">Creá un repo privado</a>. Si ya tenés uno para Applymatic, usá ese.</li>
        <li>
          <a href={NEW_KEY} target="_blank" rel="noreferrer">Creá una clave de acceso</a>. En "Repository access" elegí "Only select repositories" y marcá solo ese repo.
          El permiso "Contents: Read and write" ya viene cargado.
        </li>
        <li>Copiá la clave y pegala acá. Repetí este paso en cada dispositivo.</li>
      </ol>
      <form onSubmit={submit}>
        <div className="fields">
          <label className="wide">Repo<input required value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="usuario/applymatic-data" autoCapitalize="none" spellCheck={false} /></label>
          <label className="wide">Clave de acceso<input required type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder="github_pat_…" />
            <small>Queda guardada en este navegador. No la conectes en dispositivos ajenos.</small>
          </label>
        </div>
        {fromLocal && <p className="muted">Las postulaciones guardadas en esta computadora no se copian al repo.</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <footer><button className="primary" disabled={busy}>{busy ? 'Conectando…' : 'Conectar'}</button></footer>
      </form>
    </Dialog>
  )
}
