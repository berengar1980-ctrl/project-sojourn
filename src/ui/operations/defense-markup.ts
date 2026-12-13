import type { PatrolCareerService } from '../../systems/operations/patrol-career-service';
interface DefenseModel {
  defense?: ReturnType<PatrolCareerService['offers']>[number] | undefined;
  patrol: ReturnType<PatrolCareerService['snapshot']>;
  names: Record<string, string>;
  port: boolean;
}
type DefenseButton = (
  action: 'defense-accept' | 'defense-cancel' | 'navigate',
  text: string,
  value?: string,
  disabled?: boolean
) => string;
export function defenseMarkup(
  m: DefenseModel,
  escape: (s: string) => string,
  button: DefenseButton,
  money: (n: number) => string
) {
  const job = m.patrol.assignments.find((a) => a.kind === 'military' && a.status === 'active');
  if (job)
    return (
      '<h4>Sektorverteidigung</h4>' +
      (job.defeatedPirateId
        ? 'Orbit von ' +
          escape(m.names[job.targetId] ?? job.targetId) +
          ' sichern · ' +
          Math.floor(job.clearSeconds) +
          ' / 12 s' +
          button('navigate', 'Ziel auswählen', job.targetId)
        : 'Einen Piraten mit der Patrouille besiegen · Freie Piratenjagd oder Intervention') +
      button('defense-cancel', 'Einsatz abbrechen', job.id)
    );
  if (
    !m.defense ||
    m.patrol.assignments.some((a) => a.status === 'active' || a.status === 'completed')
  )
    return '';
  return (
    '<h4>Sektorverteidigung · ' +
    escape(m.defense.name) +
    '</h4><p>Erst einen Piraten besiegen, dann 12 s im piratenfreien Zielorbit bleiben. Im zivilen Hafen abrechnen. Frist 14 Tage · ' +
    money(m.defense.reward) +
    '</p>' +
    button(
      'defense-accept',
      'Verteidigung übernehmen',
      m.defense.targetId,
      !m.port || !m.patrol.mandate
    )
  );
}
