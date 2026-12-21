// Alertes des jours de marché : envoyées X minutes avant l'heure d'ouverture du marché.
export const ALERT_CHOICES = [
  [10080, '1 semaine avant'],
  [4320, '3 jours avant'],
  [2880, '2 jours avant'],
  [1440, '1 jour avant'],
  [720, '12 heures avant'],
  [180, '3 heures avant'],
  [60, '1 heure avant'],
  [30, '30 minutes avant'],
];
export const alertLabel = (min) => ALERT_CHOICES.find(([m]) => m === Number(min))?.[1] || `${min} min avant`;

export const DEFAULT_MARKET_ALERTS = [
  { key: '3j', minutesBefore: 4320, enabled: true },
  { key: '1j', minutesBefore: 1440, enabled: true },
  { key: '1h', minutesBefore: 60, enabled: true },
];
