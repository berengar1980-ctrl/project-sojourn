import type { CombatRadioCrewMember } from '../../core/crew-types';
import { stableHash } from '../../core/stable-hash';

import { radioLines, type Five, type RadioEvent } from './combat-radio-events';
export { radioLines, type RadioEvent } from './combat-radio-events';

/** Individual voices for the existing named roster. These clauses pair with the
 * factual event lines; combinations remain authored and context-safe. */
const namedVoices: Readonly<Record<string, Five>> = {
  torven_kray: [
    'Ich halte den Kurs im Auge.',
    'Keine unnötigen Risiken.',
    'Die Lage bleibt unter Beobachtung.',
    'Wir bleiben aufmerksam.',
    'Ich behalte die Kontrolle.',
  ],
  alrik_vane: [
    'Schon Schlimmeres erlebt.',
    'Ruhig bleiben.',
    'Wir arbeiten die Lage ab.',
    'Keine Hast.',
    'Das bekommen wir in den Griff.',
  ],
  malek_dross: [
    'Mir gefällt das nicht.',
    'Vorsicht, ich bitte darum.',
    'Ich traue dieser Lage nicht.',
    'Bleiben wir lieber wachsam.',
    'Das war mir zu knapp.',
  ],
  harlan_voss: [
    'Ich sehe mir die Werte an.',
    'Das wird Arbeit geben.',
    'Keine Zeit für Wunder.',
    'Die Anzeigen lügen selten.',
    'Ich behalte das im Blick.',
  ],
  merek_dorn: [
    'Das können wir uns sparen.',
    'Na, wunderbar.',
    'So viel dazu.',
    'Es gibt angenehmere Schichten.',
    'Hätte ich mir anders gewünscht.',
  ],
  silas_kern: [
    'Ich will verlässliche Werte.',
    'Keine Experimente.',
    'Wir bleiben bei der Prozedur.',
    'Noch nicht Entwarnung geben.',
    'Vorsicht ist angebracht.',
  ],
  joren_kast: [
    'Alle noch in Ordnung?',
    'Ich bleibe am Posten.',
    'Wir schaffen das zusammen.',
    'Passt auf euch auf.',
    'Meldet jede Veränderung.',
  ],
  varn_helke: [
    'So sieht die Lage aus.',
    'Das reicht als Befund.',
    'Kein Grund für lange Reden.',
    'Mehr kann ich dazu nicht sagen.',
    'Ich melde, was ich sehe.',
  ],
  osric_fenn: [
    'Nach Vorschrift weiter.',
    'Kein Spielraum für Fehler.',
    'Disziplin, Leute.',
    'Ich prüfe die Anzeigen.',
    'Bleibt an euren Posten.',
  ],
  livia_marr: [
    'Ich brauche eine klare Lage.',
    'Halten wir die Abläufe sauber.',
    'Bitte um weitere Meldungen.',
    'Die nächsten Schritte müssen stimmen.',
    'Wir behalten den Überblick.',
  ],
  cassian_rehn: [
    'Die Mannschaft soll wachsam bleiben.',
    'Ruhig an den Posten.',
    'Keiner geht ein unnötiges Risiko ein.',
    'Wir kümmern uns darum.',
    'Ich achte auf die Leute.',
  ],
  brann_korda: [
    'Nicht voreilig handeln.',
    'Erst die Lage prüfen.',
    'Ich will keine Überraschungen.',
    'Haltet euch an den Plan.',
    'Wir bleiben vorsichtig.',
  ],
  nera_vale: [
    'Keine Unordnung auf den Decks.',
    'Sorgt für klare Meldungen.',
    'Jetzt zählt die Arbeit.',
    'Haltet den Überblick.',
    'Alles Weitere nach Lage.',
  ],
  garrik_soln: [
    'Ich überprüfe den Befund.',
    'Die Daten müssen stimmen.',
    'Ich brauche keine Vermutungen.',
    'Die Anzeigen bleiben im Blick.',
    'Weitere Werte folgen.',
  ],
  elara_venn: [
    'Wir kommen da durch.',
    'Alle konzentriert bleiben.',
    'Ich passe auf.',
    'Jeder an seinem Platz.',
    'Keine Panik an Deck.',
  ],
  mira_sorn: [
    'Ich verfolge die Signatur.',
    'Ich halte die Anzeigen offen.',
    'Weitere Kontakte im Blick.',
    'Ich überprüfe das Bild.',
    'Ich beobachte weiter.',
  ],
  severin_kohl: [
    'Befund eindeutig.',
    'Ich bestätige die Messung.',
    'Daten werden ausgewertet.',
    'Keine weiteren Schlüsse vorerst.',
    'Anzeige bestätigt.',
  ],
  darius_vek: [
    'Aufmerksamkeit auf dem Ziel.',
    'Bereit für weitere Meldungen.',
    'Ich halte den Posten.',
    'Kein Nachlassen.',
    'Lage bleibt angespannt.',
  ],
  lyra_kest: [
    'Ich behalte die Lage im Auge.',
    'Sobald sich etwas ändert, melde ich es.',
    'Ich bleibe konzentriert.',
    'Weitere Beobachtung läuft.',
    'Noch ist nichts entschieden.',
  ],
  mordec_rhal: [
    'Das ist keine Zeit für Zögern.',
    'Auf den Punkt gebracht.',
    'Wir bleiben hart.',
    'Kein Grund zur Unruhe.',
    'Weiter wie befohlen.',
  ],
  caelan_vorr: [
    'Das ist nicht mein erstes Gefecht.',
    'Nicht die Nerven verlieren.',
    'Wir bleiben standfest.',
    'Kein Geschrei auf dem Kanal.',
    'Macht eure Arbeit.',
  ],
  maevis_holt: [
    'Disziplin auf allen Decks.',
    'Jeder erfüllt seine Pflicht.',
    'Ich erwarte klare Meldungen.',
    'Ruhe und Ordnung.',
    'Wir bleiben handlungsfähig.',
  ],
  lucan_threx: [
    'Die Pflicht bleibt dieselbe.',
    'Halten wir zusammen.',
    'Das Schiff hat Vorrang.',
    'Wir stehen zu unserem Auftrag.',
    'Bleibt besonnen.',
  ],
  rorik_draik: [
    'Verliert die Umgebung nicht aus den Augen.',
    'Ich rechne mit weiteren Problemen.',
    'Keine falsche Sicherheit.',
    'Die Lage kann sich wenden.',
    'Wir bleiben auf der Hut.',
  ],
  tiber_krane: [
    'Wir halten die Initiative.',
    'Es ist noch nicht entschieden.',
    'Jeder kennt seine Aufgabe.',
    'Ich erwarte Leistung.',
    'Behalten wir die Nerven.',
  ],
  dagan_rhel: [
    'Wir stehen das durch.',
    'Keine Beschwerden, nur Meldungen.',
    'Ich bleibe einsatzbereit.',
    'Wir sind noch da.',
    'Haltet zusammen.',
  ],
};

