import { useCallback, useEffect, useState } from "react";
import Stats from "./Stats";

const ROLES = { admin: "Administrateur", manager: "Responsable", cashier: "Caissier" };
const STATUS = { available: "disponible", used: "utilisée", cancelled: "annulée" };
const day = (d) => (d ? new Date(d).toLocaleDateString("fr-FR", { timeZone: "Africa/Tunis" }) : "-");
const time = (d) => (d ? new Date(d).toLocaleString("fr-FR", { timeZone: "Africa/Tunis" }) : "-");
const reward = (r) => (r.type === "free_dish" ? "Plat offert" : `Remise de ${r.percent} %`);
const rouletteStatus = (value) => ({
  available: "Disponible",
  redeemed: "Utilisé",
  used: "Utilisé",
  expired: "Expiré",
  cancelled: "Annulé",
}[String(value ?? "").toLowerCase()] || value || "-");
const asRouletteRows = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.rewards)) return data.rewards;
  if (Array.isArray(data?.history)) return data.history;
  if (Array.isArray(data?.items)) return data.items;
  return data && typeof data === "object" ? [data] : [];
};

const whatsappNumber = (value) => {
  let number = String(value ?? "").replace(/\D/g, "");
  if (number.startsWith("00")) number = number.slice(2);
  // Numéros tunisiens saisis localement : 8 chiffres ou 0 + 8 chiffres.
  if (number.length === 8) number = `216${number}`;
  else if (number.length === 9 && number.startsWith("0")) number = `216${number.slice(1)}`;
  return number;
};

export default function AdminPlus({ supabase, onBack, activeTab, onTabChange }) {
  const [internalTab, setInternalTab] = useState("stats");
  const tab = activeTab || internalTab;
  const setTab = onTabChange || setInternalTab;
  const [msg, setMsg] = useState("");
  const [rouletteRefresh, setRouletteRefresh] = useState(0);

  // Appel d'une fonction SQL ; renvoie { ok, data } et affiche les erreurs
  const rpc = useCallback(async (name, args, success) => {
    const { data, error } = await supabase.rpc(name, args);
    setMsg(error ? error.message : success || "");
    return { ok: !error, data };
  }, [supabase]);

  return (
    <div className="ap">
      {msg && <p className="msg" role="status">{msg}</p>}
      {tab === "stats" && <><Stats key={`stats-${rouletteRefresh}`} supabase={supabase} /><RouletteRedeemer rpc={rpc} onRedeemed={() => setRouletteRefresh((v) => v + 1)} /><RouletteWinnerSearch key={`winners-${rouletteRefresh}`} rpc={rpc} /></>}
      {tab === "clients" && <Clients rpc={rpc} />}
      {tab === "rewards" && <Program rpc={rpc} />}
      {tab === "staff" && <Staff rpc={rpc} />}
    </div>
  );
}


function RouletteRedeemer({ rpc, onRedeemed }) {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  const redeem = async () => {
    const value = code.trim().toUpperCase();
    if (!value) return;
    if (!window.confirm(`Confirmer l'utilisation du cadeau ${value} ?`)) return;
    setLoading(true);
    setMessage("");
    setIsError(false);
    const { ok, data } = await rpc("roulette_redeem", { p_code: value });
    if (!ok || !data?.success) {
      setIsError(true);
      setMessage(data?.message || "Validation impossible. Vérifiez le code et ses conditions.");
    } else {
      setMessage(`${data.reward_label || "Cadeau roulette"} validé · ${data.uses_count ?? "-"} / ${data.max_uses ?? "-"} utilisations.`);
      setCode("");
      onRedeemed?.();
    }
    setLoading(false);
  };

  return (
    <section className="ap-roulette-search">
      <h3>Validation d'un cadeau roulette</h3>
      <p>Réservé à l'administrateur. La fonction sécurisée vérifie le code, l'expiration et le nombre d'utilisations.</p>
      <div className="row">
        <input className="grow" type="text" autoCapitalize="characters" placeholder="Code cadeau" value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())} />
        <button onClick={redeem} disabled={loading || !code.trim()}>{loading ? "Validation…" : "Valider le cadeau"}</button>
      </div>
      {message && <p className={isError ? "error-message" : "msg"} role="status">{message}</p>}
    </section>
  );
}


