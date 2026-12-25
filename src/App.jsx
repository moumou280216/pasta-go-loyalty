import { useEffect, useMemo, useState } from 'react'
import pastaGoLogo from './pasta-go-wheel-logo.png';
import {
  ArrowRight, Check, ChefHat, CircleHelp, Copy, Gift, Instagram,
  LockKeyhole, LogOut, RefreshCw, ShieldCheck, Sparkles, Ticket, UserRound, X
} from 'lucide-react'
import { supabase, supabaseConfigured } from '../supabase'

const rewardOrder = [
  'monthly_pasta', 'free_bowl', 'second_bowl_half', 'discount_30',
  'free_drink', 'discount_15', 'extra_cheese', 'discount_10'
]

const rewardNames = {
  monthly_pasta: '4 Pasta Bowls offertes',
  free_bowl: 'Une Pasta Bowl offerte',
  second_bowl_half: 'Deuxième Bowl à -50%',
  discount_30: '-30% sur votre prochaine commande',
  free_drink: 'Une boisson offerte',
  discount_15: '-15% sur votre prochaine commande',
  extra_cheese: 'Extra Cheese offert',
  discount_10: '-10% sur votre prochaine commande'
}

function App() {
  const [page, setPage] = useState(window.location.pathname.startsWith('/staff') ? 'staff' : 'play')
  const [phone, setPhone] = useState('')
  const [firstName, setFirstName] = useState('')
  const [loading, setLoading] = useState(false)
  const [spinning, setSpinning] = useState(false)
  const [rotation, setRotation] = useState(0)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [staff, setStaff] = useState(null)
  const [staffLoading, setStaffLoading] = useState(false)
  const [giftCode, setGiftCode] = useState('')
  const [giftLoading, setGiftLoading] = useState(false)
  const [giftResult, setGiftResult] = useState(null)
  const [lookupPhone, setLookupPhone] = useState('')
  const [lookupLoading, setLookupLoading] = useState(false)
  const [lookupResult, setLookupResult] = useState(null)
  const [lookupError, setLookupError] = useState('')
  const [stats, setStats] = useState(null)
  const [statsLoading, setStatsLoading] = useState(false)
  const [winners, setWinners] = useState([])
  const [winnersLoading, setWinnersLoading] = useState(false)
  const [winnersError, setWinnersError] = useState('')

  const rewardIndex = useMemo(
    () => Math.max(0, rewardOrder.indexOf(result?.reward_key)),
    [result]
  )

  useEffect(() => {
    const onPop = () => setPage(window.location.pathname.startsWith('/staff') ? 'staff' : 'play')
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  useEffect(() => {
    if (!supabaseConfigured) return
    let alive = true

    const restore = async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session || !alive) return
      const { data: role } = await supabase.rpc('my_role')
      if (alive && ['admin', 'cashier'].includes(role)) {
        setStaff({ email: session.user.email, role })
      } else if (session) {
        await supabase.auth.signOut()
      }
    }
    restore()

    const { data: listener } = supabase.auth.onAuthStateChange(async (event) => {
      if (event === 'SIGNED_OUT' && alive) {
        setStaff(null)
        setStats(null)
        setWinners([])
        setGiftResult(null)
      }
    })
    return () => {
      alive = false
      listener.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (staff) {
      window.history.replaceState({}, '', '/staff')
      setPage('staff')
      if (staff.role === 'admin') {
        loadStats()
        loadWinners()
      }
    } else if (page === 'staff') {
      window.history.replaceState({}, '', '/staff')
    } else {
      window.history.replaceState({}, '', '/')
    }
  }, [staff])

  async function spin() {
    setError('')
    setNotice('')
    setResult(null)
    if (!phone.trim()) return setError('Saisissez votre numéro de téléphone.')
    if (!/^(?:\+?216)?[\s.-]*[0-9\s.-]{8,}$/.test(phone.trim())) {
      return setError('Saisissez un numéro tunisien valide.')
    }
    setLoading(true)
    try {
      const { data, error: rpcError } = await supabase.rpc('roulette_spin', {
        p_phone: phone.trim(),
        p_first_name: firstName.trim() || null
      })
      if (rpcError) throw rpcError
      if (!data?.success || !data?.code) throw new Error('Le tirage n’a pas pu être effectué.')
      const idx = rewardOrder.indexOf(data.reward_key)
      if (idx < 0) throw new Error('Récompense inconnue. Contactez Pasta Go.')
      setSpinning(true)
      setRotation(prev => prev + 1800 + (360 - (idx * 45 + 22.5)))
      window.setTimeout(() => {
        setResult(data)
        setSpinning(false)
      }, 4800)
    } catch (e) {
      setError(e.message || 'Une erreur est survenue. Réessayez.')
      setSpinning(false)
    } finally {
      setLoading(false)
    }
  }

  async function login(e) {
    e.preventDefault()
    setError('')
    setNotice('')
    setStaffLoading(true)
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(), password
      })
      if (authError) throw authError
      const { data: role, error: roleError } = await supabase.rpc('my_role')
      if (roleError) throw roleError
      if (!['admin', 'cashier'].includes(role)) {
        await supabase.auth.signOut()
        throw new Error('Ce compte ne possède pas les droits administrateur ou caissier.')
      }
      setStaff({ email: data.user.email, role })
      setPassword('')
    } catch (e) {
      setError(e.message || 'Connexion impossible.')
    } finally {
      setStaffLoading(false)
    }
  }

  async function logout() {
    await supabase.auth.signOut()
    setStaff(null)
    setPage('play')
    window.history.replaceState({}, '', '/')
  }

  async function redeem(e) {
    e.preventDefault()
    setError('')
    setNotice('')
    setGiftResult(null)
    if (!giftCode.trim()) return setError('Saisissez le code cadeau.')
    setGiftLoading(true)
    try {
      const { data, error: rpcError } = await supabase.rpc('roulette_redeem', {
        p_code: giftCode.trim()
      })
      if (rpcError) throw rpcError
      if (!data?.success) throw new Error('La validation du cadeau a échoué.')
      setGiftResult(data)
      setGiftCode('')
      setNotice(data.status === 'redeemed'
        ? 'Cadeau entièrement utilisé.'
        : `Cadeau validé. Il reste ${data.remaining_uses} utilisation(s).`)
    } catch (e) {
      setError(e.message || 'Impossible de valider ce code.')
    } finally {
      setGiftLoading(false)
    }
  }

  async function findGiftByPhone(e) {
    e.preventDefault()
    setLookupError('')
    setLookupResult(null)
    setGiftResult(null)
    setError('')
    setNotice('')
    const digits = lookupPhone.replace(/\D/g, '')
    const local = digits.startsWith('00216') ? digits.slice(-8) : digits.startsWith('216') ? digits.slice(-8) : digits
    if (!/^\d{8}$/.test(local)) {
      setLookupError('Saisissez un numéro tunisien valide (8 chiffres).')
      return
    }
    setLookupLoading(true)
    try {
      const { data, error: rpcError } = await supabase.rpc('roulette_admin_find_by_phone', {
        p_phone: lookupPhone.trim()
      })
      if (rpcError) throw rpcError
      if (!data?.success) throw new Error(data?.message || 'Aucun cadeau trouvé pour ce numéro.')
      setLookupResult(data)
    } catch (e) {
      setLookupError(e.message || 'Recherche impossible.')
    } finally {
      setLookupLoading(false)
    }
  }

  async function loadStats() {
    if (!supabase || staff?.role !== 'admin') return
    setStatsLoading(true)
    try {
      const { data, error: rpcError } = await supabase.rpc('roulette_admin_stats')
      if (rpcError) throw rpcError
      setStats(data)
    } catch (e) {
      setError(e.message || 'Impossible de charger les statistiques.')
    } finally {
      setStatsLoading(false)
    }
  }

  async function loadWinners() {
    if (!supabase || staff?.role !== 'admin') return
    setWinnersLoading(true)
    setWinnersError('')
    try {
      const { data, error: rpcError } = await supabase.rpc('roulette_admin_winners')
      if (rpcError) throw rpcError
      setWinners(Array.isArray(data) ? data : [])
    } catch (e) {
      setWinnersError(e.message || 'Impossible de charger la liste des gagnants.')
    } finally {
      setWinnersLoading(false)
    }
  }

  function formatDate(value) {
    if (!value) return '—'
    return new Date(value).toLocaleString('fr-FR', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    })
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(result.code)
      setNotice('Code cadeau copié.')
    } catch {
      setNotice('Copie impossible : notez votre code.')
    }
  }

  if (!supabaseConfigured) {
    return (
      <main className="setup-screen">
        <div className="setup-card">
          <div className="brand-mark"><ChefHat size={24} /></div>
          <p className="eyebrow">PASTA GO · CONFIGURATION</p>
          <h1>Connexion Supabase manquante</h1>
          <p>Créez le fichier <code>.env</code> à la racine du projet et renseignez les deux variables indiquées dans le fichier <code>.env.example</code>.</p>
        </div>
      </main>
    )
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" onClick={e => { e.preventDefault(); setPage('play'); setResult(null); window.history.pushState({}, '', '/') }}>
          <span className="brand-icon"><ChefHat size={22} /></span>
          <span>PASTA GO<span className="brand-dot">.</span><small>MORE PASTA. LESS DRAMA.</small></span>
        </a>
        <div className="top-actions">
          {staff ? (
            <button className="nav-link" onClick={logout}><LogOut size={16} /> Déconnexion</button>
          ) : (
            <button className="nav-link" onClick={() => { setPage('staff'); window.history.pushState({}, '', '/staff'); setError('') }}>
              <LockKeyhole size={16} /> Espace équipe
            </button>
          )}
        </div>
      </header>

      {page === 'play' && !staff && (
        <main className="hero-layout">
          <section className="hero-copy">
            <div className="pill"><Sparkles size={14} /> PASTA · FUN · GOOD VIBES</div>
            <h1>SPIN IT. WIN IT. <em>EAT IT.</em></h1>
            <p className="hero-lead">La pasta, les surprises et du <em>fun</em> à chaque tour !</p>
            <div className="hero-points">
              <span><Check size={16} /> Participation gratuite</span>
              <span><Check size={16} /> Une seule participation par numéro</span>
            </div>
            <div className="social-actions">
              <a className="instagram-cta instagram-cta-main" href="https://www.instagram.com/pastago_tn/" target="_blank" rel="noreferrer">
                <Instagram size={22} /> S'ABONNER SUR INSTAGRAM <ArrowRight size={19} />
              </a>
              <a className="instagram-cta instagram-cta-alt" href="https://www.instagram.com/pastago_tn/" target="_blank" rel="noreferrer">
                <Instagram size={20} /> SUIVRE PASTA GO <span>@pastago_tn</span>
              </a>
            </div>
          </section>

          <section className="game-card">
            <div className="game-card-head">
              <div><span className="eyebrow">PASTA GO SPECIAL</span><h2>La roulette</h2></div>
              <span className="sparkle-badge"><Gift size={20} /></span>
            </div>
            {!result ? (
              <>
                <div className={`wheel-wrap ${spinning ? 'is-spinning' : ''}`}>
                  <div className="wheel-pointer" />
                  <div className="wheel" style={{ transform: `rotate(${rotation}deg)` }}>
                    {rewardOrder.map((key, i) => {
                      const wheelLabels = {
                        monthly_pasta: '4 FREE BOWLS\n1 PER WEEK',
                        free_bowl: '1 FREE\nPASTA BOWL',
                        second_bowl_half: '2ND BOWL\n50% OFF',
                        discount_30: '30% OFF\nNEXT ORDER',
                        free_drink: 'FREE\nDRINK',
                        discount_15: '15% OFF\nNEXT ORDER',
                        extra_cheese: 'FREE EXTRA\nCHEESE',
                        discount_10: '10% OFF\nNEXT ORDER'
                      }
                      const angle = i * 45 + 22.5
                      return (
                        <div className="wheel-label" key={key} style={{ transform: `rotate(${angle}deg) translateY(clamp(-145px, -33vw, -112px)) rotate(-${angle}deg)` }}>
                          <span>{wheelLabels[key]}</span>
                        </div>
                      )
                    })}
                    <div className="wheel-center">
                      <img src={pastaGoLogo} alt="Pasta Go" />
                    </div>
                  </div>
                </div>
                <div className="form-intro"><strong>Prêt à jouer ?</strong><span>Entrez vos coordonnées pour lancer la roue.</span></div>
                <form className="play-form" onSubmit={e => { e.preventDefault(); spin() }}>
                  <label>Votre numéro de téléphone</label>
                  <div className="input-wrap"><span className="phone-prefix">+216</span><input value={phone} onChange={e => setPhone(e.target.value)} placeholder="XX XXX XXX" inputMode="tel" autoComplete="tel" /></div>
                  <label>Votre prénom <span className="optional">(facultatif)</span></label>
                  <div className="input-wrap"><UserRound size={17} /><input value={firstName} onChange={e => setFirstName(e.target.value)} placeholder="Comment vous appelez-vous ?" autoComplete="given-name" /></div>
                  {error && <div className="alert error"><X size={16} />{error}</div>}
                  <button className="primary-button" disabled={loading || spinning}>
                    {loading || spinning ? 'LA ROUE TOURNE…' : <>JOUER À LA ROULETTE <ArrowRight size={18} /></>}
                  </button>
                  <p className="legal-note"><ShieldCheck size={14} /> Votre numéro sert uniquement à limiter les participations multiples.</p>
                </form>
              </>
            ) : (
              <div className="result-panel">
                <div className="result-confetti">🎉</div>
                <span className="eyebrow">FÉLICITATIONS !</span>
                <h2>Vous avez gagné</h2>
                <p className="prize-name">{result.reward_label || rewardNames[result.reward_key]}</p>
                {result.reward_key === 'monthly_pasta' && <p className="prize-detail">Votre cadeau comprend 4 Pasta Bowls, à raison d'une par semaine.</p>}
                <div className="code-box"><span>VOTRE CODE CADEAU</span><strong>{result.code}</strong><button type="button" onClick={copyCode}><Copy size={15} /> Copier</button></div>
                <p className="redeem-hint"><Ticket size={16} /> Présentez ce code à la caisse de Pasta Go.</p>
                {notice && <div className="alert success"><Check size={16} />{notice}</div>}
                <button className="outline-button" onClick={() => { setResult(null); setPhone(''); setFirstName(''); setNotice(''); setError('') }}>Fermer</button>
              </div>
            )}
          </section>
          <footer className="page-footer"><span className="footer-slogan">MORE PASTA. LESS DRAMA. ♥</span><small>© {new Date().getFullYear()} PASTA GO · STREET FOOD</small></footer>
        </main>
      )}

      {page === 'staff' && !staff && (
        <main className="staff-login-wrap">
          <form className="staff-login-card" onSubmit={login}>
            <span className="staff-icon"><LockKeyhole size={24} /></span>
            <p className="eyebrow">ACCÈS SÉCURISÉ</p>
            <h1>Espace équipe</h1>
            <p className="muted">Connectez-vous avec votre compte administrateur ou caissier.</p>
            <label>Adresse e-mail</label>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="nom@pastago.tn" autoComplete="username" required />
            <label>Mot de passe</label>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Votre mot de passe" autoComplete="current-password" required />
            {error && <div className="alert error"><X size={16} />{error}</div>}
            <button className="primary-button" disabled={staffLoading}>{staffLoading ? 'CONNEXION…' : 'SE CONNECTER'} <ArrowRight size={17} /></button>
            <button type="button" className="back-link" onClick={() => { setPage('play'); window.history.pushState({}, '', '/') }}>← Retour à la roulette</button>
          </form>
        </main>
      )}

      {staff && page === 'staff' && (
        <main className="staff-dashboard">
          <div className="dashboard-heading">
            <div><p className="eyebrow">PASTA GO · ESPACE ÉQUIPE</p><h1>Bonjour{staff.role === 'admin' ? ', administrateur' : ', équipe'}.</h1><p className="muted">{staff.email} · {staff.role === 'admin' ? 'Administrateur' : 'Caissier'}</p></div>
            <span className="role-chip"><ShieldCheck size={15} /> {staff.role}</span>
          </div>
          {staff.role === 'admin' && (
            <section className="stats-card">
              <div className="section-title"><div><span className="eyebrow">VUE D'ENSEMBLE</span><h2>La roulette en chiffres</h2></div><button className="icon-button" onClick={loadStats} disabled={statsLoading}><RefreshCw size={17} /></button></div>
              {statsLoading ? <p className="muted">Chargement…</p> : stats ? <div className="stats-grid"><div><strong>{stats.participants ?? 0}</strong><span>Participants</span></div><div><strong>{stats.available ?? 0}</strong><span>Cadeaux disponibles</span></div><div><strong>{stats.redeemed ?? 0}</strong><span>Cadeaux terminés</span></div></div> : <p className="muted">Actualisez pour charger les statistiques.</p>}
            </section>
          )}
          {staff.role === 'admin' && (
            <section className="winners-card">
              <div className="section-title">
                <div>
                  <span className="eyebrow">SUIVI DES PARTICIPATIONS</span>
                  <h2>Liste des gagnants</h2>
                  <p className="muted">Tous les cadeaux attribués, du plus récent au plus ancien.</p>
                </div>
                <button className="icon-button" onClick={loadWinners} disabled={winnersLoading} aria-label="Actualiser les gagnants">
                  <RefreshCw size={17} />
                </button>
              </div>
              {winnersError && <div className="alert error">{winnersError}</div>}
              {winnersLoading ? (
                <p className="muted">Chargement des gagnants…</p>
              ) : winners.length === 0 ? (
                <p className="muted">Aucun gagnant à afficher pour le moment.</p>
              ) : (
                <div className="winners-table-wrap">
                  <table className="winners-table">
                    <thead>
                      <tr>
                        <th>Participant</th>
                        <th>Cadeau gagné</th>
                        <th>Code cadeau</th>
                        <th>Date</th>
                        <th>Utilisations</th>
                        <th>Statut</th>
                      </tr>
                    </thead>
                    <tbody>
                      {winners.map((winner) => (
                        <tr key={winner.code}>
                          <td>
                            <strong>{winner.first_name || 'Sans prénom'}</strong>
                            <span>{winner.phone}</span>
                          </td>
                          <td>{winner.reward_label}</td>
                          <td><code>{winner.code}</code></td>
                          <td>{formatDate(winner.reward_created_at || winner.participant_created_at)}</td>
                          <td>{winner.uses_count ?? 0} / {winner.max_uses ?? 1}</td>
                          <td>
                            <span className={`winner-status ${winner.reward_status === 'available' ? 'is-available' : winner.reward_status === 'redeemed' ? 'is-redeemed' : 'is-other'}`}>
                              {winner.reward_status === 'available' ? 'Disponible' : winner.reward_status === 'redeemed' ? 'Utilisé' : winner.reward_status || 'Inconnu'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
          <section className="redeem-card">
            <span className="redeem-icon"><Ticket size={23} /></span>
            <p className="eyebrow">VALIDATION EN CAISSE</p>
            <h2>Vérifier un cadeau</h2>
            <p className="muted">Saisissez le code communiqué par le client. La validation est enregistrée immédiatement.</p>
            {staff.role === 'admin' && (
              <div className="admin-phone-lookup">
                <h3>Le client a perdu son code ?</h3>
                <p className="muted">Retrouvez son cadeau avec le numéro de téléphone utilisé lors de sa participation.</p>
                <form onSubmit={findGiftByPhone}>
                  <label>Numéro de téléphone du client</label>
                  <input
                    value={lookupPhone}
                    onChange={e => setLookupPhone(e.target.value)}
                    placeholder="XX XXX XXX ou +216 XX XXX XXX"
                    inputMode="tel"
                    autoComplete="tel"
                  />
                  {lookupError && <div className="alert error"><X size={16} />{lookupError}</div>}
                  <button type="submit" className="outline-button" disabled={lookupLoading}>
                    {lookupLoading ? 'RECHERCHE…' : 'RECHERCHER LE CADEAU'}
                  </button>
                </form>
                {lookupResult && (
                  <div className="gift-result admin-lookup-result">
                    <strong>{lookupResult.reward_label}</strong>
                    <span>{lookupResult.first_name || 'Client'} · {lookupResult.phone}</span>
                    <span>Code : <code>{lookupResult.code}</code></span>
                    <span>Utilisations : {lookupResult.uses_count ?? 0} / {lookupResult.max_uses ?? 1}</span>
                    <span>Statut : {lookupResult.reward_status === 'available' ? 'Disponible' : lookupResult.reward_status === 'redeemed' ? 'Utilisé' : lookupResult.reward_status}</span>
                    {lookupResult.reward_status !== 'redeemed' && (lookupResult.uses_count ?? 0) < (lookupResult.max_uses ?? 1) && (
                      <button type="button" className="primary-button" onClick={() => { setGiftCode(lookupResult.code); setNotice('Code retrouvé. Vérifiez les informations puis validez le cadeau ci-dessous.'); setError('') }}>
                        UTILISER CE CODE POUR LA VALIDATION <ArrowRight size={16} />
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
            <form onSubmit={redeem}>
              <label>Code cadeau</label>
              <input value={giftCode} onChange={e => setGiftCode(e.target.value.toUpperCase())} placeholder="PG-XXXXXXXXXXXX" autoCapitalize="characters" />
              {error && <div className="alert error"><X size={16} />{error}</div>}
              {notice && <div className="alert success"><Check size={16} />{notice}</div>}
              {giftResult && <div className="gift-result"><strong>{giftResult.reward_label}</strong><span>Utilisations : {giftResult.uses_count} / {giftResult.max_uses}</span><span>{giftResult.remaining_uses} restante(s)</span></div>}
              <button className="primary-button" disabled={giftLoading}>{giftLoading ? 'VÉRIFICATION…' : 'VALIDER LE CADEAU'} <Check size={17} /></button>
            </form>
          </section>
          <p className="dashboard-foot"><CircleHelp size={15} /> Un cadeau mensuel peut être utilisé une fois tous les 7 jours, jusqu'à 4 fois.</p>
        </main>
      )}
    </div>
  )
}

export default App
