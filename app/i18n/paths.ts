import type { PublicPage } from '../seo.ts'
import type { Language } from './languages.ts'

// Localise only published web routes. OAuth callbacks, APIs and downloads keep their exact paths.
const slugs = {
  home: ['', '', '', '', ''],
  example: ['beispiel', 'ejemplo', 'exemple', 'esempio', 'voorbeeld'],
  guide: [
    'strava-aktivitaeten-zusammenfuehren',
    'fusionar-actividades-strava',
    'fusionner-activites-strava',
    'unire-attivita-strava',
    'strava-activiteiten-samenvoegen',
  ],
  garminGuide: [
    'garmin-aktivitaeten-verbinden',
    'unir-actividades-garmin',
    'fusionner-activites-garmin',
    'unire-attivita-garmin',
    'garmin-activiteiten-samenvoegen',
  ],
  batteryGuide: [
    'garmin-akku-leer',
    'garmin-sin-bateria',
    'batterie-garmin-vide',
    'batteria-garmin-scarica',
    'garmin-batterij-leeg',
  ],
  appleGuide: [
    'apple-watch-trainings',
    'unir-entrenamientos-apple-watch',
    'regrouper-entrainements-apple-watch',
    'unire-allenamenti-apple-watch',
    'apple-watch-trainingen',
  ],
  heartGuide: [
    'strava-herzfrequenz',
    'frecuencia-cardiaca-strava',
    'frequence-cardiaque-strava',
    'frequenza-cardiaca-strava',
    'hartslag-strava',
  ],
  fitGuide: [
    'fit-dateien-verbinden',
    'unir-archivos-fit',
    'fusionner-fichiers-fit',
    'unire-file-fit',
    'fit-bestanden-samenvoegen',
  ],
  stopGuide: [
    'training-versehentlich-beendet',
    'entrenamiento-detenido-por-error',
    'activite-arretee-par-erreur',
    'allenamento-interrotto-per-errore',
    'training-per-ongeluk-gestopt',
  ],
  compareGuide: [
    'methoden-vergleichen',
    'comparar-metodos',
    'comparer-les-methodes',
    'confrontare-i-metodi',
    'methoden-vergelijken',
  ],
  duplicateGuide: [
    'doppelte-aktivitaet-strava',
    'actividad-duplicada-strava',
    'doublon-strava',
    'attivita-duplicata-strava',
    'dubbele-activiteit-strava',
  ],
  indoorGuide: [
    'indoor-training-und-schwimmen',
    'interior-y-natacion',
    'entrainement-en-salle-et-natation',
    'allenamento-indoor-e-nuoto',
    'binnen-training-en-zwemmen',
  ],
  runGuide: [
    'strava-laeufe-verbinden',
    'unir-carreras-strava',
    'fusionner-courses-strava',
    'unire-corse-strava',
    'hardloopsessies-samenvoegen',
  ],
  rideGuide: [
    'strava-radtouren-verbinden',
    'unir-salidas-en-bici',
    'fusionner-sorties-velo',
    'unire-uscite-in-bici',
    'fietsritten-samenvoegen',
  ],
  video: [
    'videos/strava-aktivitaeten-verbinden',
    'videos/fusionar-actividades-strava',
    'videos/fusionner-activites-strava',
    'video/unire-attivita-strava',
    'videos/strava-activiteiten-samenvoegen',
  ],
  agents: ['ki-assistenten', 'asistentes-ia', 'assistants-ia', 'assistenti-ia', 'ai-assistenten'],
  files: ['gpx-verbinden', 'unir-gpx', 'fusionner-gpx', 'unire-gpx', 'gpx-samenvoegen'],
  terms: ['nutzungsbedingungen', 'condiciones', 'conditions', 'condizioni', 'voorwaarden'],
  privacy: ['datenschutz', 'privacidad', 'confidentialite', 'privacy', 'privacy'],
  support: ['hilfe', 'ayuda', 'aide', 'assistenza', 'hulp'],
  appPrivacy: [
    'app-datenschutz',
    'privacidad-app',
    'confidentialite-appli',
    'privacy-app',
    'app-privacy',
  ],
} satisfies Record<PublicPage | 'example', [string, string, string, string, string]>
const guides = { de: 'anleitungen', es: 'guias', fr: 'guides', it: 'guide', nl: 'gidsen' }
const column = { de: 0, es: 1, fr: 2, it: 3, nl: 4 }
export function localizedPath(key: keyof typeof slugs, path: string, lang: Language) {
  if (lang === 'en') return path
  const prefix = key === 'guide' || key.endsWith('Guide') ? guides[lang] + '/' : ''
  return '/' + lang + '/' + prefix + slugs[key][column[lang]]
}
