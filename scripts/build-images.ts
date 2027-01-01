import { languages, type Language } from '../app/i18n/languages.ts'
import sharp from 'sharp'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { stitchFavicon, stitchPaths } from './brand.ts'

const captions = {
  en: {
    home: [
      'Combine your',
      'Strava activities in seconds',
      'FREE TO USE, ALWAYS.',
      'Runs, rides, swims and more. One sport per stitch.',
    ],
    guide: [
      'Two activities.',
      'Every part together.',
      'THE STITCH GUIDE',
      'Original times. Recorded tracks. The pause stays a pause.',
    ],
    labels: [
      'ONE ACTIVITY, FROM EVERY PART',
      'Pause preserved',
      'Activity',
      'Separate track segments. No invented movement across the gap.',
      'Illustrative route',
    ],
  },
  de: {
    home: [
      'Verbinde deine',
      'Strava-Aktivitäten',
      'IMMER KOSTENLOS',
      'Laufen, Radfahren, Schwimmen und mehr. Jeweils eine Sportart.',
    ],
    guide: [
      'Zwei Aufnahmen.',
      'Eine Aktivität.',
      'STITCH-ANLEITUNG',
      'Deine Zeiten und Strecken bleiben erhalten. Auch die Pause.',
    ],
    labels: [
      'EINE AKTIVITÄT AUS ALLEN TEILEN',
      'Pause bleibt',
      'Aktivität',
      'Die Strecken bleiben getrennt. Für die Pause wird keine Bewegung ergänzt.',
      'Beispielroute',
    ],
  },
  es: {
    home: [
      'Combina tus',
      'actividades de Strava',
      'GRATIS PARA SIEMPRE',
      'Carrera, ciclismo, natación y más. Un deporte por actividad.',
    ],
    guide: [
      'Dos grabaciones.',
      'Una actividad.',
      'GUÍA DE STITCH',
      'Se conservan los tiempos, los recorridos y la pausa.',
    ],
    labels: [
      'TODAS LAS PARTES EN UNA ACTIVIDAD',
      'Pausa intacta',
      'Actividad',
      'Los tramos quedan separados. No se añade movimiento durante la pausa.',
      'Ruta de ejemplo',
    ],
  },
  fr: {
    home: [
      'Fusionnez vos',
      'activités Strava',
      'TOUJOURS GRATUIT',
      'Course, vélo, natation et plus. Un seul sport par fusion.',
    ],
    guide: [
      'Deux enregistrements.',
      'Une seule activité.',
      'LE GUIDE STITCH',
      'Les horaires, les parcours et la pause sont conservés.',
    ],
    labels: [
      'TOUTES LES PARTIES EN UNE ACTIVITÉ',
      'Pause gardée',
      'Activité',
      'Les tracés restent distincts. Aucun déplacement ajouté pendant la pause.',
      'Parcours fictif',
    ],
  },
  it: {
    home: [
      'Unisci le tue',
      'attività Strava',
      'GRATIS, PER SEMPRE',
      'Corsa, bici, nuoto e altro. Uno sport alla volta.',
    ],
    guide: [
      'Due registrazioni.',
      'Una sola attività.',
      'GUIDA A STITCH',
      'Tempi e percorsi originali. La pausa resta una pausa.',
    ],
    labels: [
      'TUTTE LE PARTI IN UNA SOLA ATTIVITÀ',
      'Pausa invariata',
      'Attività',
      'I tratti restano separati. Nessun movimento aggiunto durante la pausa.',
      'Percorso di esempio',
    ],
  },
  nl: {
    home: [
      'Voeg je Strava-',
      'activiteiten samen',
      'ALTIJD GRATIS',
      'Hardlopen, fietsen, zwemmen en meer. Eén sport per keer.',
    ],
    guide: [
      'Twee opnames.',
      'Eén activiteit.',
      'STITCH-HANDLEIDING',
      'Je tijden en routes blijven behouden. De pauze ook.',
    ],
    labels: [
      'ALLE DELEN IN ÉÉN ACTIVITEIT',
      'Pauze blijft',
      'Activiteit',
      'De routes blijven apart. Er wordt geen beweging in de pauze ingevuld.',
      'Voorbeeldroute',
    ],
  },
} satisfies Record<Language, { home: string[]; guide: string[]; labels: string[] }>

