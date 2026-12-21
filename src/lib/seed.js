import { DEFAULT_MARKET_ALERTS } from './alerts.js';
// Marchés relevés dans le cahier des charges (Partie 1).
// - `dates` : dates notées, considérées comme confirmées.
// - `recurrence` : jour de la semaine indiqué ; les dates qui en découlent
//   sont affichées comme « estimées » tant qu'un admin ne les a pas confirmées.
// - Les coordonnées sont celles du centre de la localité (à préciser par l'admin).
export const SEED_MARKETS = [
  {
    id: 'dantokpa',
    name: 'Grand marché de Dantokpa',
    locality: 'Cotonou',
    department: 'Littoral',
    description: "Le plus grand marché du Bénin : vivriers, tissus, quincaillerie, produits manufacturés.",
    tags: ['vivriers', 'légumes', 'tissus', 'pagnes', 'quincaillerie', 'épices', 'poissons'],
    photo: 'images/marche-6.webp',
    lat: 6.3727, lng: 2.4336, approximate: true,
    hours: '06:00',
    dates: [{ date: '2026-11-18', verified: true }],
    recurrence: { type: 'weekly', weekdays: [3] },
  },
  {
    id: 'malanhoui',
    name: 'Marché de Malanhoui – Paou Glo-Djigbé',
    locality: 'Glo-Djigbé (Abomey-Calavi)',
    department: 'Atlantique',
    description: 'Marché vivrier de la commune d’Abomey-Calavi.',
    tags: ['vivriers', 'légumes', 'céréales', 'tubercules'],
    photo: 'images/marche-2.webp',
    lat: 6.5536, lng: 2.3075, approximate: true,
    hours: '06:00',
    dates: [{ date: '2026-11-19', verified: true }],
    recurrence: { type: 'weekly', weekdays: [4] },
  },
  {
    id: 'come',
    name: 'Marché de Comè',
    locality: 'Comè',
    department: 'Mono',
    description: 'Marché régional du Mono : produits vivriers, poissons et produits de la lagune.',
    tags: ['vivriers', 'poissons', 'légumes', 'fruits'],
    photo: 'images/marche-4.webp',
    lat: 6.4073, lng: 1.8833, approximate: true,
    hours: '06:00',
    dates: [{ date: '2026-11-28', verified: true }],
    recurrence: { type: 'weekly', weekdays: [6] },
  },
  {
    id: 'lokossa-legumes',
    name: 'Marché des légumes de Lokossa',
    locality: 'Lokossa',
    department: 'Mono',
    description: 'Marché spécialisé dans les légumes frais.',
    tags: ['légumes', 'maraîchers', 'fruits'],
    photo: 'images/marche-1.webp',
    lat: 6.639, lng: 1.7167, approximate: true,
    hours: '06:00',
    dates: [{ date: '2026-12-20', verified: true }],
    recurrence: { type: 'weekly', weekdays: [0] },
  },
  {
    id: 'ouando',
    name: "Marché d'Ouando",
    locality: 'Porto-Novo',
    department: 'Ouémé',
    description: 'Grand marché de Porto-Novo : vivriers, épices, produits artisanaux.',
    tags: ['vivriers', 'épices', 'légumes', 'artisanat', 'tubercules'],
    photo: 'images/marche-3.webp',
    lat: 6.508, lng: 2.623, approximate: true,
    hours: '06:00',
    dates: [
      { date: '2026-12-23', verified: true },
      { date: '2026-12-26', verified: true },
    ],
    recurrence: { type: 'weekly', weekdays: [3, 6] },
  },
  {
    id: 'glazoue',
    name: 'Marché de Glazoué',
    locality: 'Glazoué',
    department: 'Collines',
    description: 'Marché des Collines, réputé pour les céréales et l’igname.',
    tags: ['céréales', 'igname', 'tubercules', 'vivriers'],
    photo: 'images/marche-5.webp',
    lat: 7.9736, lng: 2.24, approximate: true,
    hours: '06:00',
    dates: [{ date: '2026-12-23', verified: true }],
    recurrence: { type: 'weekly', weekdays: [3] },
  },
  {
    id: 'save-odja-kpanoun',
    name: 'Marché de Savè Odja-Kpanoun',
    locality: 'Savè',
    department: 'Collines',
    description: 'Marché de Savè : produits vivriers et bétail.',
    tags: ['vivriers', 'céréales', 'bétail', 'tubercules'],
    photo: 'images/marche-2.webp',
    lat: 8.0342, lng: 2.4866, approximate: true,
    hours: '06:00',
    dates: [{ date: '2026-12-21', verified: true }],
    recurrence: { type: 'weekly', weekdays: [1] },
  },
  {
    id: 'parakou',
    name: 'Marché de Parakou',
    locality: 'Parakou',
    department: 'Borgou',
    description: 'Dates à compléter par l’administration.',
    tags: ['vivriers', 'céréales'],
    photo: 'images/marche-4.webp',
    lat: 9.337, lng: 2.6303, approximate: true,
    hours: '06:00',
    dates: [],
    recurrence: { type: 'none' },
  },
];

export const DEFAULT_PLANS = [
  { id: 'mensuel', name: 'Mensuel', price: 200, days: 30, highlight: true },
  { id: 'trimestriel', name: 'Trimestriel', price: 550, days: 90 },
  { id: 'annuel', name: 'Annuel', price: 2000, days: 365 },
];

export const DEFAULT_NOTIFICATION_SETTINGS = {
  // Alertes avant l'ouverture de chaque marché suivi (3 jours, 1 jour et 1 heure avant).
  marketAlerts: DEFAULT_MARKET_ALERTS,
  expiryReminders: [
    { key: '3j', label: '3 jours avant', minutesBefore: 4320, enabled: true },
    { key: '1j', label: '1 jour avant', minutesBefore: 1440, enabled: true },
    { key: '2h', label: '2 heures avant', minutesBefore: 120, enabled: true },
  ],
  channels: { inapp: true, email: true, sms: false },
};

export const DEFAULT_GENERAL_SETTINGS = {
  graceHours: 0,
  maintenanceMessage: '',
  supportEmail: '',
};
