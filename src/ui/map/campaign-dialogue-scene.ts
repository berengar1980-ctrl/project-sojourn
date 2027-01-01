import type { CampaignDialogue, CampaignDialogueLine } from '../../core/campaign-types';

interface DialogueBeat {
  readonly speaker?: string;
  readonly portraitAssetUrl?: string;
  readonly narration: readonly string[];
  readonly speech: readonly string[];
}

/** Keep all authored text in order; one speaker turn per screen, with its preceding narration. */
export function dialogueBeats(dialogue: CampaignDialogue): readonly DialogueBeat[] {
  const lines: readonly CampaignDialogueLine[] = dialogue.lines ?? [
    { speaker: dialogue.speaker, text: dialogue.text },
  ];
  const beats: DialogueBeat[] = [];
  let narration: string[] = [];
  for (const entry of lines) {
    if (!entry.speaker) {
      narration.push(entry.text);
      continue;
    }
    const previous = beats.at(-1);
    if (
      !narration.length &&
      previous?.speaker === entry.speaker &&
      previous.portraitAssetUrl === entry.portraitAssetUrl
    ) {
      beats[beats.length - 1] = { ...previous, speech: [...previous.speech, entry.text] };
    } else {
      beats.push(speakerBeat(entry, narration));
      narration = [];
    }
  }
  if (narration.length || !beats.length) beats.push({ narration, speech: [] });
  return beats;
}

function speakerBeat(entry: CampaignDialogueLine, narration: string[]): DialogueBeat {
  return {
    ...(entry.speaker ? { speaker: entry.speaker } : {}),
    ...(entry.portraitAssetUrl ? { portraitAssetUrl: entry.portraitAssetUrl } : {}),
    narration,
    speech: [entry.text],
  };
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function control(label: string, className: string, click: () => void): HTMLButtonElement {
  const button = element('button', className, label);
  button.type = 'button';
  button.addEventListener('click', click);
  return button;
}

function renderBeat(body: HTMLElement, beat: DialogueBeat): void {
  body.className = 'campaign-dialogue__body' + (beat.portraitAssetUrl ? ' has-portrait' : '');
  const text = element('div', 'campaign-dialogue__text');
  for (const narration of beat.narration) {
    text.append(element('p', 'campaign-dialogue__narration', narration));
  }
  if (beat.speaker) {
    text.append(element('h3', 'campaign-dialogue__speaker', beat.speaker));
    for (const speech of beat.speech) {
      text.append(element('p', 'campaign-dialogue__speech', '»' + speech + '«'));
    }
  }
  body.replaceChildren();
  if (beat.portraitAssetUrl) {
    const portrait = element('img', 'campaign-dialogue__portrait');
    portrait.src = beat.portraitAssetUrl;
    portrait.alt = beat.speaker ?? '';
    body.append(portrait);
  }
  body.append(text);
}

/** Page position is presentation-only; only authored choices advance the campaign. */
export function mountDialogueScene(
  dialog: HTMLDialogElement,
  title: string,
  chapter: string,
  dialogue: CampaignDialogue,
  choose: (choiceId: string) => void
): void {
  const beats = dialogueBeats(dialogue);
  let index = 0;
  const header = element('header', 'campaign-dialogue__header');
  const heading = element('h2', 'campaign-dialogue__title', title);
  heading.id = 'campaign-dialogue-title';
  header.append(element('p', 'campaign-dialogue__chapter', chapter), heading);
  const body = element('section', 'campaign-dialogue__body');
  body.setAttribute('aria-live', 'polite');
  const footer = element('footer', 'campaign-dialogue__footer');
  const progress = element('span', 'campaign-dialogue__progress');
  const actions = element('div', 'campaign-dialogue__actions');
  const back = control('Zurück', 'campaign-dialogue__back', () => {
    if (index > 0) {
      index--;
      render();
    }
  });
  footer.append(back, progress, actions);
  dialog.replaceChildren(header, body, footer);
  dialog.setAttribute('aria-labelledby', heading.id);

  function render(): void {
    renderBeat(body, beats[index]!);
    back.disabled = index === 0;
    progress.textContent = index + 1 + ' / ' + beats.length;
    actions.replaceChildren();
    if (index < beats.length - 1) {
      actions.append(
        control('Weiter', 'campaign-dialogue__next', () => {
          index++;
          render();
        })
      );
    } else {
      for (const choice of dialogue.choices) {
        const option = control(choice.label, 'campaign-dialogue__next', () => {
          for (const item of actions.querySelectorAll('button')) item.disabled = true;
          try {
            choose(choice.id);
          } finally {
            // A rejected campaign action may leave the current scene open; allow a retry.
            queueMicrotask(() => {
              if (dialog.open && actions.isConnected) {
                for (const item of actions.querySelectorAll('button')) item.disabled = false;
              }
            });
          }
        });
        actions.append(option);
      }
    }
    actions.querySelector('button')?.focus({ preventScroll: true });
    body.scrollTop = 0;
    dialog.scrollTop = 0;
  }
  render();
  if (!dialog.open) dialog.showModal();
  // Native dialog autofocus can scroll a long scene; keep the first text visible.
  actions.querySelector('button')?.focus({ preventScroll: true });
  body.scrollTop = 0;
  dialog.scrollTop = 0;
}