const neutral: Five = ['', '', '', '', ''];
const cautious: Five = [
  'Vorsicht.',
  'Keine unnötigen Risiken.',
  'Die Lage bleibt angespannt.',
  'Ich rate zur Umsicht.',
  'Bleiben wir wachsam.',
];
const disciplined: Five = [
  'Nach Prozedur weiter.',
  'Disziplin an den Posten.',
  'Ich bleibe bereit.',
  'Keine Unruhe.',
  'Die Lage bleibt unter Beobachtung.',
];
const bold: Five = [
  'Das hält uns nicht auf.',
  'Wir bleiben standfest.',
  'Noch ist nichts entschieden.',
  'Weiter im Plan.',
  'Keine Zeit für Zögern.',
];
const cynical: Five = [
  'Das hat uns noch gefehlt.',
  'Ein ruhiger Dienst sieht anders aus.',
  'So viel zur Ruhe.',
  'Na wunderbar.',
  'Das wird noch Arbeit.',
];

function voice(member?: CombatRadioCrewMember): Five {
  if (!member) return neutral;
  const named = namedVoices[member.id];
  if (named) return named;
  const traits = member.socialTraits;
  if (traits.risk <= -1) return cautious;
  if (traits.order >= 1 || traits.duty >= 1) return disciplined;
  if (traits.risk >= 1) return bold;
  if (traits.trust <= -1) return cynical;
  // Generated crew already have identities and station roles, even when their
  // neutral NPC social profile has no dominant trait.
  return member.captain ? bold : disciplined;
}

type Warning = 'hook' | 'lock' | 'ramming' | 'exposed';
const pirateWarnings: Record<Warning, Five> = {
  hook: [
    'Ihr hängt am Haken. Öffnet die Schleusen.',
    'Die Leine gehört uns. Waffenniederlegung, sofort.',
    'Euer Deck ist nur noch eine Schleuse entfernt.',
    'Spar euch den Widerstand. Wir kommen an Bord.',
    'Wir haben euch eingefangen. Gebt auf.',
  ],
  lock: [
    'Euer Kahn hängt im Strahl. Maschinen aus.',
    'Ihr rührt euch hier nicht mehr weg.',
    'Spart euch den Treibstoff. Wir halten euch.',
    'Versucht es ruhig. Unser Strahl hält euch fest.',
    'Abschalten und auf weitere Anweisung warten.',
  ],
  ramming: [
    'Macht Platz oder wir brechen euch den Kiel.',
    'Mal sehen, was euer Kahn aushält.',
    'Wir gehen auf Kontakt. Euer Pech.',
    'Räumt die Bahn. Wir bremsen nicht für euch.',
    'Letzte Gelegenheit, aus unserem Kurs zu kommen.',
  ],
  exposed: [
    'Euer Kahn bricht auf. Wollt ihr mit ihm sterben?',
    'Noch eine Salve, dann ist Schluss.',
    'Eure Hülle ist hinüber. Streicht die Flagge.',
    'Ihr habt keinen Schild mehr und kaum Rumpf. Gebt auf.',
    'Spart euch den heldenhaften Tod. Kapituliert.',
  ],
};

export function personalRadioLines(
  event: RadioEvent,
  member?: CombatRadioCrewMember,
  pirate = false
): string[] {
  const phrases = voice(member);
  const offset = member ? stableHash(member.id + ':' + event) % phrases.length : 0;
  const lines =
    pirate && Object.hasOwn(pirateWarnings, event)
      ? pirateWarnings[event as Warning]
      : radioLines[event];
  return lines.map((line, index) => {
    const phrase = phrases[(index + offset) % phrases.length];
    return phrase ? line + ' ' + phrase : line;
  });
}
