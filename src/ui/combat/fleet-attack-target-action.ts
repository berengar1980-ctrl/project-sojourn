export function placeAttackTargetButton(
  button: HTMLButtonElement,
  selectionCard: HTMLElement,
  combatTactics: HTMLElement,
  inCombat: boolean,
  targetSelected: boolean
): void {
  const parent = inCombat ? combatTactics : selectionCard;
  if (button.parentElement !== parent) {
    if (inCombat) parent.insertBefore(button, parent.firstChild);
    else parent.append(button);
  }
  button.hidden = !targetSelected;
  button.disabled = !targetSelected;
}

export function bindAttackSelectedShip(
  button: HTMLButtonElement,
  selectedTargetId: () => string | null,
  onAttack: (targetId: string) => void
): void {
  button.addEventListener('click', () => {
    const targetId = selectedTargetId();
    if (targetId) onAttack(targetId);
  });
}
