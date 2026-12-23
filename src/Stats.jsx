import { useCallback, useEffect, useState } from 'react'

const css = `
.st{color:#2b1a10;background:#FFF8EC;padding:16px}
.st h2{margin:20px 0 8px;font-size:18px}
.st .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}
.st .kpi{background:#fff;border:1px solid #eadcc8;border-radius:8px;padding:10px}
.st .kpi strong{display:block;font-size:26px;color:#c9500c}
.st .bars{display:flex;align-items:flex-end;gap:2px;height:120px;border-bottom:1px solid #c9b8a6}
.st .bars span{flex:1;background:#F26B1D;border-radius:2px 2px 0 0}
.st .line{display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid #eadcc8}
.st button{width:auto;margin:12px 0 0;padding:8px 12px}
`

const short = d => d.split('-').reverse().slice(0, 2).join('/')

export default function Stats({ supabase }) {
  const [s, setS] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('admin_stats')
    setError(e ? e.message : '')
    if (!e) setS(data)
  }, [supabase])
  useEffect(() => { load() }, [load])

  if (error) return <p className="error-message" role="alert">Statistiques indisponibles : {error}</p>
  if (!s) return <p>Chargement des statistiques...</p>

  const max = Math.max(1, ...s.days.map(x => x.count))
  const kpis = [
    ['Commandes aujourd’hui', s.orders_today],
    ['Commandes cette semaine', s.orders_week],
    ['Commandes ce mois', s.orders_month],
    ['Clients inscrits', s.clients_total],
    ['Nouveaux clients ce mois', s.clients_month],
    ['Récompenses disponibles', s.rewards_available],
    ['Récompenses utilisées', s.rewards_used]
  ]

  return (
    <section className="st">
      <style>{css}</style>
      <div className="kpis">
        {kpis.map(([label, value]) => (
          <div className="kpi" key={label}><strong>{value}</strong>{label}</div>
        ))}
      </div>

      <h2>Commandes des 30 derniers jours</h2>
      <div className="bars" role="img" aria-label={`Maximum : ${max} commandes par jour`}>
        {s.days.map(x => (
          <span key={x.date} title={`${short(x.date)} : ${x.count}`} style={{ height: `${(x.count / max) * 100}%` }} />
        ))}
      </div>
      <div className="line">
        <small>{short(s.days[0].date)}</small>
        <small>Maximum : {max} par jour</small>
        <small>{short(s.days[s.days.length - 1].date)}</small>
      </div>

      <h2>Clients les plus fidèles</h2>
      {s.top.length === 0 && <p>Aucune commande pour l’instant.</p>}
      {s.top.map(c => (
        <div className="line" key={c.id}><span>{c.name}</span><span>{c.orders} commandes</span></div>
      ))}
      <button type="button" onClick={load}>Actualiser</button>
    </section>
  )
}