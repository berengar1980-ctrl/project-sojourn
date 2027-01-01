import type {
  CampaignContext,
  CampaignDefinition,
  CampaignDialogueLine,
  CampaignEvent,
  CampaignProgress,
} from '../../core/campaign-types';
import { CAREER_STARTER_SHIP_CLASS } from '../../core/career-cast';
import { playerPortraitUrl, PORTRAIT_IDS } from '../../core/player-profile';
import { kessler, storyCharacters } from '../crew/crew-definitions';

const ID = 'prison-release';
const PRISON = 'tutorial-prison';
const CIGAR_PORTRAIT_ID = 4;

function pages(progress: CampaignProgress): readonly (readonly CampaignDialogueLine[])[] {
  const name = String(progress.data.captainName ?? 'Kapitän');
  const portrait = PORTRAIT_IDS.find((id) => id === progress.data.portraitId) ?? 1;
  const specialty = String(progress.data.specialty ?? 'Schiffsdienst');
  const say = (speaker: string, portraitAssetUrl: string, text: string): CampaignDialogueLine => ({
    speaker,
    portraitAssetUrl,
    text,
  });
  const player = (text: string) => say(name, playerPortraitUrl(portrait), text);
  const voss = (text: string) =>
    say(storyCharacters.voss.name, storyCharacters.voss.portraitAssetUrl, text);
  const soldier = (text: string) =>
    say(storyCharacters.kessler.name, storyCharacters.kessler.portraitAssetUrl, text);
  const narrate = (text: string): CampaignDialogueLine => ({ text });
  const speakers = { player, voss, soldier, narrate };
  return [
    ...releasePages(name, specialty, speakers, portrait === CIGAR_PORTRAIT_ID),
    ...boardingPages(name, speakers),
  ];
}

type Speakers = Readonly<
  Record<'player' | 'voss' | 'soldier' | 'narrate', (text: string) => CampaignDialogueLine>
>;

function cigaretteDialogue(name: string, speakers: Speakers, acceptsCigarette: boolean) {
  const { player, soldier, narrate } = speakers;
  if (acceptsCigarette) {
    return [
      narrate('Kessler bietet eine Zigarette an. ' + name + ' greift zu.'),
      soldier('Schlechte Angewohnheit.'),
      player('Nicht mein einziges Laster.'),
      narrate('Kessler entzündet seine Zigarette und reicht das Feuerzeug hinüber.'),
    ];
  }
  return [
    narrate('Kessler bietet eine Zigarette an. Die Geste wird mit einem Kopfschütteln abgelehnt.'),
    soldier('Rauchst du nicht?'),
    player('Ich habe andere Laster.'),
    narrate('Kessler entzündet die Zigarette.'),
  ];
}

