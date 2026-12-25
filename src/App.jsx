
import { useState, useEffect } from 'react'
import { LayoutDashboard, Users, Gift, UserRoundCog, ScanLine, LogOut, ChevronRight, Utensils, ArrowLeft, ShieldCheck } from 'lucide-react'
import { supabase } from './supabase'
import { QRCodeSVG } from 'qrcode.react'
import { Html5Qrcode } from 'html5-qrcode'
import AdminPlus from './AdminPlus'
import './style.css'

const rewardLabel = tier =>
  tier.type === 'free_dish'
    ? 'un plat au choix offert'
    : `-${tier.percent}% sur toute la commande`

// Convertit une saisie JJ/MM/AAAA en AAAA-MM-JJ pour Supabase.
function birthDateToISO(value) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(value || '').trim())
  if (!match) return null
  const [, day, month, year] = match
  const date = new Date(Number(year), Number(month) - 1, Number(day))
  if (date.getFullYear() !== Number(year) || date.getMonth() !== Number(month) - 1 || date.getDate() !== Number(day)) return null
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  if (date > today) return null
  return `${year}-${month}-${day}`
}

function formatBirthDateInput(value) {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 8)
  if (digits.length <= 2) return digits
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
}

// Bannière de fête avec confettis
function Celebration({ title, text }) {
  return (
    <div role="status" style={{ position: 'relative', overflow: 'hidden', textAlign: 'center', padding: '24px 16px', margin: '16px 0', borderRadius: 16, background: '#e96b26', color: '#fff' }}>
      <style>{'@keyframes confetti { from { transform: translateY(-30px) rotate(0); opacity: 1 } to { transform: translateY(170px) rotate(360deg); opacity: 0 } }'}</style>
      {Array.from({ length: 14 }, (_, i) => (
        <span key={i} aria-hidden="true" style={{ position: 'absolute', top: 0, left: `${i * 7 + 2}%`, opacity: 0, animation: `confetti 2.5s ease-in ${(i % 5) * 0.3}s 3` }}>
          {['🎉', '✨', '🎊', '🍝'][i % 4]}
        </span>
      ))}
      <div style={{ fontSize: 40 }}>🎉</div>
      <strong style={{ display: 'block', fontSize: 22 }}>{title}</strong>
      <span>{text}</span>
    </div>
  )
}

