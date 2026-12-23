
import { useState, useEffect } from 'react'
import { supabase } from './supabase'
import { QRCodeSVG } from 'qrcode.react'
import { Html5Qrcode } from 'html5-qrcode'
import AdminPlus from './AdminPlus'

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
  const [view, setView] = useState('client')

  // Client
  const [firstName, setFirstName] = useState('')
  const [phone, setPhone] = useState('')
  const [dateOfBirth, setDateOfBirth] = useState('')
  const [consent, setConsent] = useState(false)
  const [rememberMe, setRememberMe] = useState(false)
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

      if (rememberMe) {
        localStorage.setItem('pasta_go_access_token', token)
      } else {
        localStorage.removeItem('pasta_go_access_token')
      }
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

      if (rememberMe) {
        localStorage.setItem('pasta_go_access_token', token)
      } else {
        localStorage.removeItem('pasta_go_access_token')
      }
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

  // Scanner QR : démarrage direct avec la caméra arrière
  useEffect(() => {
    if (!scannerActive || view !== 'cashier' || cashierCard) {
      return
    }

    let scanner
    let disposed = false
    let alreadyScanned = false

    async function startScanner() {
      try {
        scanner = new Html5Qrcode('qr-reader')
        await scanner.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: { width: 230, height: 230 },
            aspectRatio: 1
          },
          async (decodedText) => {
            if (alreadyScanned || disposed) return
            alreadyScanned = true

            try {
              await scanner.stop()
              scanner.clear()
            } catch (err) {
              console.warn('Arrêt du scanner :', err)
            }

            if (!disposed) await handleQrScan(decodedText)
          },
          () => {}
        )

        if (disposed && scanner.isScanning) {
          await scanner.stop()
          scanner.clear()
        }
      } catch (err) {
        console.error('Scanner :', err)
        if (!disposed) {
          setError('Impossible de démarrer la caméra arrière. Vérifiez les autorisations du navigateur.')
          setScannerActive(false)
        }
      }
    }

    startScanner()

    return () => {
      disposed = true
      if (scanner?.isScanning) {
        scanner.stop()
          .then(() => scanner.clear())
          .catch(() => {})
      } else if (scanner) {
        try { scanner.clear() } catch {}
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

        {/* ESPACE CLIENT */}
        {view === 'client' && (
          <>
            {!card ? (
              <>
                <div className="card-heading">
                  <span className="eyebrow">
                    YOUR DIGITAL LOYALTY CARD
                  </span>
                  <h1>Good pasta.<br />Great rewards.</h1>
                  <p>
                    Créez votre carte et profitez de vos récompenses à chaque commande.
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

                  <label className="consent-label">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={e => setRememberMe(e.target.checked)}
                    />
                    <span>Se souvenir de moi sur cet appareil</span>
                  </label>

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
                    Cochez « Se souvenir de moi » pour retrouver automatiquement votre carte lors de votre prochaine visite sur cet appareil.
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