function RouletteWinnerSearch({ rpc }) {
  const [phone, setPhone] = useState("");
  const [winners, setWinners] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { ok, data } = await rpc("roulette_admin_winners", {});
    if (ok) setWinners(Array.isArray(data) ? data : []);
    setLoaded(true);
    setLoading(false);
  }, [rpc]);

  useEffect(() => { load(); }, [load]);

  const digits = (value) => String(value ?? "").replace(/\D/g, "");
  const query = digits(phone);
  const results = query
    ? winners.filter((w) => digits(w.phone).includes(query))
    : winners;
  const statusLabel = (value) => ({
    available: "Disponible",
    redeemed: "Utilisé",
    used: "Utilisé",
    expired: "Expiré",
    cancelled: "Annulé",
  }[String(value ?? "").toLowerCase()] || value || "-");

  return (
    <section className="ap-roulette-search">
      <h3>Gagnants de la roulette</h3>
      <p>Recherchez un gagnant à partir de son numéro de téléphone.</p>
      <div className="row">
        <input className="grow" type="tel" inputMode="tel" placeholder="Numéro de téléphone" value={phone}
          onChange={(e) => setPhone(e.target.value)} />
        <button onClick={load} disabled={loading}>{loading ? "Chargement…" : "Actualiser"}</button>
      </div>
      {loading && <p>Chargement des gagnants…</p>}
      {!loading && loaded && results.length === 0 && <p>Aucun gagnant trouvé pour ce numéro.</p>}
      {!loading && results.map((w, i) => (
        <div className="row" key={w.code || `${w.phone}-${i}`}>
          <span className="grow">
            <strong>{w.first_name || "Client"}</strong> — {w.phone || "Téléphone absent"}<br />
            Cadeau : {w.reward_label || "-"} · Code : {w.code || "-"}<br />
            Statut : {statusLabel(w.reward_status)}
            {w.expires_at && <> · Expire le {day(w.expires_at)}</>}
            {w.redeemed_at && <> · Utilisé le {day(w.redeemed_at)}</>}
          </span>
        </div>
      ))}
    </section>
  );
}