function App() {
  // Navigation
  const [view, setView] = useState('client')
  const [adminSection, setAdminSection] = useState('stats')

  // Client
  const [firstName, setFirstName] = useState('')
  const [phone, setPhone] = useState('')
  const [dateOfBirth, setDateOfBirth] = useState('')
  const [consent, setConsent] = useState(false)
  const [card, setCard] = useState(null)
  const [clientLoading, setClientLoading] = useState(false)
  const [clientMode, setClientMode] = useState('register')
  const [celebration, setCelebration] = useState(null)

  // Personnel
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [staff, setStaff] = useState(null)
  const [staffLoading, setStaffLoading] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [passwordResetLoading, setPasswordResetLoading] = useState(false)

  // Caisse
  const [scannerActive, setScannerActive] = useState(false)
  const [cashierCard, setCashierCard] = useState(null)
  const [scannedQr, setScannedQr] = useState('')
  const [ticket, setTicket] = useState('')
  const [reason, setReason] = useState('')
  const [orderLoading, setOrderLoading] = useState(false)
  const [rouletteCode, setRouletteCode] = useState('')
  const [rouletteRedeemLoading, setRouletteRedeemLoading] = useState(false)

  // Messages
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Vérifier la session du personnel au démarrage
  useEffect(() => {
    let mounted = true

    async function restoreStaffSession() {
      const { data } = await supabase.auth.getSession()
      const session = data?.session

      if (!session) return

      const { data: role, error: roleError } =
        await supabase.rpc('my_role')

      if (!mounted) return

      if (roleError || !['admin', 'cashier'].includes(role)) {
        await supabase.auth.signOut()
        return
      }

      setStaff({
        email: session.user.email,
        role
      })
    }

    restoreStaffSession()

    const { data: listener } =
      supabase.auth.onAuthStateChange((event, session) => {
        if (event === 'PASSWORD_RECOVERY') {
          if (mounted) {
            setError('')
            setSuccess('')
            setNewPassword('')
            setConfirmNewPassword('')
            setView('passwordReset')
          }
          return
        }

        if (event === 'SIGNED_OUT' || !session) {
          if (mounted) setStaff(null)
        }
      })

    return () => {
      mounted = false
      listener.subscription.unsubscribe()
    }
  }, [])

  // Restaurer automatiquement la carte client sur cet appareil
  useEffect(() => {
    let mounted = true

    async function restoreClientCard() {
      const token = localStorage.getItem('pasta_go_access_token')
      if (!token) return

      setClientLoading(true)
      try {
        const { data, error: cardError } = await supabase.rpc('get_card', {
          p_token: token
        })

        if (cardError) throw cardError
        if (!mounted) return

        if (data?.first_name) {
          setCard(data)
        } else {
          localStorage.removeItem('pasta_go_access_token')
        }
      } catch (err) {
        console.error('Restauration carte client :', err)
        if (mounted) {
          // On garde le jeton : une coupure réseau ne doit pas faire perdre la carte
          setError('Impossible de charger votre carte pour le moment. Vérifiez votre connexion puis actualisez la page.')
        }
      } finally {
        if (mounted) setClientLoading(false)
      }
    }

    restoreClientCard()
    return () => { mounted = false }
  }, [])

  // Actualiser la carte affichée pour voir les nouvelles commandes
  useEffect(() => {
    if (!card || view !== 'client') return

    let active = true
    const timer = setInterval(async () => {
      const token = localStorage.getItem('pasta_go_access_token')
      if (!token || document.hidden) return
      const { data } = await supabase.rpc('get_card', { p_token: token })
      if (active && data?.first_name) setCard(data)
    }, 10000)

    return () => {
      active = false
      clearInterval(timer)
    }
  }, [card?.qr_code, view])

  // Inscription client et création de la carte
  async function handleRegister() {
    setError('')
    setSuccess('')

    if (!firstName.trim()) {
      setError('Saisissez votre prénom.')
      return
    }

    if (!phone.trim()) {
      setError('Saisissez votre numéro de téléphone.')
      return
    }

    if (!dateOfBirth.trim()) {
      setError('Saisissez votre date de naissance au format JJ/MM/AAAA.')
      return
    }
    const birthDateISO = birthDateToISO(dateOfBirth)
    if (!birthDateISO) {
      setError('Date invalide. Utilisez le format JJ/MM/AAAA et une date passée.')
      return
    }

    if (!consent) {
      setError('Vous devez accepter le consentement pour créer votre carte.')
      return
    }

    setClientLoading(true)

    try {
      const { data: token, error: registerError } = await supabase.rpc(
        'register_client',
        {
          p_first_name: firstName.trim(),
          p_phone: phone.trim(),
          p_date_of_birth: birthDateISO,
          p_consent: consent
        }
      )

      if (registerError) throw registerError
      if (!token) throw new Error('La création de votre carte a échoué.')

      const { data, error: cardError } = await supabase.rpc('get_card', {
        p_token: token
      })

      if (cardError) throw cardError
      if (!data?.first_name) {
        throw new Error('Votre carte a été créée, mais elle ne peut pas être chargée.')
      }

      localStorage.setItem('pasta_go_access_token', token)
      setCard(data)
      setFirstName('')
      setPhone('')
      setDateOfBirth('')
      setConsent(false)
      setError('')
      setSuccess('Votre carte de fidélité Pasta Go a été créée !')
    } catch (err) {
      console.error('Inscription client :', err)
      setError(
        err.message?.includes('déjà une carte') || err.code === '23505'
          ? 'Ce numéro possède déjà une carte. Utilisez « J’ai déjà une carte ».'
          : (err.message || 'Inscription impossible. Vérifiez vos informations et réessayez.')
      )
    } finally {
      setClientLoading(false)
    }
  }

  // Connexion d'un client existant
  async function handleClientLogin() {
    setError('')
    setSuccess('')

    if (!phone.trim() || !dateOfBirth.trim()) {
      setError('Saisissez votre numéro de téléphone et votre date de naissance.')
      return
    }
    const birthDateISO = birthDateToISO(dateOfBirth)
    if (!birthDateISO) {
      setError('Date invalide. Utilisez le format JJ/MM/AAAA et une date passée.')
      return
    }

    setClientLoading(true)

    try {
      const { data: token, error: loginError } = await supabase.rpc('login_client', {
        p_phone: phone.trim(),
        p_date_of_birth: birthDateISO
      })

      if (loginError) throw loginError
      if (!token) {
        setError('Numéro ou date de naissance incorrect. Après 5 erreurs, patientez 15 minutes.')
        return
      }

      const { data, error: cardError } = await supabase.rpc('get_card', {
        p_token: token
      })

      if (cardError) throw cardError
      if (!data?.first_name) throw new Error('Carte introuvable.')

      localStorage.setItem('pasta_go_access_token', token)
      setCard(data)
      setPhone('')
      setDateOfBirth('')
    } catch (err) {
      console.error('Connexion client :', err)
      setError('Connexion impossible pour le moment. Réessayez.')
    } finally {
      setClientLoading(false)
    }
  }

  // Déconnexion client
  function handleClientLogout() {
    if (!window.confirm('Voulez-vous vous déconnecter ? Vous pourrez revenir avec votre numéro et votre date de naissance.')) return

    localStorage.removeItem('pasta_go_access_token')
    setCard(null)
    setFirstName('')
    setPhone('')
    setDateOfBirth('')
    setConsent(false)
    setError('')
    setSuccess('')
  }

  // Connexion personnel
  async function handleStaffLogin() {
    setError('')
    setSuccess('')

    if (!email.trim() || !password) {
      setError('Saisissez votre e-mail et votre mot de passe.')
      return
    }

    setStaffLoading(true)

    try {
      const { data, error: authError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password
        })

      if (authError) throw authError

      const { data: role, error: roleError } =
        await supabase.rpc('my_role')

      if (roleError) throw roleError

      if (!['admin', 'cashier'].includes(role)) {
        await supabase.auth.signOut()
        throw new Error(
          'Accès refusé. Votre compte ne possède pas le rôle admin ou cashier, ou est désactivé.'
        )
      }

      setStaff({
        email: data.user.email,
        role
      })

      setPassword('')
      setError('')
      setView('cashier')
    } catch (err) {
      console.error('Connexion personnel :', err)
      setError(
        err.message || 'Connexion impossible. Vérifiez vos identifiants.'
      )
    } finally {
      setStaffLoading(false)
    }
  }

  // Demander un lien de réinitialisation du mot de passe personnel
  async function handleForgotPassword() {
    setError('')
    setSuccess('')

    if (!email.trim()) {
      setError('Saisissez votre adresse e-mail pour recevoir le lien.')
      return
    }

    setPasswordResetLoading(true)

    try {
      const { error: resetError } =
        await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/`
        })

      if (resetError) throw resetError

      setSuccess('Si cette adresse correspond à un compte autorisé, un e-mail de réinitialisation va être envoyé.')
    } catch (err) {
      console.error('Demande de réinitialisation :', err)
      setError(err.message || 'Impossible d’envoyer le lien de réinitialisation.')
    } finally {
      setPasswordResetLoading(false)
    }
  }

  // Enregistrer le nouveau mot de passe après ouverture du lien reçu par e-mail
  async function handleUpdatePassword() {
    setError('')
    setSuccess('')

    if (newPassword.length < 8) {
      setError('Le nouveau mot de passe doit contenir au moins 8 caractères.')
      return
    }

    if (newPassword !== confirmNewPassword) {
      setError('Les deux mots de passe ne correspondent pas.')
      return
    }

    setPasswordResetLoading(true)

    try {
      const { error: updateError } =
        await supabase.auth.updateUser({ password: newPassword })

      if (updateError) throw updateError

      await supabase.auth.signOut()
      setNewPassword('')
      setConfirmNewPassword('')
      setPassword('')
      setView('staffLogin')
      setSuccess('Mot de passe modifié. Vous pouvez maintenant vous connecter.')
    } catch (err) {
      console.error('Modification du mot de passe :', err)
      setError(err.message || 'Impossible de modifier le mot de passe.')
    } finally {
      setPasswordResetLoading(false)
    }
  }

  // Déconnexion personnel
  async function handleStaffLogout() {
    await supabase.auth.signOut()

    setStaff(null)
    setCashierCard(null)
    setCelebration(null)
    setScannedQr('')
    setScannerActive(false)
    setTicket('')
    setReason('')
    setRouletteCode('')
    setEmail('')
    setPassword('')
    setError('')
    setSuccess('')
    setView('client')
  }

  // Vérification du QR et récupération de la fiche client
  async function handleQrScan(qrValue) {
    setError('')
    setSuccess('')

    try {
      const { data, error: qrError } =
        await supabase.rpc('staff_get_card_by_qr', {
          p_qr: qrValue.trim()
        })

      if (qrError) throw qrError

      if (!data || !data.client_id) {
        throw new Error('Carte client introuvable.')
      }

      setCelebration(null)
      setScannedQr(qrValue.trim())
      setCashierCard(data)
      setScannerActive(false)
      setTicket('')
      setReason('')
    } catch (err) {
      console.error('Scan QR :', err)
      setError(err.message || 'QR code invalide.')
    }
  }

  // Scanner QR : demande explicitement la caméra arrière du téléphone.
  useEffect(() => {
    if (!scannerActive || view !== 'cashier' || cashierCard) return

    let html5QrCode
    let cancelled = false
    let started = false
    let alreadyScanned = false

    const startScanner = async () => {
      try {
        html5QrCode = new Html5Qrcode('qr-reader')
        await html5QrCode.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 230, height: 230 }, aspectRatio: 1 },
          async (decodedText) => {
            if (alreadyScanned || cancelled) return
            alreadyScanned = true
            try {
              if (html5QrCode?.isScanning) await html5QrCode.stop()
            } catch (err) {
              console.warn('Arrêt du scanner après lecture :', err)
            }
            await handleQrScan(decodedText)
          },
          () => {}
        )
        started = true
        if (cancelled && html5QrCode?.isScanning) {
          await html5QrCode.stop()
          html5QrCode.clear()
        }
      } catch (err) {
        console.error('Démarrage caméra arrière :', err)
        if (!cancelled) {
          setError('Impossible d’ouvrir la caméra arrière. Vérifiez l’autorisation caméra et utilisez le site en HTTPS.')
          setScannerActive(false)
        }
      }
    }

    startScanner()

    return () => {
      cancelled = true
      if (html5QrCode) {
        const cleanup = async () => {
          try {
            if (started && html5QrCode.isScanning) await html5QrCode.stop()
          } catch (err) {
            console.warn('Nettoyage du scanner :', err)
          }
          try { html5QrCode.clear() } catch (err) { /* déjà nettoyé */ }
        }
        cleanup()
      }
    }
  }, [scannerActive, view, cashierCard])

  // Confirmation de commande
  async function handleAddOrder() {
    if (!cashierCard || !staff) return

    setError('')
    setSuccess('')

    if (!window.crypto?.randomUUID) {
      setError('Navigateur incompatible avec la validation sécurisée.')
      return
    }

    if (staff.role === 'admin' && reason.trim().length > 500) {
      setError('Le motif ne doit pas dépasser 500 caractères.')
      return
    }

    setOrderLoading(true)
    setCelebration(null)

    // Un identifiant unique par tentative
    const requestId = window.crypto.randomUUID()

    try {
      const { data, error: orderError } =
        await supabase.rpc('add_order', {
          p_client: cashierCard.client_id,
          p_request: requestId,
          p_ticket: ticket.trim() || null,
          p_keep: true,
          p_reason:
            staff.role === 'admin'
              ? reason.trim() || null
              : null
        })

      if (orderError) throw orderError

      if (!data) {
        throw new Error('Réponse invalide du serveur.')
      }

      const unlocked = cashierTiers.find(t => Number(t.at) === Number(data.position))
      if (unlocked && !data.duplicate) setCelebration(unlocked)

      setSuccess(
        data.duplicate
          ? `Cette commande a déjà été enregistrée. Position : ${data.position}.`
          : `Commande validée ! Progression : ${data.position}.`
      )

      // Actualiser la fiche client après validation
      const qrValue = scannedQr

      if (qrValue) {
        const { data: updatedCard, error: refreshError } =
          await supabase.rpc('staff_get_card_by_qr', {
            p_qr: qrValue
          })

        if (!refreshError && updatedCard) {
          setCashierCard(updatedCard)
        } else {
          setCashierCard(null)
          setSuccess('Commande enregistrée. Scannez à nouveau la carte pour actualiser.')
        }
      } else {
        setCashierCard(null)
      }

      setTicket('')
      setReason('')
    } catch (err) {
      console.error('Validation commande :', err)
      setError(
        err.message || 'Impossible de valider la commande.'
      )
    } finally {
      setOrderLoading(false)
    }
  }

  // Validation d'un cadeau issu de la roulette promotionnelle
  async function handleRouletteRedeem() {
    const code = rouletteCode.trim().toUpperCase()
    if (!code) {
      setError('Saisissez le code du cadeau.')
      return
    }
    if (!window.confirm(`Confirmer l'utilisation du cadeau ${code} ?`)) return

    setError('')
    setSuccess('')
    setRouletteRedeemLoading(true)
    try {
      const { data, error: redeemError } = await supabase.rpc('roulette_redeem', {
        p_code: code
      })
      if (redeemError) throw redeemError
      if (!data?.success) throw new Error(data?.message || 'La validation du cadeau a échoué.')

      setSuccess(`${data.reward_label || 'Cadeau roulette'} validé. Utilisations : ${data.uses_count ?? '-'} / ${data.max_uses ?? '-'}.`)
      setRouletteCode('')
    } catch (err) {
      console.error('Validation cadeau roulette :', err)
      setError(err.message || 'Impossible de valider ce cadeau.')
    } finally {
      setRouletteRedeemLoading(false)
    }
  }

  // Données carte client
  const tiers = Array.isArray(card?.program?.tiers)
    ? card.program.tiers
    : []

  const count = Number(card?.count || 0)

  // Longueur du cycle (11 si le serveur ne la renvoie pas)
  const cycleLength = Number(card?.program?.cycle_length) || 11
  const cashierCycleLength = Number(cashierCard?.program?.cycle_length) || 11

  // Données caisse
  const cashierTiers = Array.isArray(cashierCard?.program?.tiers)
    ? cashierCard.program.tiers
    : []

  const cashierCount = Number(cashierCard?.count || 0)

  // Retour à l'accueil client
  function backToClient() {
    setView('client')
    setError('')
    setSuccess('')
  }

  const isStaffArea = view === 'cashier' || view === 'admin'
  const adminNav = [
    { id: 'stats', label: 'Vue d’ensemble', icon: LayoutDashboard },
    { id: 'clients', label: 'Clients', icon: Users },
    { id: 'rewards', label: 'Fidélité & récompenses', icon: Gift },
    { id: 'staff', label: 'Équipe', icon: UserRoundCog },
  ]

  const pageTitle = view === 'cashier'
    ? 'Espace caisse'
    : ({ stats: 'Vue d’ensemble', clients: 'Gestion des clients', rewards: 'Fidélité & récompenses', staff: 'Gestion de l’équipe' }[adminSection] || 'Administration')

  return (
    <main className={`pg-app ${isStaffArea ? 'pg-app-staff' : 'pg-app-public'}`}>
      {!isStaffArea ? (
        <div className="public-shell">
          <header className="public-header">
            <button className="brand-lockup" type="button" onClick={backToClient} aria-label="Pasta Go accueil">
              <span className="brand-mark"><Utensils size={21} strokeWidth={2.5} /></span>
              <span className="brand-copy"><strong>PASTA GO<span>.</span></strong><small>MORE PASTA. LESS DRAMA.</small></span>
            </button>
            <span className="public-header-note">FRESH PASTA · GOOD MOOD</span>
          </header>

          {view === 'client' && (
            <section className="public-content">
              {!card ? (
                <div className="client-auth-layout">
                  <div className="client-intro">
                    <span className="pg-kicker">PASTA GO LOYALTY CLUB</span>
                    <h1>Les bonnes pâtes<br /><em>méritent</em> des cadeaux.</h1>
                    <p>Rejoignez notre programme de fidélité et profitez de récompenses à chaque étape.</p>
                    <div className="intro-points"><span><i>01</i> Inscription gratuite</span><span><i>02</i> Cumulez vos commandes</span><span><i>03</i> Débloquez vos avantages</span></div>
                    <div className="intro-sticker">PASTA<br />LOVER<br /><b>CLUB</b></div>
                  </div>
                  <div className="pg-panel auth-panel">
                    <div className="panel-topline"><span className="pg-kicker">VOTRE ESPACE PERSONNEL</span><span className="pg-live-dot">● EN LIGNE</span></div>
                    <h2>{clientLoading ? 'Chargement…' : clientMode === 'login' ? 'Ravi de vous revoir.' : 'On garde une place pour vous.'}</h2>
                    <p className="panel-description">{clientMode === 'login' ? 'Retrouvez votre carte avec vos informations.' : 'Créez votre carte en quelques instants.'}</p>
                    {clientMode === 'register' && <label className="pg-field"><span>Prénom</span><input type="text" autoComplete="given-name" placeholder="Votre prénom" value={firstName} onChange={e => setFirstName(e.target.value)} /></label>}
                    <label className="pg-field"><span>Numéro de téléphone</span><input type="tel" autoComplete="tel" placeholder="Votre numéro de téléphone" value={phone} onChange={e => setPhone(e.target.value)} /></label>
                    <label className="pg-field"><span>Date de naissance</span><input type="text" inputMode="numeric" autoComplete="bday" placeholder="JJ/MM/AAAA" maxLength={10} value={dateOfBirth} onChange={e => setDateOfBirth(formatBirthDateInput(e.target.value))} /></label>
                    {clientMode === 'register' && <label className="pg-consent"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /><span>J’accepte l’utilisation de mes informations pour la gestion de ma carte de fidélité Pasta Go.</span></label>}
                    {error && <p className="pg-alert pg-alert-error" role="alert">{error}</p>}
                    {success && <p className="pg-alert pg-alert-success" role="status">{success}</p>}
                    <button className="pg-button pg-button-primary pg-button-wide" type="button" onClick={clientMode === 'login' ? handleClientLogin : handleRegister} disabled={clientLoading}>{clientLoading ? 'PATIENTEZ…' : clientMode === 'login' ? 'ME CONNECTER' : 'CRÉER MA CARTE'}<ChevronRight size={18} /></button>
                    <button className="pg-button pg-button-quiet pg-button-wide" type="button" onClick={() => { setError(''); setSuccess(''); setClientMode(clientMode === 'login' ? 'register' : 'login') }} disabled={clientLoading}>{clientMode === 'login' ? 'CRÉER UNE NOUVELLE CARTE' : 'J’AI DÉJÀ UNE CARTE'}</button>
                    <p className="pg-help-text">Votre carte sera conservée automatiquement sur cet appareil.</p>
                  </div>
                </div>
              ) : (
                <div className="client-card-layout">
                  <div className="client-welcome"><span className="pg-kicker">YOUR PERSONAL LOYALTY CARD</span><h1>Salut, {card.first_name}<span>.</span></h1><p>Bienvenue dans le Pasta Go Loyalty Club.</p></div>
                  {tiers.filter(t => Number(t.at) === count).map(t => <Celebration key={t.at} title={`Bravo ${card.first_name} !`} text={`${count}e commande : ${rewardLabel(t)}`} />)}
                  {tiers.filter(t => Number(t.at) === count + 1).map(t => <p className="pg-alert pg-alert-success" key={t.at}>Votre prochaine commande vous offre {rewardLabel(t)} !</p>)}
                  <div className="pg-panel loyalty-progress-panel">
                    <div className="section-heading-row"><div><span className="pg-kicker">VOTRE PARCOURS</span><h2>Chaque commande compte.</h2></div><strong className="progress-count">{count}<small> / {cycleLength}</small></strong></div>
                    <div className="pg-progress-track"><span style={{ width: `${Math.min(100, count / cycleLength * 100)}%` }} /></div>
                    <div className="pg-stamps">{Array.from({ length: cycleLength }, (_, i) => { const order = i + 1; const reward = tiers.find(t => Number(t.at) === order); return <div className={`pg-stamp ${count >= order ? 'is-done' : reward ? 'is-reward' : ''}`} key={order}><div>{count >= order ? '✓' : reward ? reward.type === 'free_dish' ? 'FREE' : `${reward.percent}%` : order}</div><span>{reward ? 'CADEAU' : 'COMMANDE'}</span></div> })}</div>
                  </div>
                  <div className="client-details-grid">
                    <div className="pg-panel qr-panel"><span className="pg-kicker">VOTRE QR CODE PERSONNEL</span><h2>À présenter en caisse.</h2><p>Scannez votre carte à chaque passage pour cumuler vos commandes.</p><div className="qr-container">{card.qr_code ? <QRCodeSVG value={card.qr_code} size={190} level="M" includeMargin={true} /> : <p>QR code indisponible. Contactez notre équipe.</p>}</div><span className="qr-footnote">CARTE PERSONNELLE PASTA GO</span></div>
                    <div className="pg-panel rewards-panel"><span className="pg-kicker">VOS AVANTAGES</span><h2>Les récompenses à débloquer.</h2>{tiers.map((tier, index) => <div className="pg-reward-item" key={index}><span className="reward-icon"><Gift size={18} /></span><span><strong>{tier.type === 'free_dish' ? 'Un plat offert' : `${tier.percent}% de remise`}</strong><small>{tier.type === 'free_dish' ? 'Un plat au choix offert' : 'Sur toute la commande'} · Commande {tier.at}</small></span><b>#{tier.at}</b></div>)}<div className="history-block"><h3>Historique des commandes</h3>{card.orders?.length ? card.orders.map((order, index) => <div className="history-line" key={index}><span>Commande #{order.position}</span><time>{new Date(order.date).toLocaleDateString('fr-FR')}</time></div>) : <p>Aucune commande enregistrée.</p>}</div></div>
                  </div>
                  <button className="pg-button pg-button-quiet" type="button" onClick={handleClientLogout}><LogOut size={16} /> Se déconnecter</button>
                </div>
              )}
            </section>
          )}

          {view === 'staffLogin' && <section className="login-screen"><div className="pg-panel login-panel"><div className="login-emblem"><ShieldCheck size={27} /></div><span className="pg-kicker">PASTA GO · TEAM ACCESS</span><h1>Accès équipe.</h1><p>Connectez-vous à votre espace de travail.</p><label className="pg-field"><span>Adresse e-mail</span><input type="email" autoComplete="username" placeholder="nom@pastago.tn" value={email} onChange={e => setEmail(e.target.value)} /></label><label className="pg-field"><span>Mot de passe</span><input type="password" autoComplete="current-password" placeholder="Votre mot de passe" value={password} onChange={e => setPassword(e.target.value)} /></label>{error && <p className="pg-alert pg-alert-error" role="alert">{error}</p>}<button className="pg-button pg-button-primary pg-button-wide" type="button" onClick={handleStaffLogin} disabled={staffLoading}>{staffLoading ? 'CONNEXION…' : 'SE CONNECTER'}<ChevronRight size={18} /></button><button className="pg-text-button" type="button" onClick={handleForgotPassword} disabled={passwordResetLoading}>{passwordResetLoading ? 'ENVOI…' : 'Mot de passe oublié ?'}</button><button className="pg-button pg-button-quiet pg-button-wide" type="button" onClick={backToClient}><ArrowLeft size={16} /> Retour à la carte client</button></div></section>}

          {view === 'passwordReset' && <section className="login-screen"><div className="pg-panel login-panel"><div className="login-emblem"><ShieldCheck size={27} /></div><span className="pg-kicker">PASTA GO · SÉCURITÉ</span><h1>Nouveau mot de passe.</h1><p>Choisissez un nouveau mot de passe pour votre compte personnel.</p><label className="pg-field"><span>Nouveau mot de passe</span><input type="password" autoComplete="new-password" placeholder="8 caractères minimum" value={newPassword} onChange={e => setNewPassword(e.target.value)} /></label><label className="pg-field"><span>Confirmer le mot de passe</span><input type="password" autoComplete="new-password" placeholder="Répétez le mot de passe" value={confirmNewPassword} onChange={e => setConfirmNewPassword(e.target.value)} /></label>{error && <p className="pg-alert pg-alert-error" role="alert">{error}</p>}{success && <p className="pg-alert pg-alert-success" role="status">{success}</p>}<button className="pg-button pg-button-primary pg-button-wide" type="button" onClick={handleUpdatePassword} disabled={passwordResetLoading}>{passwordResetLoading ? 'ENREGISTREMENT…' : 'ENREGISTRER LE MOT DE PASSE'}</button></div></section>}
          <footer className="public-footer"><span>PASTA GO · SOUSSE, TUNISIA</span><button type="button" onClick={() => { setError(''); setSuccess(''); setView('staffLogin') }}>ESPACE PERSONNEL</button></footer>
        </div>
      ) : (
        <div className="staff-layout">
          <aside className="staff-sidebar">
            <div className="sidebar-brand"><span className="brand-mark"><Utensils size={21} strokeWidth={2.5} /></span><span className="brand-copy"><strong>PASTA GO<span>.</span></strong><small>STAFF WORKSPACE</small></span></div>
            <div className="sidebar-restaurant"><span className="sidebar-restaurant-dot" /> SOUSSE · RESTAURANT</div>
            <div className="sidebar-label">ESPACE DE TRAVAIL</div>
            <nav className="staff-nav" aria-label="Navigation principale">
              <button type="button" className={`staff-nav-item ${view === 'cashier' ? 'active' : ''}`} onClick={() => { setView('cashier'); setError(''); setSuccess('') }}><ScanLine size={18} /><span>Caisse & scan</span>{view === 'cashier' && <i />}</button>
              {staff?.role === 'admin' && adminNav.map(item => { const Icon = item.icon; return <button type="button" key={item.id} className={`staff-nav-item ${view === 'admin' && adminSection === item.id ? 'active' : ''}`} onClick={() => { setAdminSection(item.id); setView('admin'); setError(''); setSuccess('') }}><Icon size={18} /><span>{item.label}</span>{view === 'admin' && adminSection === item.id && <i />}</button> })}
            </nav>
            <div className="sidebar-bottom"><div className="staff-user-card"><span className="staff-avatar">{(staff?.email || 'S').slice(0,1).toUpperCase()}</span><span><strong>{staff?.email || 'Équipe Pasta Go'}</strong><small>{staff?.role === 'admin' ? 'Administrateur' : 'Caissier'}</small></span></div><button className="sidebar-logout" type="button" onClick={handleStaffLogout}><LogOut size={17} /> Déconnexion</button></div>
          </aside>
          <section className="staff-main">
            <header className="staff-topbar"><div><span className="pg-kicker">PASTA GO / {view === 'cashier' ? 'OPÉRATIONS' : 'ADMINISTRATION'}</span><h1>{pageTitle}</h1></div><div className="topbar-right"><span className="status-chip"><i /> Système opérationnel</span><span className="topbar-date">{new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</span></div></header>
            <div className="staff-content">
              {view === 'admin' && staff?.role === 'admin' && <div className="admin-content-wrap"><AdminPlus supabase={supabase} activeTab={adminSection} onTabChange={setAdminSection} onBack={() => setView('cashier')} /></div>}
              {view === 'cashier' && <div className="cashier-workspace">
                <div className="cashier-intro-card"><div><span className="pg-kicker">POINT DE VENTE · PASTA GO</span><h2>Le service commence ici.</h2><p>Identifiez le client, vérifiez sa progression et validez sa commande.</p></div><div className="cashier-intro-icon"><ScanLine size={30} /></div></div>
                <div className="pg-panel roulette-redeem-panel">
                  <div className="scanner-heading"><div className="scanner-icon"><Gift size={22} /></div><div><span className="pg-kicker">CADEAUX DE LA ROULETTE</span><h2>Valider un code cadeau</h2><p>Saisissez le code présenté par le client. La validation vérifie automatiquement sa validité et ses conditions.</p></div></div>
                  <div className="cashier-form-grid">
                    <label className="pg-field"><span>Code cadeau</span><input type="text" autoCapitalize="characters" placeholder="Ex. PG-XXXXXXXXXXXX" value={rouletteCode} onChange={e => setRouletteCode(e.target.value.toUpperCase())} /></label>
                    <button className="pg-button pg-button-primary" type="button" onClick={handleRouletteRedeem} disabled={rouletteRedeemLoading || !rouletteCode.trim()}>{rouletteRedeemLoading ? 'VALIDATION…' : 'VALIDER LE CADEAU'}<ChevronRight size={18} /></button>
                  </div>
                </div>
                {error && <p className="pg-alert pg-alert-error" role="alert">{error}</p>}{success && <p className="pg-alert pg-alert-success" role="status">{success}</p>}
                {cashierCard && celebration && <Celebration title="Récompense débloquée !" text={`${cashierCard.first_name} : ${rewardLabel(celebration)}`} />}
                {!cashierCard ? <div className="pg-panel scanner-panel"><div className="scanner-heading"><div className="scanner-icon"><ScanLine size={25} /></div><div><span className="pg-kicker">IDENTIFICATION CLIENT</span><h2>Scanner une carte fidélité</h2><p>Placez le QR code personnel du client dans le cadre de lecture.</p></div></div>{!scannerActive ? <button className="pg-button pg-button-primary" type="button" onClick={() => { setError(''); setSuccess(''); setScannerActive(true) }}><ScanLine size={18} /> DÉMARRER LE SCANNER</button> : <><div id="qr-reader" className="qr-reader" /><button className="pg-button pg-button-quiet" type="button" onClick={() => setScannerActive(false)}>ARRÊTER LE SCANNER</button></>}</div> : <div className="pg-panel cashier-client-panel"><div className="cashier-client-header"><div><span className="pg-kicker">CLIENT IDENTIFIÉ</span><h2>{cashierCard.first_name} {cashierCard.last_name}</h2><p>{cashierCard.phone || 'Carte fidélité Pasta Go'}</p></div><span className="verified-pill"><ShieldCheck size={15} /> Vérifié</span></div><div className="cashier-progress-summary"><div><span className="pg-kicker">PROGRESSION DU CYCLE</span><strong>{cashierCount}<small> / {cashierCycleLength}</small></strong></div><div className="pg-progress-track"><span style={{ width: `${Math.min(100, cashierCount / cashierCycleLength * 100)}%` }} /></div></div><div className="pg-stamps cashier-stamps">{Array.from({ length: cashierCycleLength }, (_, i) => { const order = i + 1; const reward = cashierTiers.find(t => Number(t.at) === order); return <div className={`pg-stamp ${cashierCount >= order ? 'is-done' : reward ? 'is-reward' : ''}`} key={order}><div>{cashierCount >= order ? '✓' : reward ? reward.type === 'free_dish' ? 'FREE' : `${reward.percent}%` : order}</div><span>{reward ? 'CADEAU' : 'COMMANDE'}</span></div> })}</div>{cashierTiers.filter(t => Number(t.at) === cashierCount + 1).map(t => <p className="pg-alert pg-alert-success" role="alert" key={t.at}><strong>Cette commande est la {t.at}e : appliquez {rewardLabel(t)}.</strong></p>)}<div className="cashier-form-grid"><label className="pg-field"><span>Numéro de ticket <small>(facultatif)</small></span><input id="ticket" type="text" placeholder="Référence de commande" value={ticket} onChange={e => setTicket(e.target.value)} /></label>{staff?.role === 'admin' && <label className="pg-field"><span>Motif de dérogation <small>(administrateur)</small></span><textarea id="reason" rows="3" maxLength={500} placeholder="Motif si une commande récente doit être exceptionnellement validée" value={reason} onChange={e => setReason(e.target.value)} /></label>}</div><div className="cashier-actions"><button className="pg-button pg-button-primary" type="button" onClick={handleAddOrder} disabled={orderLoading}>{orderLoading ? 'VALIDATION…' : 'VALIDER LA COMMANDE'}<ChevronRight size={18} /></button><button className="pg-button pg-button-quiet" type="button" onClick={() => { setCashierCard(null); setCelebration(null); setScannedQr(''); setTicket(''); setReason(''); setError(''); setSuccess('') }}><ScanLine size={16} /> SCANNER UN AUTRE CLIENT</button></div></div>}
              </div>}
            </div>
            <footer className="staff-footer"><span>PASTA GO STAFF · VERSION FIDÉLITÉ</span><span>Accès sécurisé · {staff?.role === 'admin' ? 'Administrateur' : 'Caissier'}</span></footer>
          </section>
        </div>
      )}
    </main>
  )
}

export default App
