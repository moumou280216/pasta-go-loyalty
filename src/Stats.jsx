
import { useCallback, useEffect, useState } from 'react'

const css = `
.st{color:#20352a;background:#f5f8f5;padding:16px;margin-top:12px;border-radius:18px;text-align:left}
.st h2{margin:0 0 14px;font-size:17px;color:#20352a}
.st .kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.st .kpi{display:flex;flex-direction:column;align-items:flex-start;background:#fff;border:1px solid #e9efea;border-radius:17px;padding:16px;box-shadow:0 5px 18px rgba(30,65,43,.04)}
.st .icon{display:grid;place-items:center;width:36px;height:36px;margin-bottom:12px;border-radius:11px;font-size:18px}
.st .green{background:#e7f4eb;color:#176b45}
.st .orange{background:#fff0e3;color:#e98232}
.st .label{color:#6f7e74;font-size:12px;font-weight:600}
.st .kpi strong{margin-top:4px;font-size:28px;line-height:1.2}
.st .panel{margin-top:16px;padding:18px;background:#fff;border:1px solid #e9efea;border-radius:17px}
.st .bars{display:flex;align-items:flex-end;gap:2px;height:120px;border-bottom:1px solid #dce7de}
.st .bars span{flex:1;background:#176b45;border-radius:3px 3px 0 0}
.st .line{display:flex;justify-content:space-between;gap:8px;padding:9px 0;border-bottom:1px solid #edf1ed;font-size:13px}
.st button{margin-top:14px;padding:10px 14px;border:1px solid #dce7de;border-radius:10px;background:#fff;color:#176b45;font-weight:700;cursor:pointer}
.st .section-title{margin-top:22px}
.st .error{color:#b42318;font-size:13px}
`

const short = d => d ? d.split('-').reverse().slice(0, 2).join('/') : ''

const unwrap = data => Array.isArray(data) ? data[0] : data

export default function Stats({ supabase }) {
  const [s, setS] = useState(null)
  const [roulette, setRoulette] = useState(null)
  const [error, setError] = useState('')
  const [rouletteError, setRouletteError] = useState('')
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)

    const [mainResult, rouletteResult] = await Promise.all([
      supabase.rpc('admin_stats'),
      supabase.rpc('roulette_admin_stats_secure')
    ])

    setError(mainResult.error ? mainResult.error.message : '')
    setRouletteError(rouletteResult.error ? rouletteResult.error.message : '')

    if (!mainResult.error) {
      setS(unwrap(mainResult.data))
    }

    if (!rouletteResult.error) {
      setRoulette(unwrap(rouletteResult.data))
    }

    setLoading(false)
  }, [supabase])

  useEffect(() => {
    load()
  }, [load])

  if (!s && error) {
    return (
      <p className="error-message" role="alert">
        Statistiques principales indisponibles : {error}
      </p>
    )
  }

  if (!s) return <p>Chargement des statistiques...</p>

  const days = Array.isArray(s.days) ? s.days : []
  const top = Array.isArray(s.top) ? s.top : []
  const max = Math.max(1, ...days.map(x => Number(x.count) || 0))

  const kpis = [
    ['Commandes aujourd’hui', s.orders_today, '🍝', 'green'],
    ['Commandes cette semaine', s.orders_week, '📅', 'orange'],
    ['Commandes ce mois', s.orders_month, '📈', 'green'],
    ['Clients inscrits', s.clients_total, '👥', 'orange'],
    ['Nouveaux clients ce mois', s.clients_month, '✨', 'green'],
    ['Récompenses disponibles', s.rewards_available, '🎁', 'orange'],
    ['Récompenses utilisées', s.rewards_used, '✅', 'green']
  ]

  const rouletteKpis = roulette ? [
    ['Participants', roulette.total_participants, '👥', 'green'],
    ['Cadeaux distribués', roulette.total_rewards, '🎁', 'orange'],
    ['Cadeaux disponibles', roulette.available_rewards, '🎟️', 'green'],
    ['Cadeaux utilisés', roulette.redeemed_rewards, '✅', 'orange'],
    ['Nombre d’utilisations', roulette.total_uses, '🔄', 'green']
  ] : []

  return (
    <section className="st">
      <style>{css}</style>

      <h2>Fidélité classique</h2>

      <div className="kpis">
        {kpis.map(([label, value, icon, color]) => (
          <div className="kpi" key={label}>
            <span className={`icon ${color}`} aria-hidden="true">{icon}</span>
            <span className="label">{label}</span>
            <strong>{value ?? 0}</strong>
          </div>
        ))}
      </div>

      <div className="panel">
        <h2>Commandes des 30 derniers jours</h2>

        <div className="bars" role="img" aria-label={`Maximum : ${max} commandes par jour`}>
          {days.map(x => (
            <span
              key={x.date}
              title={`${short(x.date)} : ${x.count}`}
              style={{ height: `${((Number(x.count) || 0) / max) * 100}%` }}
            />
          ))}
        </div>

        {days.length > 0 && (
          <div className="line">
            <small>{short(days[0].date)}</small>
            <small>Maximum : {max} par jour</small>
            <small>{short(days[days.length - 1].date)}</small>
          </div>
        )}
      </div>

      <div className="panel">
        <h2>Clients les plus fidèles</h2>

        {top.length === 0 && <p>Aucune commande pour l’instant.</p>}

        {top.map(c => (
          <div className="line" key={c.id}>
            <span>{c.name}</span>
            <span>{c.orders} commandes</span>
          </div>
        ))}
      </div>

      <h2 className="section-title">Roulette promotionnelle</h2>

      {rouletteError && (
        <p className="error" role="alert">
          Statistiques roulette indisponibles : {rouletteError}
        </p>
      )}

      {roulette && (
        <div className="kpis">
          {rouletteKpis.map(([label, value, icon, color]) => (
            <div className="kpi" key={label}>
              <span className={`icon ${color}`} aria-hidden="true">{icon}</span>
              <span className="label">{label}</span>
              <strong>{value ?? 0}</strong>
            </div>
          ))}
        </div>
      )}

      <button type="button" onClick={load} disabled={loading}>
        {loading ? 'Actualisation...' : 'Actualiser'}
      </button>
    </section>
  )
}
