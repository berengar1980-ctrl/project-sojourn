import type { CampaignDialogue, CampaignJournalEntry } from '../../core/campaign-types';

export interface CampaignJournalActions {
  readonly selectLocation: (id: string) => void;
  readonly choose: (campaignId: string, dialogueId: string, choiceId: string) => void;
}

function line(text: string, className: string): HTMLElement {
  const element = document.createElement('p');
  element.className = className;
  element.textContent = text;
  return element;
}

function button(text: string, onClick: () => void): HTMLButtonElement {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = 'star-map-directory__item';
  element.textContent = text;
  element.addEventListener('click', onClick);
  return element;
}

/** Shared portrait dialogue renderer for the journal and opening scene. */
function appendDialogue(
  container: HTMLElement,
  dialogue: CampaignDialogue,
  choose: (choiceId: string) => void
): void {
  if (dialogue.lines) {
    for (const entry of dialogue.lines) {
      if (!entry.speaker) {
        const narration = line(entry.text, 'campaign-journal__detail');
        narration.style.cssText = 'font-style:italic;color:#a8b5bd;margin:14px 0';
        container.append(narration);
        continue;
      }
      const row = document.createElement('div');
      row.style.cssText =
        'display:flex;gap:14px;align-items:flex-start;margin:14px 0;padding:10px;background:#14202a;border:1px solid #344650';
      if (entry.portraitAssetUrl) {
        const portrait = document.createElement('img');
        portrait.src = entry.portraitAssetUrl;
        portrait.alt = entry.speaker;
        portrait.style.cssText = 'width:76px;height:90px;object-fit:cover;flex-shrink:0';
        row.append(portrait);
      }
      const copy = document.createElement('div');
      copy.append(
        line(entry.speaker.toUpperCase(), 'star-map-directory__group'),
        line('»' + entry.text + '«', 'campaign-journal__detail')
      );
      row.append(copy);
      container.append(row);
    }
  } else {
    container.append(
      line(dialogue.speaker.toUpperCase(), 'star-map-directory__group'),
      line(dialogue.text, 'campaign-journal__detail')
    );
  }
  for (const option of dialogue.choices) {
    container.append(button(option.label, () => choose(option.id)));
  }
}

export function bindBlockingCampaignDialogue(
  root: HTMLElement,
  entries: () => readonly CampaignJournalEntry[],
  choose: CampaignJournalActions['choose']
): () => void {
  const dialog = document.createElement('dialog');
  dialog.className = 'campaign-dialogue';
  dialog.style.cssText =
    'width:min(720px,92vw);max-height:86vh;overflow:auto;background:#0d151c;color:#e3e7e9;border:1px solid #9a8059;padding:24px;box-shadow:0 0 0 100vmax #05080cbb';
  dialog.addEventListener('cancel', (event) => event.preventDefault());
  root.append(dialog);
  let current = '';
  return () => {
    const entry = entries().find((item) => item.status === 'active' && item.dialogue?.blocking);
    const dialogue = entry?.dialogue;
    if (!entry || !dialogue) {
      if (dialog.open) dialog.close();
      current = '';
      return;
    }
    const key = entry.id + ':' + dialogue.id;
    if (key === current) return;
    current = key;
    const heading = document.createElement('h2');
    heading.textContent = entry.title;
    dialog.replaceChildren(heading, line(entry.chapter, 'star-map-directory__group'));
    appendDialogue(dialog, dialogue, (choiceId) => choose(entry.id, dialogue.id, choiceId));
    dialog.scrollTop = 0;
    if (!dialog.open) dialog.showModal();
  };
}

/** Mission UI is a pure view of campaign-owned progress; no DOM-derived state. */
export function renderCampaignJournal(
  container: HTMLElement,
  entries: readonly CampaignJournalEntry[],
  currentLocationId: string | null,
  actions: CampaignJournalActions
): void {
  container.replaceChildren(line('KAMPAGNEN // ' + entries.length, 'star-map-directory__summary'));
  if (!entries.length) {
    container.append(line('Keine Kampagnen aktiv.', 'star-map-directory__empty'));
    return;
  }
  for (const entry of entries) {
    const article = document.createElement('article');
    article.className = 'campaign-journal__entry';
    const heading = document.createElement('strong');
    heading.textContent = entry.title;
    article.append(
      heading,
      line(entry.chapter + ' · ' + entry.status.toUpperCase(), 'star-map-directory__group'),
      line(entry.objective, 'campaign-journal__objective'),
      line(entry.detail, 'campaign-journal__detail')
    );
    if (
      entry.status === 'active' &&
      entry.targetLocationId &&
      entry.targetLocationId !== currentLocationId
    ) {
      article.append(
        button('ZIEL AUF STERNKARTE WÄHLEN', () => actions.selectLocation(entry.targetLocationId!))
      );
    }
    if (entry.status === 'active' && entry.dialogue) {
      const dialogue = entry.dialogue;
      appendDialogue(article, dialogue, (choiceId) =>
        actions.choose(entry.id, dialogue.id, choiceId)
      );
    }
    container.append(article);
  }
}
