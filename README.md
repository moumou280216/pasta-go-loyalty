PASTA GO LOYALTY — NOUVELLE INTERFACE

CONTENU
- src/App.jsx : nouvelle interface client + espace staff, logique métier existante conservée.
- src/style.css : nouvelle feuille de style complète.
- src/AdminPlus.jsx : composant d'administration adapté à la navigation latérale.
- src/supabase.js : configuration Supabase d'origine, inchangée.
- package.json : dépendances du projet (lucide-react déjà prévu pour les icônes).
- .env.example : exemple des variables d'environnement.

INSTALLATION
1. Fais une copie de sauvegarde de ton projet actuel.
2. Remplace App.jsx, style.css et AdminPlus.jsx dans le dossier src par ceux de cette archive.
3. Le fichier supabase.js fourni est identique à la configuration retrouvée ; tu peux le conserver ou comparer avant remplacement.
4. CONSERVE ton fichier Stats.jsx existant dans src : AdminPlus l'importe toujours pour afficher les statistiques. Il n'était pas présent dans les archives récupérées, donc il n'est volontairement pas remplacé.
5. Conserve ton fichier .env local avec VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY. Ne partage jamais ces valeurs.
6. Vérifie que lucide-react est installé : npm install lucide-react
7. Lance npm run build, puis npm run dev.

IMPORTANT
- Aucune migration SQL n'est incluse.
- Les RPC Supabase utilisées par le parcours client et la caisse sont conservées : register_client, login_client, get_card, my_role, staff_get_card_by_qr et add_order.
- AdminPlus conserve ses appels RPC existants. Le nouveau menu latéral pilote ses onglets Statistiques, Clients, Récompenses et Équipe.
- Le rôle cashier ne voit que la caisse ; le rôle admin voit aussi les rubriques d'administration.
- Cette livraison refait l'interface, pas le modèle de données ni les règles métier.
