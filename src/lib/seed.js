import { DEFAULT_MARKET_ALERTS } from './alerts.js';
export { SEED_MARKETS } from './markets.js';

// Formule de départ. Celles qui comptent sont dans la base : Admin › Paramètres.
export const DEFAULT_PLANS = [
  { id: 'mensuel', name: 'Mensuel', price: 200, days: 30, highlight: true },
];

export const DEFAULT_NOTIFICATION_SETTINGS = {
  // Alertes avant l'ouverture de chaque marché suivi (3 jours, 1 jour et 1 heure avant).
  marketAlerts: DEFAULT_MARKET_ALERTS,
  expiryReminders: [
    { key: '3j', label: '3 jours avant', minutesBefore: 4320, enabled: true },
    { key: '1j', label: '1 jour avant', minutesBefore: 1440, enabled: true },
    { key: '2h', label: '2 heures avant', minutesBefore: 120, enabled: true },
  ],
  channels: { inapp: true, push: true, email: true },
};

export const DEFAULT_GENERAL_SETTINGS = {
  graceHours: 0,
  maintenanceMessage: '',
  supportEmail: 'pionniermodeste@gmail.com',
};