function releasePages(
  name: string,
  specialty: string,
  speakers: Speakers,
  acceptsCigarette: boolean
) {
  const { player, voss, soldier, narrate } = speakers;
  return [
    [
      narrate('Voss öffnet die Zellentür und bleibt im Eingang stehen.'),
      voss(name + '. Deine Haft wurde mit sofortiger Wirkung aufgehoben. Du bist frei.'),
      narrate(
        'Das Buch wandert beiseite. Die wenigen persönlichen Gegenstände sind schnell eingesammelt. Voss tritt überrascht zur Seite.'
      ),
      voss('Willst du nicht wissen, warum?'),
      player(
        'Du bist der Stationskommandant, Voss. In all den Jahren hast du dich genau zweimal persönlich in diesen Block bemüht. Beide Male war jemand tot.'
      ),
      narrate('Voss zieht die Brauen zusammen.'),
      player(
        'Meine Haftstrafe ist noch lange nicht abgelaufen. Einen Antrag auf Begnadigung habe ich nie gestellt. Also hat jemand mit beträchtlichem Einfluss meine Entlassung veranlasst.'
      ),
      player(
        'Und wenn man dir den Grund dafür mitgeteilt hätte, wärst du nicht persönlich gekommen, um ihn von mir zu erfahren.'
      ),
      voss('Du hast tatsächlich keine Ahnung, wer dahintersteckt?'),
      player('Jetzt sind wir schon zu zweit.'),
      voss('Irgendjemand hat verdammt große Hebel in Bewegung gesetzt, um dich hier rauszuholen.'),
      player('Dann hoffen wir mal, dass er es nicht bereut.'),
    ],
    [
      narrate(
        'Voss führt durch die Korridore. An der letzten Sicherheitsschleuse werden die persönlichen Gegenstände zurückgegeben. Am Dock wartet ein Mann in einer alten Militärjacke. Er zieht den Lederriemen seiner Augenklappe fest.'
      ),
      voss('Kessler. Das ist ' + name + '. Ihr werdet gemeinsam abgeholt.'),
      soldier('Von wem?'),
      voss('Das hat man mir nicht mitgeteilt.'),
      soldier('Und wohin geht die Reise?'),
      voss('Auch das nicht.'),
      narrate('Kessler wirft einen fragenden Blick herüber.'),
      player('Er hatte gehofft, ich könnte ihm das sagen.'),
      narrate('Voss bedient das Schott und verlässt den Andockbereich.'),
    ],
    [
      narrate(
        'Durch die Sichtscheibe fällt das blasse Licht eines Gasriesen. Kessler tritt näher.'
      ),
      soldier('Wie viel hattest du noch?'),
      player('Einundsechzig Jahre.'),
      soldier('Scheiße. Und ich dachte, meine vierunddreißig wären eine großzügige Begnadigung.'),
      ...cigaretteDialogue(name, speakers, acceptsCigarette),
      soldier(
        'Dreiundvierzigstes Expeditionsregiment. Infanterie. Hundertachtzig Dienstjahre beim Direktorum. Und du?'
      ),
      player('Flotte. ' + specialty + '.'),
      soldier('Auch ein Unsterblicher also.'),
      narrate('Ein Nicken. Kessler stützt die Unterarme auf die Fensterbrüstung.'),
      soldier('Früher hätte ich für das Direktorum mein letztes Hemd gegeben.'),
      player('Meins haben sie mir gerade zurückgegeben.'),
    ],
  ];
}

function boardingPages(name: string, speakers: Speakers) {
  const { player, soldier, narrate } = speakers;
  return [
    [
      narrate('Eine Weile schweigen beide. Kessler bläst Rauch gegen die Scheibe.'),
      soldier('Hast du Feinde, ' + name + '?'),
      player('Nein.'),
      soldier('Keinen, der noch eine Rechnung mit dir offen hat?'),
      player(
        'Wer über genügend Einfluss verfügt, mich hier rauszuholen, hätte mich auch hier drin umbringen lassen können.'
      ),
      soldier('Es sei denn, jemand will sich persönlich rächen.'),
      player('Möglich.'),
      soldier('Mir fallen ein paar Leute ein. Keiner mit solchen Verbindungen.'),
      player(
        'Zwei Unsterbliche des Direktorums. Zwei vorzeitige Entlassungen. Derselbe Transport. Jemand hat uns beide ausgewählt.'
      ),
      soldier('Wir könnten irgendwann unter demselben Kommando gedient haben.'),
    ],
    [
      narrate(
        'Die Pumpen der Andockanlage laufen an. Kesslers Spiegelbild bleibt in der Scheibe sichtbar.'
      ),
      player('Oder du sollst lediglich auf mich aufpassen.'),
      soldier('Wie bitte?'),
      player(
        'Ein ehemaliger Soldat. Dieselbe Herkunft. Dieselben Umstände. Jemand, der dafür sorgt, dass alles nach Plan verläuft.'
      ),
      soldier('Du hältst mich für einen Spitzel?'),
      player('Ich hätte einen mitgeschickt.'),
      soldier('Nach der Logik könntest du genauso gut auf mich angesetzt worden sein.'),
      player('Durchaus.'),
      soldier('Allerdings wärst du dann schön blöd, mich selbst darauf zu bringen.'),
      player(
        'Bis eben hast du noch darüber nachgedacht, unter welchem Kommando wir gedient haben könnten. Jetzt lieferst du mir bereits ein Argument dafür, weshalb du mir vertrauen kannst.'
      ),
      narrate('Kessler schweigt. Ein Grinsen zieht über sein Gesicht.'),
      soldier('Du bist ein verdammt gerissener Hund.'),
    ],
    [
      narrate(
        'Die Positionslichter eines Schiffes erscheinen hinter den Auslegern. Kessler drückt die Zigarette aus.'
      ),
      soldier('Wie finden wir heraus, wer uns hier rausgeholt hat?'),
      player(
        'Früher oder später wird jemand etwas von uns verlangen. Bis dahin finden wir vielleicht heraus, was uns verbindet.'
      ),
      soldier('Vielleicht hat uns ja tatsächlich jemand einen Gefallen getan.'),
      player('Dann hätte er uns gehen lassen.'),
      narrate(
        'Die Andockklammern schließen sich mit einem dumpfen Schlag. Kesslers Blick fällt auf das verriegelte Schott zum Stationsinneren. Die Schleuse zum Schiff öffnet sich.'
      ),
    ],
    [
      narrate(
        'Die Schleuse mündet unmittelbar in die enge Kanzel. Zwei Sitze, die Konsolen und kaum Platz für die Taschen. Die Instrumente sind eingeschaltet.'
      ),
      soldier('Keiner an Bord.'),
      narrate(
        'Kessler streicht über eine grobe Schweißnaht am Schott. Unter den Konsolen fehlen Verkleidungen; blanke Leitungen sind mit Kabelbindern zusammengefasst.'
      ),
      soldier(
        'Eine ' +
          CAREER_STARTER_SHIP_CLASS +
          '. Scheiße. Die Dinger wurden doch schon ausgemustert, als ich noch beim Regiment war.'
      ),
      narrate(
        'Die Systemdiagnose läuft an. Neben einer Reihe gelber Warnmeldungen leuchten die Anzeigen für die Arbeitsgeräte grün.'
      ),
      player('Abbaulaser und Bergungsgerät sind betriebsbereit. Bewaffnung Fehlanzeige.'),
      soldier('Zumindest können wir die Teile aufsammeln, die uns unterwegs abfallen.'),
      player('Solange der Antrieb nicht darunter ist.'),
      narrate(
        'Kessler stellt seine Tasche ab. Auf dem Bildschirm des Bordcomputers blinkt eine ungelesene Nachricht.'
      ),
      soldier('Von unserem Wohltäter, nehme ich an.'),
      player('Jetzt kommt die Rechnung.'),
      narrate('Der Bordcomputer wartet auf den Abruf der Nachricht.'),
    ],
  ];
}