function Clients({ rpc }) {
  const [search, setSearch] = useState("");
  const [list, setList] = useState([]);
  const [id, setId] = useState(null);

  const load = useCallback(async () => {
    const { ok, data } = await rpc("admin_dashboard", { p_search: search });
    if (ok) setList(data.clients);
  }, [rpc, search]);
  useEffect(() => { load(); }, [load]);

  const exportCsv = async () => {
    const { ok, data } = await rpc("admin_export_clients", {});
    if (!ok) return;
    // Neutralise les formules Excel dans les textes saisis par les clients
    const cell = (v) => {
      let s = String(v ?? "");
      if (/^[=+\-@\t\r]/.test(s) && !/^\+\d+$/.test(s)) s = "'" + s;
      return `"${s.replace(/"/g, '""')}"`;
    };
    const head = ["Prénom", "Nom", "Téléphone", "Naissance", "Inscription", "Consentement", "Actif", "Commandes", "Dernière commande"];
    const rows = data.map((c) => [c.first_name, c.last_name, c.phone, day(c.date_of_birth), day(c.created_at),
      day(c.consent_at), c.active ? "oui" : "non", c.orders, day(c.last_order)]);
    const csv = "\uFEFF" + [head, ...rows].map((r) => r.map(cell).join(";")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = "clients.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  if (id) return <Card id={id} rpc={rpc} back={() => { setId(null); load(); }} />;
  return (
    <>
      <div className="row">
        <input className="grow" placeholder="Nom ou téléphone" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button onClick={exportCsv}>Exporter les clients</button>
      </div>
      {list.length === 0 && <p>Aucun client trouvé.</p>}
      {list.map((c) => (
        <div className="row" key={c.id}>
          <span className="grow">{c.first_name} {c.last_name}, {c.phone} ({c.orders} commandes){!c.active && ", désactivé"}</span>
          <button onClick={() => setId(c.id)}>Voir la fiche</button>
        </div>
      ))}
    </>
  );
}

function Card({ id, rpc, back }) {
  const [d, setD] = useState(null);
  const [f, setF] = useState(null);
  const [rouletteHistory, setRouletteHistory] = useState([]);
  const [rouletteHistoryError, setRouletteHistoryError] = useState("");
  const [rouletteHistoryLoading, setRouletteHistoryLoading] = useState(true);
  const [rouletteRedeemMessage, setRouletteRedeemMessage] = useState("");
  const [whatsAppTemplate, setWhatsAppTemplate] = useState("relance");
  const [whatsAppText, setWhatsAppText] = useState("");

  const load = useCallback(async () => {
    setRouletteHistoryLoading(true);
    const [cardResult, rouletteResult] = await Promise.all([
      rpc("admin_client_card", { p_id: id }),
      rpc("admin_client_roulette_history", { p_client_id: id }),
    ]);

    if (cardResult.ok && cardResult.data) {
      setD(cardResult.data);
      setF(cardResult.data.client);
      setWhatsAppText((current) => current || `Bonjour ${cardResult.data.client.first_name},\n\nCela fait quelque temps que nous ne vous avons pas vu chez Pasta Go ! Nous serions ravis de vous retrouver bientôt. À très vite !\n\nPasta Go — More pasta. Less drama.`);
    }

    if (rouletteResult.ok) {
      setRouletteHistory(asRouletteRows(rouletteResult.data));
      setRouletteHistoryError("");
    } else {
      setRouletteHistory([]);
      setRouletteHistoryError(rouletteResult.data?.message || "Impossible de charger l'historique de la roulette.");
    }
    setRouletteHistoryLoading(false);
  }, [rpc, id]);
  useEffect(() => { load(); }, [load]);

  // Recharge la fiche sans effacer le message de confirmation
  const act = async (name, args, success) => {
    const { ok } = await rpc(name, args, success);
    if (!ok) return;
    await load();
  };
  const redeemRouletteGift = async (code, label) => {
    if (!code) return;
    if (!window.confirm(`Confirmer l'utilisation de « ${label} » ?\nCode : ${code}`)) return;
    setRouletteRedeemMessage("");
    const { ok, data } = await rpc("roulette_redeem", { p_code: code });
    if (!ok || !data?.success) {
      setRouletteRedeemMessage(data?.message || "La validation du cadeau a échoué.");
      return;
    }
    setRouletteRedeemMessage(`${data.reward_label || label} validé · ${data.uses_count ?? "-"} / ${data.max_uses ?? "-"} utilisations.`);
    await load();
  };

  const withReason = (name, key, value, label) => {
    const reason = window.prompt(`Motif : ${label}`);
    if (reason?.trim()) act(name, { [key]: value, p_reason: reason }, "Annulation enregistrée.");
  };

  if (!d) return <button onClick={back}>Retour à la liste</button>;
  const c = d.client;
  const last = d.orders.find((o) => !o.cancelled);
  const waNumber = whatsappNumber(c.phone);
  const waTemplates = {
    relance: `Bonjour ${c.first_name},\n\nCela fait quelque temps que nous ne vous avons pas vu chez Pasta Go ! Nous serions ravis de vous retrouver bientôt. À très vite !\n\nPasta Go — More pasta. Less drama.`,
    offre: `Bonjour ${c.first_name},\n\nUne bonne nouvelle de la part de Pasta Go ! Nous avons une offre spéciale à vous faire découvrir : [décrire l'offre].\n\nAu plaisir de vous accueillir !\nPasta Go — More pasta. Less drama.`,
    anniversaire: `Joyeux anniversaire ${c.first_name} ! 🎉\n\nToute l'équipe Pasta Go vous souhaite une très belle journée. Nous espérons vous retrouver bientôt pour partager de bonnes pâtes !\n\nPasta Go — More pasta. Less drama.`,
  };
  const openWhatsApp = () => {
    const number = whatsappNumber(c.phone);
    if (!number || number.length < 8 || number.length > 15) {
      window.alert("Le numéro de téléphone de ce client semble invalide. Vérifiez-le dans sa fiche.");
      return;
    }
    if (!whatsAppText.trim()) {
      window.alert("Saisissez un message avant d'ouvrir WhatsApp.");
      return;
    }
    const url = `https://wa.me/${number}?text=${encodeURIComponent(whatsAppText.trim())}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };
  const field = (key, label, type = "text") => (
    <label>{label}<br />
      <input type={type} value={f[key] ?? ""} onChange={(e) => setF({ ...f, [key]: e.target.value })} />
    </label>
  );

  return (
    <>
      <button onClick={back}>Retour à la liste</button>
      <h2>{c.first_name} {c.last_name}</h2>
      <p>Inscrit le {day(c.created_at)}, consentement le {day(c.consent_at)}.<br />
        Carte : {d.progress} / {d.cycle_length}. Cycles terminés : {d.completed_cycles}. Dernière commande : {time(last?.date)}.
        {new Date(c.locked_until) > new Date() && <><br />Connexion bloquée jusqu'au {time(c.locked_until)}.</>}
      </p>
      <div className="row">
        {field("first_name", "Prénom")}
        {field("last_name", "Nom")}
        {field("phone", "Téléphone")}
        {field("date_of_birth", "Naissance", "date")}
        <label><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Actif</label>
        <button className="go" onClick={() => act("admin_update_client", {
          p_id: id, p_first: f.first_name, p_last: f.last_name || "", p_phone: f.phone,
          p_dob: f.date_of_birth || null, p_active: f.active,
        }, "Fiche enregistrée.")}>Enregistrer</button>
        <button onClick={async () => {
          if (!window.confirm(`Supprimer définitivement ${c.first_name} et tout son historique ?`)) return;
          const { ok } = await rpc("admin_delete_client", { p_id: id }, "Client supprimé.");
          if (ok) back();
        }}>Supprimer le client</button>
      </div>

      <h3>Contacter ce client sur WhatsApp</h3>
      <p>Choisissez un modèle, personnalisez le texte, puis ouvrez WhatsApp pour vérifier et envoyer le message.</p>
      <div className="row">
        <label>
          Modèle de message<br />
          <select
            value={whatsAppTemplate}
            onChange={(e) => {
              const value = e.target.value;
              setWhatsAppTemplate(value);
              setWhatsAppText(waTemplates[value] || "");
            }}
          >
            <option value="relance">Relance client</option>
            <option value="offre">Offre / bon plan</option>
            <option value="anniversaire">Joyeux anniversaire</option>
            <option value="custom">Message personnalisé</option>
          </select>
        </label>
      </div>
      <textarea
        aria-label="Message WhatsApp"
        placeholder="Votre message WhatsApp..."
        value={whatsAppText}
        onChange={(e) => {
          setWhatsAppTemplate("custom");
          setWhatsAppText(e.target.value);
        }}
      />
      <div className="row">
        <span className="grow">Destinataire : {c.phone || "Numéro manquant"}</span>
        <button className="go" onClick={openWhatsApp} disabled={!waNumber}>
          Ouvrir WhatsApp
        </button>
      </div>
      <p className="msg">L'envoi n'est pas automatique : WhatsApp s'ouvre avec le message prérempli. Vous devez vérifier puis appuyer sur Envoyer.</p>

      <h3>Récompenses</h3>
      {d.rewards.length === 0 && <p>Aucune récompense pour l'instant.</p>}
      {d.rewards.map((r) => (
        <div className="row" key={r.id}>
          <span className="grow">{reward(r)}, {STATUS[r.status]}, obtenue le {day(r.date)}{r.used_at && `, utilisée le ${day(r.used_at)}`}</span>
          {r.status === "available" && <button onClick={() => withReason("cancel_reward", "p_reward", r.id, "annuler la récompense")}>Annuler la récompense</button>}
        </div>
      ))}

      <h3>Historique de la roulette promotionnelle</h3>
      {rouletteRedeemMessage && <p className="msg" role="status">{rouletteRedeemMessage}</p>}
      {rouletteHistoryLoading && <p>Chargement de l'historique de la roulette…</p>}
      {rouletteHistoryError && <p className="error-message" role="alert">{rouletteHistoryError}</p>}
      {!rouletteHistoryLoading && !rouletteHistoryError && rouletteHistory.length === 0 && (
        <p>Aucun cadeau de roulette enregistré pour ce client.</p>
      )}
      {rouletteHistory.map((r, index) => {
        const status = r.status ?? r.reward_status;
        const label = r.reward_label ?? r.label ?? r.reward_key ?? "Cadeau roulette";
        const code = r.code ?? r.reward_code;
        const created = r.created_at ?? r.reward_created_at ?? r.participant_created_at;
        const redeemed = r.redeemed_at ?? r.last_redeemed_at;
        const uses = r.uses_count;
        const maxUses = r.max_uses;
        return (
          <div className="row" key={r.id ?? code ?? index}>
            <span className="grow">
              <strong>{label}</strong><br />
              Code : {code || "-"} · Statut : {rouletteStatus(status)}<br />
              Obtenu le {day(created)}
              {r.expires_at && <> · Expire le {day(r.expires_at)}</>}
              {redeemed && <> · Dernière utilisation : {time(redeemed)}</>}
              {uses !== undefined && <> · Utilisations : {uses}{maxUses !== undefined ? ` / ${maxUses}` : ""}</>}
            </span>
            {String(status || "").toLowerCase() === "available" && code && <button onClick={() => redeemRouletteGift(code, label)}>Valider ce cadeau</button>}
          </div>
        );
      })}

      <h3>Commandes</h3>
      {d.orders.length === 0 && <p>Aucune commande pour l'instant.</p>}
      {d.orders.map((o) => (
        <div className="row" key={o.id}>
          <span className="grow">{time(o.date)}, position {o.position}{o.ticket && `, ticket ${o.ticket}`}{o.staff && `, par ${o.staff}`}{o.cancelled && " (annulée)"}</span>
          {o.id === last?.id && <button onClick={() => withReason("cancel_order", "p_order", o.id, "annuler la commande")}>Annuler la commande</button>}
        </div>
      ))}
    </>
  );
}

function Program({ rpc }) {
  const [p, setP] = useState(null);
  useEffect(() => {
    rpc("admin_get_program", {}).then(({ ok, data }) => ok && data && setP(data));
  }, [rpc]);
  if (!p) return null;
  const edit = (i, key, v) => setP({ ...p, tiers: p.tiers.map((t, j) => (j === i ? { ...t, [key]: v } : t)) });

  return (
    <>
      <p>Les changements s'appliquent aux nouveaux cycles. Les cartes en cours gardent leurs règles.</p>
      <label>Commandes par cycle <input type="number" min="2" max="100" value={p.cycle_length}
        onChange={(e) => setP({ ...p, cycle_length: e.target.value })} /></label>
      {p.tiers.map((t, i) => (
        <div className="row" key={i}>
          <label>Commande n° <input type="number" min="1" value={t.at} onChange={(e) => edit(i, "at", e.target.value)} /></label>
          <select value={t.type} onChange={(e) => edit(i, "type", e.target.value)}>
            <option value="discount">Remise</option>
            <option value="free_dish">Plat offert</option>
          </select>
          {t.type === "discount" && <label><input type="number" min="1" max="100" value={t.percent} onChange={(e) => edit(i, "percent", e.target.value)} /> %</label>}
          <button onClick={() => setP({ ...p, tiers: p.tiers.filter((_, j) => j !== i) })}>Retirer</button>
        </div>
      ))}
      <div className="row">
        <button onClick={() => setP({ ...p, tiers: [...p.tiers, { at: p.cycle_length, type: "discount", percent: 10 }] })}>Ajouter un palier</button>
        <button className="go" onClick={() => window.confirm("Appliquer ces récompenses aux nouveaux cycles ?") &&
          rpc("admin_save_program", { p_length: Number(p.cycle_length), p_tiers: p.tiers }, "Récompenses enregistrées.")}>Enregistrer les récompenses</button>
      </div>
    </>
  );
}

function Staff({ rpc }) {
  const empty = { email: "", name: "", role: "cashier" };
  const [list, setList] = useState([]);
  const [f, setF] = useState(empty);

  const load = useCallback(async () => {
    const { ok, data } = await rpc("admin_list_staff", {});
    if (ok) setList(data);
  }, [rpc]);
  useEffect(() => { load(); }, [load]);

  const save = async (s, success) => {
    const { ok } = await rpc("admin_save_staff", { p_email: s.email, p_name: s.name, p_role: s.role, p_active: s.active }, success);
    if (!ok) return;
    setF(empty);
    await reload(success);
  };
  const reload = async (success) => {
    const { data } = await rpc("admin_list_staff", {}, success);
    if (data) setList(data);
  };

  return (
    <>
      <p>Créez d'abord le compte dans Supabase (Authentication, Users, Add user), puis ajoutez-le ici.</p>
      <div className="row">
        <input type="email" placeholder="E-mail du compte" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <input placeholder="Nom" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
          {Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className="go" onClick={() => save({ ...f, active: f.active ?? true }, "Membre enregistré.")}>Enregistrer le membre</button>
        {f.email && <button onClick={() => setF(empty)}>Vider</button>}
      </div>
      {list.map((s) => (
        <div className="row" key={s.user_id}>
          <span className="grow">{s.name}, {s.email}, {ROLES[s.role]}{!s.active && " (désactivé)"}</span>
          <button onClick={() => setF({ email: s.email, name: s.name, role: s.role, active: s.active })}>Modifier</button>
          {!s.me && <button onClick={async () => {
            if (!window.confirm(`Retirer ${s.name} de l'équipe ?`)) return;
            const { ok } = await rpc("admin_delete_staff", { p_id: s.user_id }, "Membre supprimé.");
            if (ok) await reload("Membre supprimé.");
          }}>Supprimer</button>}
          {!s.me && <button onClick={() => save({ ...s, active: !s.active }, "Accès mis à jour.")}>{s.active ? "Désactiver" : "Réactiver"}</button>}
        </div>
      ))}
    </>
  );
}
