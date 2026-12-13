/**
 * Privacy notice (GDPR Art. 13: what the person must be told when the data is collected). Shown from the consent screen
 * on first launch and from Configuració › Privacitat. Its version is saved with the consent, together with the text
 * accepted (Art. 7.1). When this text changes, change `PRIVACY_POLICY_VERSION`: the app then asks for consent again.
 */

export const PRIVACY_POLICY_VERSION = '2026-12-13';

export type PolicySection = { title: string; paragraphs: string[] };

export const PRIVACY_POLICY: PolicySection[] = [
  {
    title: 'Qui en és el responsable',
    paragraphs: [
      'El meu dia amb EM és un prototip fet per un equip de bitsxlaMarató 2026 (repte «Demà, millor · El meu dia amb EM»).',
      'En un servei real, aquí hi hauria el nom i l’adreça del responsable del tractament i el contacte del seu delegat de protecció de dades.',
    ],
  },
  {
    title: 'Quines dades tractem',
    paragraphs: [
      'El registre diari: fatiga, estrès, son, activitat física i si has tingut símptomes de brot.',
      'Les despeses de la malaltia i les dates i l’import de l’ajut a la dependència, si els anotes.',
      'Les temperatures del lloc on ets, per aprendre com t’afecta la calor o el fred.',
      'Si connectes el rellotge (Android, Health Connect): un resum de cada dia de son, passos, freqüència cardíaca i exercici.',
      'Les teves eleccions de privacitat i la configuració de l’app (recordatori i mode veu).',
    ],
  },
  {
    title: 'Per a què',
    paragraphs: [
      'Per preveure la teva fatiga de demà i explicar-te què hi influeix, per preparar l’informe per al teu equip clínic quan tu el demanes i per calcular el cost de l’espera dels ajuts.',
      'La previsió la calcula un model senzill al mateix mòbil, que sempre diu per què. No fa diagnòstics, no decideix res per tu i no té cap efecte legal.',
    ],
  },
  {
    title: 'Base legal',
    paragraphs: [
      'El teu consentiment explícit (articles 6.1.a i 9.2.a del Reglament general de protecció de dades), perquè són dades de salut. També s’aplica la Llei orgànica 3/2018 de protecció de dades.',
    ],
  },
  {
    title: 'On es desen i com es protegeixen',
    paragraphs: [
      'Només en aquest mòbil. No hi ha cap servidor nostre.',
      'Es desen xifrades (AES-256). La clau és al magatzem segur del mòbil, no es copia a les còpies de seguretat ni a cap altre dispositiu.',
    ],
  },
  {
    title: 'Què surt del mòbil',
    paragraphs: [
      'La teva ubicació arrodonida (uns 1 km) cap a Open-Meteo, per saber la temperatura de demà. Si no dones permís, es fa servir la de Barcelona.',
      'Si respons amb la veu, el reconeixement el fa el servei del sistema (Google a Android, Apple a l’iPhone, o el navegador a la web). Si el mòbil no té el català instal·lat per funcionar sense connexió, l’àudio pot passar pels seus servidors. L’app no desa cap gravació ni transcripció. L’escolta de la frase «Mode veu» funciona sense connexió.',
      'L’app només llegeix de Health Connect: no hi escriu ni envia res a cap lloc.',
      'L’informe PDF i el fitxer de les teves dades només surten del mòbil si tu els comparteixes, i cap a qui tu triïs.',
      'Les opcions de compartir amb l’equip clínic, la recerca o les estadístiques del cost encara no envien res en aquest prototip: només es desa la teva elecció.',
    ],
  },
  {
    title: 'Quant de temps',
    paragraphs: [
      'Mentre facis servir l’app. S’esborren quan tries «Esborra totes les meves dades» o quan desinstal·les l’app.',
    ],
  },
  {
    title: 'Els teus drets',
    paragraphs: [
      'Accés i portabilitat: «Exporta les meves dades» (Configuració › Privacitat) et dona totes les dades en un fitxer.',
      'Supressió: «Esborra totes les meves dades».',
      'Retirar el consentiment, quan vulguis i tan fàcilment com l’has donat: cada opció de compartir es desactiva a «Les teves dades i què comparteixes», i per retirar-lo del tot, «Esborra totes les meves dades». No afecta el que s’hagi fet abans.',
      'També tens dret a rectificar les dades i a limitar el tractament o oposar-t’hi.',
      'Pots presentar una reclamació a l’Agència Espanyola de Protecció de Dades (aepd.es) o, si el responsable és una entitat pública catalana, a l’Autoritat Catalana de Protecció de Dades (apdcat.cat).',
    ],
  },
  {
    title: 'Canvis',
    paragraphs: [
      `Versió del ${formatVersion(PRIVACY_POLICY_VERSION)}. Si aquest text canvia, l’app et tornarà a demanar el consentiment.`,
    ],
  },
];

function formatVersion(version: string): string {
  const [y, m, d] = version.split('-').map(Number);
  return `${d}/${m}/${y}`;
}

/** The whole notice as plain text, saved with the consent (Art. 7.1: being able to show what was accepted). */
export function privacyPolicyText(): string {
  return PRIVACY_POLICY.map((s) => [s.title, ...s.paragraphs].join('\n')).join('\n\n');
}
