import { Link } from 'react-router-dom';
import { SUPPORT_EMAIL } from '../lib/contact';
import { useData } from '../context/DataContext';

const UPDATED = '22 décembre 2026';

function Editor() {
  const { general } = useData();
  return (
    <ul>
      <li><strong>Éditeur :</strong> {general?.editorName || "Let's Work"}</li>
      <li><strong>Adresse :</strong> {general?.editorAddress || 'Bénin (adresse à compléter)'}</li>
      <li><strong>Contact :</strong> <a href={`mailto:${general?.supportEmail || SUPPORT_EMAIL}`}>{general?.supportEmail || SUPPORT_EMAIL}</a>{general?.editorPhone ? ` · ${general.editorPhone}` : ''}</li>
      <li><strong>Hébergement :</strong> Google Firebase (Google LLC) et GitHub Pages (GitHub Inc.).</li>
    </ul>
  );
}

export function Privacy() {
  return (
    <div className="container stack" style={{ maxWidth: 820, paddingBottom: '4rem' }}>
      <div className="page-head"><div className="eyebrow">Légal</div><h1 style={{ fontSize: 'clamp(2rem,5vw,3rem)' }}>Politique de confidentialité</h1><p className="muted small">Dernière mise à jour : {UPDATED}</p></div>
      <p>MarketDay respecte votre vie privée. Cette politique explique quelles données nous traitons, pourquoi, et quels sont vos droits, conformément au Code du numérique de la République du Bénin (loi n° 2017-20) relatif à la protection des données à caractère personnel.</p>
      <h2>1. Responsable du traitement</h2>
      <Editor />
      <h2>2. Données collectées</h2>
      <ul>
        <li><strong>Compte :</strong> prénom, nom, adresse e-mail, mot de passe (chiffré par Firebase, jamais visible par nous).</li>
        <li><strong>Facultatif :</strong> identifiant technique fourni par votre navigateur si vous activez les notifications sur votre téléphone.</li>
        <li><strong>Service client :</strong> les messages que vous nous envoyez.</li>
        <li><strong>Utilisation du service :</strong> marchés suivis, bloc-notes d'achats, préférences de notification, signalements d'erreur.</li>
        <li><strong>Paiements :</strong> formule, montant, date, statut et référence de transaction FedaPay. <strong>Nous ne voyons ni ne conservons jamais vos numéros de carte ou codes Mobile Money</strong> : ils sont saisis directement chez FedaPay.</li>
        <li><strong>Mesure d'audience :</strong> un simple compteur de visites et de pages vues par jour, sans identifiant personnel, uniquement si vous l'acceptez.</li>
      </ul>
      <h2>3. Finalités et bases légales</h2>
      <ul>
        <li>Fournir le service (calendrier, compte, rappels) — exécution du contrat.</li>
        <li>Gérer les abonnements et les paiements, émettre des reçus — exécution du contrat et obligations comptables.</li>
        <li>Envoyer les rappels et messages selon vos préférences — votre consentement, modifiable à tout moment dans <Link to="/compte/notifications">Mon espace › Notifications</Link>.</li>
        <li>Mesurer l'audience pour améliorer le site — votre consentement (bandeau cookies).</li>
        <li>Sécurité et prévention de la fraude — intérêt légitime.</li>
      </ul>
      <h2>4. Destinataires</h2>
      <p>Vos données ne sont jamais vendues. Elles sont accessibles uniquement aux administrateurs de MarketDay et à nos sous-traitants techniques : Google Firebase (hébergement, authentification, envoi d'e-mails), FedaPay (paiement), le service d'envoi d'e-mails et le service de notification de votre navigateur. Certains de ces prestataires peuvent héberger des données hors du Bénin, avec des garanties de sécurité adaptées.</p>
      <h2>5. Durée de conservation</h2>
      <ul>
        <li>Compte : tant qu'il est actif, puis supprimé 2 ans après la dernière connexion.</li>
        <li>Paiements et reçus : 10 ans (obligations comptables).</li>
        <li>Statistiques de visites : agrégées, sans donnée personnelle.</li>
      </ul>
      <h2>6. Cookies et stockage local</h2>
      <p>Nous n'utilisons <strong>aucun cookie publicitaire</strong>. Le site enregistre sur votre appareil : votre session de connexion (indispensable), votre thème d'affichage, le fait d'avoir vu l'animation d'accueil et votre choix concernant la mesure d'audience. Vous pouvez modifier ce choix à tout moment via le lien « Gérer les cookies » en bas de page.</p>
      <h2>7. Vos droits</h2>
      <p>Vous pouvez accéder à vos données, les rectifier (directement dans <Link to="/compte/profil">Mon espace</Link>), demander leur suppression, vous opposer à un traitement ou retirer votre consentement en écrivant au contact ci-dessus. Vous pouvez également saisir l'Autorité de Protection des Données Personnelles (APDP) du Bénin.</p>
      <h2>8. Sécurité</h2>
      <p>Connexion chiffrée (HTTPS), mots de passe chiffrés, règles d'accès strictes : chaque utilisateur ne voit que ses propres données, et seul le serveur peut valider un paiement.</p>
    </div>
  );
}

export function Terms() {
  const { plans } = useData();
  return (
    <div className="container stack" style={{ maxWidth: 820, paddingBottom: '4rem' }}>
      <div className="page-head"><div className="eyebrow">Légal</div><h1 style={{ fontSize: 'clamp(2rem,5vw,3rem)' }}>Conditions générales d'utilisation et de vente</h1><p className="muted small">Dernière mise à jour : {UPDATED}</p></div>
      <h2>1. Objet</h2>
      <p>MarketDay est un service en ligne qui informe sur les jours de fonctionnement des marchés au Bénin et envoie des rappels. Les présentes conditions encadrent l'utilisation du site et de l'application, ainsi que la souscription aux abonnements.</p>
      <h2>2. Éditeur</h2>
      <Editor />
      <h2>3. Accès au service</h2>
      <p>La création d'un compte est gratuite et nécessite de confirmer son adresse e-mail dans un délai de 2 minutes. Elle donne accès à la consultation des marchés et du calendrier. Les rappels personnalisés et le bloc-notes d'achats sont réservés aux abonnés. Chaque nouveau compte client bénéficie d'un mois (30 jours) d'accès gratuit à toutes les fonctionnalités, sans engagement ni moyen de paiement ; à son terme, l'accès aux fonctions payantes est suspendu jusqu'à la souscription d'une formule, dont la période commence à la fin du mois gratuit.</p>
      <h2>4. Fiabilité des informations</h2>
      <p>Nous vérifions les dates avec soin. Une date <strong>« confirmée »</strong> a été vérifiée par notre équipe ; une date <strong>« estimée »</strong> est calculée à partir du jour habituel du marché et peut changer (jour férié, décision locale, événement). MarketDay ne peut être tenu responsable d'un déplacement fondé sur une date estimée, ni d'une modification décidée par les autorités ou les gestionnaires du marché. Signalez toute erreur depuis la fiche du marché.</p>
      <h2>5. Compte</h2>
      <p>Vous vous engagez à fournir des informations exactes et à garder votre mot de passe confidentiel. Nous pouvons suspendre un compte en cas d'usage frauduleux ou abusif.</p>
      <h2>6. Abonnements et prix</h2>
      <ul>
        {plans.map((p) => <li key={p.id}>{p.name} : {p.price.toLocaleString('fr-FR')} FCFA pour {p.days} jours</li>)}
      </ul>
      <p>Les prix sont indiqués en francs CFA (XOF), toutes taxes comprises. L'abonnement n'est <strong>pas reconduit automatiquement</strong> : à l'expiration, vous êtes invité à renouveler. Un nouveau paiement s'ajoute à la période en cours, sans perte de jours.</p>
      <h2>7. Paiement</h2>
      <p>Le paiement est traité par FedaPay (Mobile Money, carte bancaire). L'abonnement est activé automatiquement dès que FedaPay confirme la transaction. En cas de paiement débité sans activation, contactez-nous avec la référence de transaction : nous rétablirons l'accès après vérification.</p>
      <h2>8. Rétractation et remboursement</h2>
      <p>Le service étant accessible immédiatement après paiement, vous acceptez qu'il commence à être exécuté dès l'activation. Un remboursement peut être accordé en cas de double paiement ou de dysfonctionnement imputable à MarketDay.</p>
      <h2>9. Notifications</h2>
      <p>Vous choisissez vos canaux (application, téléphone, e-mail) et pouvez les désactiver à tout moment. La réception dépend aussi de votre connexion, de votre téléphone et de votre fournisseur de messagerie.</p>
      <h2>10. Données personnelles</h2>
      <p>Voir notre <Link to="/confidentialite">politique de confidentialité</Link>.</p>
      <h2>11. Droit applicable</h2>
      <p>Les présentes conditions sont soumises au droit béninois. En cas de litige, une solution amiable sera recherchée avant toute action devant les juridictions compétentes du Bénin.</p>
    </div>
  );
}
