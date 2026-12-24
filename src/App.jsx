
import { useState, useEffect } from 'react'
import { supabase } from './supabase'
import { QRCodeSVG } from 'qrcode.react'
import { Html5QrcodeScanner } from 'html5-qrcode'
import AdminPlus from './AdminPlus'
import './pastago-street.css'

const rewardLabel = tier =>
  tier.type === 'free_dish'
    ? 'un plat au choix offert'
    : `-${tier.percent}% sur toute la commande`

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
  const [view, setView] = useState(() =>
    window.location.pathname.replace(/\/+$/, '') === '/roulette'
      ? 'roulette'
      : 'client'
  )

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

  // Roulette promotionnelle
  const [roulettePhone, setRoulettePhone] = useState('')
  const [rouletteFirstName, setRouletteFirstName] = useState('')
  const [rouletteNeedsName, setRouletteNeedsName] = useState(false)
  const [rouletteSubscribed, setRouletteSubscribed] = useState(false)
  const [rouletteLoading, setRouletteLoading] = useState(false)
  const [rouletteResult, setRouletteResult] = useState(null)
  const [wheelRotation, setWheelRotation] = useState(0)
  const [wheelSpinning, setWheelSpinning] = useState(false)

  // Vérification des cadeaux en caisse
  const [giftCode, setGiftCode] = useState('')
  const [giftLoading, setGiftLoading] = useState(false)
  const [giftResult, setGiftResult] = useState(null)

  // Messages
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Navigation entre l'accueil et la page publique de la roulette
  useEffect(() => {
    const path = view === 'roulette' ? '/roulette' : '/'

    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path)
    }
  }, [view])

  useEffect(() => {
    const handlePopState = () => {
      setView(
        window.location.pathname.replace(/\/+$/, '') === '/roulette'
          ? 'roulette'
          : 'client'
      )
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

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

    if (!dateOfBirth) {
      setError('Saisissez votre date de naissance.')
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
          p_date_of_birth: dateOfBirth,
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

    if (!phone.trim() || !dateOfBirth) {
      setError('Saisissez votre numéro de téléphone et votre date de naissance.')
      return
    }

    setClientLoading(true)

    try {
      const { data: token, error: loginError } = await supabase.rpc('login_client', {
        p_phone: phone.trim(),
        p_date_of_birth: dateOfBirth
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

  // Scanner QR avec caméra
  useEffect(() => {
    if (!scannerActive || view !== 'cashier' || cashierCard) {
      return
    }

    let scanner
    let alreadyScanned = false

    try {
      scanner = new Html5QrcodeScanner(
        'qr-reader',
        {
          fps: 10,
          qrbox: { width: 230, height: 230 },
          aspectRatio: 1
        },
        false
      )

      scanner.render(async (decodedText) => {
        if (alreadyScanned) return
        alreadyScanned = true

        try {
          await scanner.clear()
        } catch (err) {
          console.warn(err)
        }

        await handleQrScan(decodedText)
      }, () => {})
    } catch (err) {
      console.error('Scanner :', err)
      setError('Impossible de démarrer la caméra.')
      setScannerActive(false)
    }

    return () => {
      if (scanner) {
        scanner.clear().catch(() => {})
      }
    }
  }, [scannerActive, view, cashierCard])

  // Tirage promotionnel : le résultat est déterminé par Supabase
  async function handleRouletteSpin() {
    setError('')
    setSuccess('')

    if (!rouletteSubscribed) {
      setError('Veuillez d’abord vous abonner à notre compte Instagram.')
      return
    }

    if (!roulettePhone.trim()) {
      setError('Veuillez saisir votre numéro de téléphone.')
      return
    }

    if (rouletteNeedsName && !rouletteFirstName.trim()) {
      setError('Veuillez saisir votre prénom.')
      return
    }

    setRouletteLoading(true)

    try {
      const { data, error: spinError } = await supabase.rpc(
        'roulette_spin',
        {
          p_phone: roulettePhone.trim(),
          p_first_name: rouletteFirstName.trim() || null
        }
      )

      if (spinError) {
        if (spinError.message?.includes('Veuillez saisir votre prénom')) {
          setRouletteNeedsName(true)
          setError('Votre numéro ne possède pas encore de carte. Saisissez votre prénom pour continuer.')
          return
        }

        throw spinError
      }

      if (!data?.success || !data?.code) {
        throw new Error('Le tirage n’a pas pu être effectué.')
      }

      const rewardOrder = [
        'monthly_pasta',
        'free_bowl',
        'second_bowl_half',
        'discount_30',
        'free_drink',
        'discount_15',
        'extra_cheese',
        'discount_10'
      ]

      const index = rewardOrder.indexOf(data.reward_key)

      if (index < 0) {
        throw new Error('Récompense inconnue.')
      }

      setRouletteResult(null)
      setWheelSpinning(true)

      // Le serveur choisit le cadeau ; l'animation s'arrête sur ce résultat.
      const targetAngle = 360 - (index * 45 + 22.5)
      const nextRotation = wheelRotation + 1800 + targetAngle
      setWheelRotation(nextRotation)

      await new Promise(resolve => setTimeout(resolve, 5200))

      setRouletteResult(data)
      setWheelSpinning(false)
    } catch (err) {
      console.error('Roulette :', err)
      setError(err.message || 'Impossible de lancer la roulette. Réessayez.')
    } finally {
      setRouletteLoading(false)
    }
  }

  // Validation d'un code cadeau par un membre autorisé de la caisse
  async function handleRedeemGift() {
    setError('')
    setSuccess('')
    setGiftResult(null)

    if (!staff || !['admin', 'cashier'].includes(staff.role)) {
      setError('Accès refusé.')
      return
    }

    if (!giftCode.trim()) {
      setError('Saisissez le code cadeau.')
      return
    }

    setGiftLoading(true)

    try {
      const { data, error: redeemError } = await supabase.rpc(
        'roulette_redeem',
        {
          p_code: giftCode.trim()
        }
      )

      if (redeemError) throw redeemError

      if (!data?.success) {
        throw new Error('La validation du cadeau a échoué.')
      }

      setGiftResult(data)
      setGiftCode('')

      setSuccess(
        data.status === 'redeemed'
          ? 'Cadeau entièrement utilisé.'
          : `Cadeau validé. Il reste ${data.remaining_uses} utilisation(s).`
      )
    } catch (err) {
      console.error('Validation cadeau :', err)
      setError(err.message || 'Impossible de valider ce cadeau.')
    } finally {
      setGiftLoading(false)
    }
  }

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

  return (
    <main className="app">
      <div className="loyalty-card">

        <header className="brand">
          <span className="brand-name">
            PASTA GO<span>.</span>
          </span>
          <span className="brand-tag">
            MORE PASTA. LESS DRAMA.
          </span>
        </header>

        {/* ROULETTE PROMOTIONNELLE */}
        {view === 'roulette' && (
          <div className="roulette-page">
            <div className="card-heading">
              <span className="eyebrow">PASTA GO SPECIAL</span>
              <h1>La roulette Pasta Go !</h1>
              <p>Tentez votre chance et découvrez votre cadeau.</p>
            </div>

            {!rouletteResult ? (
              <div className="login roulette-box">
                <h2>1. Rejoignez-nous sur Instagram</h2>
                <p>Abonnez-vous à notre compte pour participer.</p>

                <a
                  className="instagram-link"
                  href="https://www.instagram.com/pastago_tn/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  S'ABONNER À @PASTAGO_TN
                </a>

                <label className="consent-label">
                  <input
                    type="checkbox"
                    checked={rouletteSubscribed}
                    onChange={e => setRouletteSubscribed(e.target.checked)}
                  />
                  <span>Je confirme être abonné(e) à Pasta Go.</span>
                </label>

                <h2>2. Vos informations</h2>
                <input
                  type="tel"
                  autoComplete="tel"
                  placeholder="Votre numéro de téléphone"
                  value={roulettePhone}
                  onChange={e => setRoulettePhone(e.target.value)}
                />

                {rouletteNeedsName && (
                  <input
                    type="text"
                    autoComplete="given-name"
                    placeholder="Votre prénom"
                    value={rouletteFirstName}
                    onChange={e => setRouletteFirstName(e.target.value)}
                  />
                )}

                {error && (
                  <p className="error-message" role="alert">{error}</p>
                )}

                <h2>3. Tentez votre chance</h2>
                <div className="roulette-wheel-container">
                  <div className="roulette-pointer" />
                  <div
                    className={`roulette-wheel ${wheelSpinning ? 'spinning' : ''}`}
                    style={{ transform: `rotate(${wheelRotation}deg)` }}
                    aria-label="Roulette promotionnelle"
                  >
                    {Array.from({ length: 8 }, (_, i) => (
                      <span
                        className="roulette-number"
                        key={i}
                        style={{
                          transform: `rotate(${i * 45 + 22.5}deg) translateY(-105px) rotate(-${i * 45 + 22.5}deg)`
                        }}
                      >
                        {i + 1}
                      </span>
                    ))}
                  </div>
                </div>

                <p className="roulette-hint">
                  Une participation par numéro de téléphone.
                </p>

                <button
                  type="button"
                  onClick={handleRouletteSpin}
                  disabled={rouletteLoading || wheelSpinning}
                >
                  {rouletteLoading ? 'TIRAGE EN COURS...' : 'LANCER LA ROULETTE'}
                </button>
              </div>
            ) : (
              <div className="login roulette-result">
                <div className="roulette-result-icon">🎉</div>
                <h2>Félicitations !</h2>
                <p>Vous avez gagné :</p>
                <h2 className="roulette-prize">{rouletteResult.reward_label}</h2>

                <div className="gift-code">
                  <span>VOTRE CODE CADEAU</span>
                  <strong>{rouletteResult.code}</strong>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => {
                      if (!navigator.clipboard?.writeText) {
                        setError('Copie impossible. Notez votre code.')
                        return
                      }
                      navigator.clipboard.writeText(rouletteResult.code)
                        .then(() => setSuccess('Code copié.'))
                        .catch(() => setError('Copie impossible. Notez votre code.'))
                    }}
                  >
                    COPIER LE CODE
                  </button>
                </div>

                <p>Présentez ce code à la caisse de Pasta Go pour récupérer votre cadeau.</p>

                {rouletteResult.reward_key === 'monthly_pasta' && (
                  <p>Votre cadeau comprend 4 Pasta Bowls, à raison d'une par semaine.</p>
                )}

                <p className="small-note">
                  Conservez précieusement votre code. Il est personnel et ne peut être utilisé que selon les conditions de votre récompense.
                </p>
              </div>
            )}

            <button
              type="button"
              className="secondary-button"
              onClick={() => {
                setView('client')
                setError('')
                setSuccess('')
              }}
            >
              RETOUR À L'ACCUEIL
            </button>
            <p className="small-note">
              La confirmation d'abonnement Instagram est déclarative et n'est pas vérifiée automatiquement.
            </p>
          </div>
        )}

        {/* ESPACE CLIENT */}
        {view === 'client' && (
          <>
            {!card ? (
              <>
                <div className="card-heading">
                  <span className="eyebrow">
                    VOTRE CARTE DE FIDÉLITÉ DIGITALE
                  </span>
                  <h1>Mangez. Cumulez.<br />Régalez-vous.</h1>
                  <p>
                    À chaque commande, cumulez et débloquez des récompenses chez Pasta Go.
                  </p>
                </div>

                <div className="login">
                  <h2>{clientLoading ? 'Chargement...' : clientMode === 'login' ? 'Me connecter' : 'Créer ma carte de fidélité'}</h2>
                  <p>{clientMode === 'login' ? 'Avec votre numéro et votre date de naissance.' : 'Inscription gratuite en quelques secondes.'}</p>

                  {clientMode === 'register' && (
                    <input
                      type="text"
                      autoComplete="given-name"
                      placeholder="Votre prénom"
                      value={firstName}
                      onChange={e => setFirstName(e.target.value)}
                    />
                  )}

                  <input
                    type="tel"
                    autoComplete="tel"
                    placeholder="Votre numéro de téléphone"
                    value={phone}
                    onChange={e => setPhone(e.target.value)}
                  />

                  <label htmlFor="client-birth-date">Date de naissance</label>
                  <input
                    id="client-birth-date"
                    type="date"
                    autoComplete="bday"
                    max={new Date().toISOString().slice(0, 10)}
                    value={dateOfBirth}
                    onChange={e => setDateOfBirth(e.target.value)}
                  />

                  {clientMode === 'register' && (
                    <label className="consent-label">
                      <input
                        type="checkbox"
                        checked={consent}
                        onChange={e => setConsent(e.target.checked)}
                      />
                      <span>J’accepte l’utilisation de mes informations pour la gestion de ma carte de fidélité Pasta Go.</span>
                    </label>
                  )}

                  {error && (
                    <p className="error-message" role="alert">
                      {error}
                    </p>
                  )}

                  {success && (
                    <p className="success-message" role="status">
                      {success}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={clientMode === 'login' ? handleClientLogin : handleRegister}
                    disabled={clientLoading}
                  >
                    {clientLoading ? 'PATIENTEZ...' : clientMode === 'login' ? 'SE CONNECTER' : 'CRÉER MA CARTE'}
                  </button>

                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => {
                      setError('')
                      setSuccess('')
                      setClientMode(clientMode === 'login' ? 'register' : 'login')
                    }}
                    disabled={clientLoading}
                  >
                    {clientMode === 'login' ? 'NOUVEAU ? CRÉER MA CARTE' : 'J’AI DÉJÀ UNE CARTE'}
                  </button>

                  <p className="small-note">
                    Votre carte sera conservée automatiquement sur cet appareil.
                  </p>

                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => {
                      setError('')
                      setSuccess('')
                      setView('staffLogin')
                    }}
                  >
                    ESPACE PERSONNEL
                  </button>

                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => {
                      setError('')
                      setSuccess('')
                      setView('roulette')
                    }}
                  >
                    🎁 JOUER À LA ROULETTE
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="card-heading">
                  <span className="eyebrow">
                    YOUR PERSONAL LOYALTY CARD
                  </span>
                  <h1>Hello, {card.first_name}!</h1>
                  <p>
                    Bienvenue dans le programme de fidélité Pasta Go.
                  </p>
                </div>

                {tiers.filter(t => Number(t.at) === count).map(t => (
                  <Celebration key={t.at} title={`Bravo ${card.first_name} !`} text={`${count}e commande : ${rewardLabel(t)}`} />
                ))}

                {tiers.filter(t => Number(t.at) === count + 1).map(t => (
                  <p className="success-message" key={t.at}>
                    Votre prochaine commande vous offre {rewardLabel(t)} !
                  </p>
                ))}

                <div className="progress-heading">
                  <strong>YOUR JOURNEY</strong>
                  <span>{count} / {cycleLength} ORDERS</span>
                </div>

                <div className="stamps">
                  {Array.from({ length: cycleLength }, (_, i) => {
                    const order = i + 1
                    const reward = tiers.find(
                      t => Number(t.at) === order
                    )

                    return (
                      <div className="stamp" key={order}>
                        <div className={
                          count >= order || reward
                            ? 'stamp-circle reward'
                            : 'stamp-circle'
                        }>
                          {count >= order
                            ? '✓'
                            : reward
                              ? reward.type === 'free_dish'
                                ? 'FREE'
                                : `${reward.percent}%`
                              : order}
                        </div>
                        <span>
                          {reward ? 'REWARD' : 'ORDER'}
                        </span>
                      </div>
                    )
                  })}
                </div>

                <div className="reward-list">
                  <h2>YOUR REWARDS</h2>

                  {tiers.map((tier, index) => (
                    <div className="reward-row" key={index}>
                      <div>
                        <strong>
                          {tier.type === 'free_dish'
                            ? 'FREE DISH'
                            : `${tier.percent}% OFF`}
                        </strong>
                        <span>
                          {tier.type === 'free_dish'
                            ? 'Un plat au choix offert'
                            : 'Sur toute la commande'}
                        </span>
                      </div>
                      <span className="reward-order">
                        #{tier.at}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="login">
                  <h2>Your card information</h2>

                  <div className="qr-container">
                    <p>Présentez ce QR code à la caisse</p>

                    {card.qr_code ? (
                      <QRCodeSVG
                        value={card.qr_code}
                        size={190}
                        level="M"
                        includeMargin={true}
                      />
                    ) : (
                      <p>QR code indisponible. Contactez notre équipe.</p>
                    )}

                    <span>Votre carte personnelle Pasta Go</span>
                  </div>

                  <h2 style={{ marginTop: '22px' }}>
                    Order history
                  </h2>

                  {card.orders?.length ? (
                    card.orders.map((order, index) => (
                      <div className="reward-row" key={index}>
                        <div>
                          <strong>
                            Commande #{order.position}
                          </strong>
                          <span>
                            {new Date(order.date).toLocaleDateString('fr-FR')}
                          </span>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p>Aucune commande enregistrée.</p>
                  )}

                  <button
                    type="button"
                    onClick={handleClientLogout}
                  >
                    LOG OUT
                  </button>
                </div>
              </>
            )}
          </>
        )}

        {/* CONNEXION PERSONNEL */}
        {view === 'staffLogin' && (
          <>
            <div className="card-heading">
              <span className="eyebrow">PASTA GO TEAM</span>
              <h1>Staff login.</h1>
              <p>
                Connectez-vous pour accéder au mode caisse.
              </p>
            </div>

            <div className="login">
              <h2>Connexion du personnel</h2>

              <input
                type="email"
                autoComplete="username"
                placeholder="Adresse e-mail"
                value={email}
                onChange={e => setEmail(e.target.value)}
              />

              <input
                type="password"
                autoComplete="current-password"
                placeholder="Mot de passe"
                value={password}
                onChange={e => setPassword(e.target.value)}
              />

              {error && (
                <p className="error-message" role="alert">
                  {error}
                </p>
              )}

              <button
                type="button"
                onClick={handleStaffLogin}
                disabled={staffLoading}
              >
                {staffLoading ? 'CONNEXION...' : 'SE CONNECTER'}
              </button>

              <button
                type="button"
                className="secondary-button"
                onClick={handleForgotPassword}
                disabled={passwordResetLoading}
              >
                {passwordResetLoading ? 'ENVOI...' : 'MOT DE PASSE OUBLIÉ ?'}
              </button>

              <button
                type="button"
                className="secondary-button"
                onClick={backToClient}
              >
                RETOUR À LA CARTE CLIENT
              </button>
            </div>
          </>
        )}

        {/* RÉINITIALISATION DU MOT DE PASSE PERSONNEL */}
        {view === 'passwordReset' && (
          <>
            <div className="card-heading">
              <span className="eyebrow">PASTA GO TEAM</span>
              <h1>Nouveau mot de passe.</h1>
              <p>Choisissez un nouveau mot de passe pour votre compte personnel.</p>
            </div>

            <div className="login">
              <h2>Réinitialiser le mot de passe</h2>

              <input
                type="password"
                autoComplete="new-password"
                placeholder="Nouveau mot de passe (8 caractères minimum)"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
              />

              <input
                type="password"
                autoComplete="new-password"
                placeholder="Confirmer le nouveau mot de passe"
                value={confirmNewPassword}
                onChange={e => setConfirmNewPassword(e.target.value)}
              />

              {error && (
                <p className="error-message" role="alert">{error}</p>
              )}

              {success && (
                <p className="success-message" role="status">{success}</p>
              )}

              <button
                type="button"
                onClick={handleUpdatePassword}
                disabled={passwordResetLoading}
              >
                {passwordResetLoading ? 'ENREGISTREMENT...' : 'ENREGISTRER LE MOT DE PASSE'}
              </button>
            </div>
          </>
        )}

        {/* TABLEAU DE BORD ADMIN */}
        {view === 'admin' && staff?.role === 'admin' && (
          <AdminPlus supabase={supabase} onBack={() => setView('cashier')} />
        )}

        {/* ESPACE CAISSE */}
        {view === 'cashier' && (
          <>
            <div className="card-heading">
              <span className="eyebrow">PASTA GO POS</span>
              <h1>Mode caisse.</h1>
              <p>
                Bienvenue {staff?.email}
              </p>
              <span className="role-label">
                {staff?.role?.toUpperCase()}
              </span>
            </div>

            {error && (
              <p className="error-message" role="alert">
                {error}
              </p>
            )}

            {success && (
              <p className="success-message" role="status">
                {success}
              </p>
            )}

            {/* VALIDATION DES CADEAUX DE LA ROULETTE */}
            <div className="login gift-validation">
              <h2>🎁 Vérifier un cadeau</h2>
              <p>Saisissez le code présenté par le client.</p>

              <input
                type="text"
                autoComplete="off"
                placeholder="Exemple : PG-XXXXXXXXXXXX"
                value={giftCode}
                onChange={e => setGiftCode(e.target.value.toUpperCase())}
              />

              <button
                type="button"
                onClick={handleRedeemGift}
                disabled={giftLoading}
              >
                {giftLoading ? 'VÉRIFICATION...' : 'VALIDER LE CADEAU'}
              </button>

              {giftResult && (
                <div className="gift-validation-result" role="status">
                  <strong>CADEAU VALIDÉ</strong>
                  <p>{giftResult.reward_label}</p>
                  <p>
                    Utilisations : {giftResult.uses_count} / {giftResult.max_uses}
                  </p>
                  {giftResult.remaining_uses > 0 && (
                    <p>Il reste {giftResult.remaining_uses} utilisation(s).</p>
                  )}
                  {giftResult.status === 'redeemed' && (
                    <p>Cadeau entièrement utilisé.</p>
                  )}
                </div>
              )}
            </div>

            {cashierCard && celebration && (
              <Celebration title="Récompense débloquée !" text={`${cashierCard.first_name} : ${rewardLabel(celebration)}`} />
            )}

            {!cashierCard ? (
              <div className="login">
                <h2>Scanner une carte client</h2>
                <p>
                  Scannez le QR code personnel présenté par le client.
                </p>

                {!scannerActive ? (
                  <button
                    type="button"
                    onClick={() => {
                      setError('')
                      setSuccess('')
                      setScannerActive(true)
                    }}
                  >
                    SCANNER UN QR CODE
                  </button>
                ) : (
                  <>
                    <div id="qr-reader" className="qr-reader" />

                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => setScannerActive(false)}
                    >
                      ARRÊTER LE SCANNER
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div className="login">
                <h2>Fiche client</h2>

                <div className="client-summary">
                  <span className="eyebrow">CLIENT IDENTIFIÉ</span>
                  <h2>
                    {cashierCard.first_name} {cashierCard.last_name}
                  </h2>
                  <p>
                    Progression actuelle : <strong>{cashierCount}</strong> commande(s)
                  </p>
                </div>

                <div className="progress-heading">
                  <strong>FIDÉLITÉ</strong>
                  <span>{cashierCount} / {cashierCycleLength}</span>
                </div>

                <div className="stamps">
                  {Array.from({ length: cashierCycleLength }, (_, i) => {
                    const order = i + 1
                    const reward = cashierTiers.find(
                      t => Number(t.at) === order
                    )

                    return (
                      <div className="stamp" key={order}>
                        <div className={
                          cashierCount >= order || reward
                            ? 'stamp-circle reward'
                            : 'stamp-circle'
                        }>
                          {cashierCount >= order
                            ? '✓'
                            : reward
                              ? reward.type === 'free_dish'
                                ? 'FREE'
                                : `${reward.percent}%`
                              : order}
                        </div>
                        <span>
                          {reward ? 'REWARD' : 'ORDER'}
                        </span>
                      </div>
                    )
                  })}
                </div>

                {cashierTiers.filter(t => Number(t.at) === cashierCount + 1).map(t => (
                  <p className="success-message" role="alert" key={t.at}>
                    <strong>🎁 Cette commande est la {t.at}e : appliquez {rewardLabel(t)}.</strong>
                  </p>
                ))}

                <label htmlFor="ticket">
                  Numéro de ticket (facultatif)
                </label>

                <input
                  id="ticket"
                  type="text"
                  placeholder="Référence de commande"
                  value={ticket}
                  onChange={e => setTicket(e.target.value)}
                />

                {staff?.role === 'admin' && (
                  <>
                    <label htmlFor="reason">
                      Motif de dérogation (administrateur uniquement)
                    </label>
                    <textarea
                      id="reason"
                      rows="3"
                      maxLength={500}
                      placeholder="Motif si une commande récente doit être exceptionnellement validée"
                      value={reason}
                      onChange={e => setReason(e.target.value)}
                    />
                  </>
                )}

                <button
                  type="button"
                  onClick={handleAddOrder}
                  disabled={orderLoading}
                >
                  {orderLoading
                    ? 'VALIDATION...'
                    : 'VALIDER LA COMMANDE'}
                </button>

                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => {
                    setCashierCard(null)
                    setCelebration(null)
                    setScannedQr('')
                    setTicket('')
                    setReason('')
                    setError('')
                    setSuccess('')
                  }}
                >
                  ANNULER / SCANNER UN AUTRE CLIENT
                </button>
              </div>
            )}

            {staff?.role === 'admin' && (
              <button
                type="button"
                className="secondary-button"
                onClick={() => {
                  setError('')
                  setSuccess('')
                  setView('admin')
                }}
              >
                ACCÉDER AU TABLEAU DE BORD ADMINISTRATEUR
              </button>
            )}

            <button
              type="button"
              className="logout-button"
              onClick={handleStaffLogout}
            >
              DÉCONNEXION DU PERSONNEL
            </button>
          </>
        )}

        <footer>PASTA GO · SOUSSE, TUNISIA</footer>
      </div>
    </main>
  )
}

export default App