// Original code-drawn diagrams only: no athlete data or third-party marks in public artwork.
function artwork(kind: 'home' | 'guide' | 'illustration', language: Language): string {
  const illustration = kind === 'illustration'
  const height = illustration ? 675 : 630
  const { home, guide, labels } = captions[language]
  const title = kind === 'home' ? home : guide
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="${height}" viewBox="0 0 1200 ${height}">
    <rect width="1200" height="${height}" fill="#f4f5ef"/>
    <g fill="none" stroke="#e1e5da" stroke-width="1.2" opacity=".85">
      <path d="M970-40c-260 170 290 210 75 400s-95 300 215 250"/>
      <path d="M1010-40c-260 170 290 210 75 400s-95 300 215 250"/>
      <path d="M1050-40c-260 170 290 210 75 400s-95 300 215 250"/>
    </g>
    <g font-family="Arial, Helvetica, sans-serif" fill="#242923">
      <g transform="translate(61 49) scale(.26)">${stitchPaths('fill')}</g>
      <text x="100" y="77" font-size="38" font-weight="700" letter-spacing="-2">stitch</text>
      <text x="1138" y="72" text-anchor="end" font-size="17" fill="#345e51">${title[2]}</text>
      <text x="62" y="175" font-size="62" font-weight="700" letter-spacing="-2">${title[0]}</text>
      <text x="62" y="245" font-size="62" font-weight="700" letter-spacing="-2" fill="#345e51">${title[1]}</text>
      <text x="65" y="292" font-size="23" fill="#586354">${title[3]}</text>
      <rect x="64" y="340" width="1072" height="${illustration ? 247 : 207}" rx="18" fill="#fff" stroke="#dde4d7"/>
      <text x="96" y="386" font-size="15" font-weight="700" letter-spacing="1.8" fill="#586354">${labels[0]}</text>
      <path d="M101 477c49-80 77 27 131-30s50-34 94-3 81-14 144-14" stroke="#345e51" stroke-width="8" stroke-linecap="round" fill="none"/>
      <circle cx="101" cy="477" r="9" fill="#fff" stroke="#345e51" stroke-width="4"/>
      <circle cx="470" cy="430" r="7" fill="#345e51"/>
      <path d="M716 430c38 0 47 88 96 44s75-62 116-19 103 14 167-13" stroke="#c7683f" stroke-width="8" stroke-linecap="round" fill="none"/>
      <circle cx="716" cy="430" r="7" fill="#c7683f"/>
      <circle cx="1095" cy="442" r="9" fill="#fff" stroke="#c7683f" stroke-width="4"/>
      <rect x="510" y="415" width="164" height="41" rx="20" fill="#f1f3eb"/>
      <text x="592" y="442" text-anchor="middle" font-size="18" fill="#586354">${labels[1]}</text>
      <text x="99" y="523" font-size="18" fill="#345e51">${labels[2]} 1</text>
      <text x="995" y="523" font-size="18" fill="#a64d2b">${labels[2]} 2</text>
      ${illustration ? '<text x="600" y="567" text-anchor="middle" font-size="16" fill="#586354">' + labels[3] + '</text>' : ''}
      <text x="65" y="${height - 32}" font-size="17" fill="#586354">stravastitch.com</text>
      <text x="1135" y="${height - 32}" text-anchor="end" font-size="15" fill="#586354">${labels[4]}</text>
    </g>
  </svg>`
}

export async function buildImages(directory: string): Promise<void> {
  const images = join(directory, 'images')
  await mkdir(images, { recursive: true })
  // Keep the full-resolution JPEG for social sharing on the video page.
  await sharp(join(images, 'merge-video.jpg'))
    .resize(1280)
    .webp({ quality: 90 })
    .toFile(join(images, 'merge-video.webp'))
  // The reading page uses the small, resolution-independent original; PNGs remain for sharing.
  for (const language of languages) {
    const dest = language === 'en' ? images : join(images, language)
    await mkdir(dest, { recursive: true })
    await writeFile(join(dest, 'merge-guide.svg'), artwork('illustration', language))
    for (const [kind, filename] of [
      ['home', 'stitch-social.png'],
      ['guide', 'merge-guide-social.png'],
      ['illustration', 'merge-guide.png'],
    ] as const) {
      await sharp(Buffer.from(artwork(kind, language)))
        .png()
        .toFile(join(dest, filename))
    }
  }
  await sharp(Buffer.from(stitchFavicon(96)))
    .png()
    .toFile(join(directory, 'favicon-96.png'))
  await sharp(Buffer.from(stitchFavicon(180)))
    .png()
    .toFile(join(directory, 'apple-touch-icon.png'))
}