function pageIndex(progress: CampaignProgress): number {
  return typeof progress.data.page === 'number' ? progress.data.page : 0;
}

function advance(event: CampaignEvent, ctx: CampaignContext): void {
  if (
    event.type !== 'dialogue.choice' ||
    event.campaignId !== ID ||
    event.locationId !== PRISON ||
    event.choiceId !== 'continue' ||
    ctx.status() !== 'active'
  ) {
    return;
  }
  const index = Number(ctx.get('page') ?? 0);
  if (event.dialogueId !== 'release-' + index) return;
  if (index < 6) {
    ctx.set('page', index + 1);
    return;
  }
  if (
    ctx.applyAction('companion.kessler', { type: 'crew.hire', crewId: kessler.id }) !== 'rejected'
  ) {
    ctx.complete('aboard-message-pending');
  }
}

export const prisonReleaseCampaign: CampaignDefinition = {
  id: ID,
  title: 'Vorzeitige Entlassung',
  version: 1,
  category: 'core',
  defaultEnabled: true,
  onEvent(event, ctx) {
    if (event.type === 'game.initialized' && ctx.start()) {
      ctx.set('captainName', event.captainName);
      ctx.set('portraitId', event.portraitId);
      ctx.set('specialty', event.specialty ?? 'Schiffsdienst');
      ctx.set('page', 0);
      return;
    }
    advance(event, ctx);
  },
  present(progress, at) {
    if (progress.status === 'inactive') return null;
    if (progress.status === 'completed') {
      return {
        chapter: 'AN BORD',
        objective: 'Nachricht im Bordcomputer',
        detail: 'Eine ungelesene Nachricht wartet auf Abruf. Kessler gehört jetzt zur Crew.',
      };
    }
    const index = pageIndex(progress);
    const lines = pages(progress)[index];
    return {
      chapter: index === 6 ? 'AN BORD' : 'DIE ENTLASSUNG',
      objective: 'Finde heraus, wer deine Entlassung veranlasst hat.',
      detail: 'Gefängnisstation',
      targetLocationId: PRISON,
      ...(at === PRISON && lines
        ? {
            dialogue: {
              id: 'release-' + index,
              speaker: '',
              text: '',
              blocking: true,
              lines,
              choices: [{ id: 'continue', label: index === 6 ? 'An Bord bleiben' : 'Weiter' }],
            },
          }
        : {}),
    };
  },
};
