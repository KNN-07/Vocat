import { useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { Modal } from './Forms'
import { useLanguage } from './i18n'
import { validateConnection, type Connection } from './assistant'

export function ConnectionForm({ value, save, close }: {
  value: Connection, save: (value: Connection) => void, close: () => void
}) {
  const { t } = useLanguage()
  const [draft, setDraft] = useState(value)
  const [error, setError] = useState('')
  const { provider, openai } = draft
  const gemini = provider === 'gemini'
  const settings = draft[provider]

  function update(patch: Partial<Connection['openai']>) {
    setDraft({ ...draft, [provider]: { ...settings, ...patch } })
    setError('')
  }

  return <Modal title={t.connection} close={close}>
    <form className="stack" onSubmit={event => {
      event.preventDefault()
      try {
        validateConnection(draft)
        save(draft)
      } catch (err) {
        const code = err instanceof Error ? err.message : ''
        setError(code === 'endpoint' ? t.endpoint : code === 'key' ? t.key : t.modelError)
      }
    }}>
      <label>{t.provider}
        <select aria-label={t.provider} value={provider} onChange={event => {
          setDraft({ ...draft, provider: event.target.value === 'gemini' ? 'gemini' : 'openai' })
          setError('')
        }}>
          <option value="gemini">Gemini</option>
          <option value="openai">{t.compatible}</option>
        </select>
      </label>
      {!gemini && <>
        <label>{t.baseURL}
          <input type="url" autoComplete="off" required spellCheck={false} value={openai.base}
            onChange={event => update({ base: event.target.value, key: '' })}/>
        </label>
        <p className="hint">{t.endpointHint}</p>
      </>}
      <label>{t.model}
        <input required spellCheck={false} autoComplete="off" value={settings.model}
          onChange={event => update({ model: event.target.value })}/>
      </label>
      <label>{gemini ? t.keyLabel : t.apiKey}
        <input type="password" autoComplete="off" required={gemini} value={settings.key}
          onChange={event => update({ key: event.target.value })}/>
      </label>
      <p className="hint">{t.keyHelp}{' '}
        {gemini && <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">
          {t.getKey} <ExternalLink/>
        </a>}
      </p>
      {error && <p role="alert" className="error">{error}</p>}
      <button className="primary">{t.save}</button>
    </form>
  </Modal>
}
