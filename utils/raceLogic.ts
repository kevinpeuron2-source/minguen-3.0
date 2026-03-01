import { Race, Participant, Passage, RenderReadyResult, SegmentStats, ParticipantStatus } from '../types';
import { formatMsToDisplay, calculateSpeed } from './formatters';

export const computeRaceResults = (
  activeRace: Race,
  participants: Participant[],
  passages: Passage[]
): RenderReadyResult[] => {
  if (!activeRace) return [];

  const mandatoryCps = activeRace.checkpoints.filter(cp => cp.isMandatory);
  const mandatoryIds = new Set(mandatoryCps.map(cp => cp.id));
  mandatoryIds.add('finish');
  const totalMandatory = mandatoryIds.size;

  const checkpointsOrdered = [...activeRace.checkpoints].sort((a, b) => a.distance - b.distance);
  const pointsSequence = [
    { id: 'start', name: 'Départ', distance: 0 },
    ...checkpointsOrdered,
    { id: 'finish', name: 'Arrivée', distance: activeRace.distance }
  ];

  const segmentNames = activeRace.segmentNames || pointsSequence.slice(1).map((p, i) => `${pointsSequence[i].name} → ${p.name}`);

  const baseResults: RenderReadyResult[] = participants
    .filter(p => p.raceId === activeRace.id)
    .map(p => {
      const pPassages = passages
        .filter(pas => pas.participantId === p.id)
        .sort((a, b) => a.timestamp - b.timestamp);
      
      const lastPassage = pPassages[pPassages.length - 1];
      const isFinished = pPassages.some(pas => pas.checkpointId === 'finish');
      const passedMandatory = pPassages.filter(pas => mandatoryIds.has(pas.checkpointId)).length;
      const progress = isFinished ? 100 : (passedMandatory / totalMandatory) * 100;
      
      const netTimeMs = lastPassage?.netTime || 0;
      const lastTimestamp = lastPassage?.timestamp || 0;

      const segmentTimes: Record<string, string> = {};
      const splits: SegmentStats[] = [];
      let lastPointTime = p.startTime || activeRace.startTime || 0;
      let lastPointDist = 0;

      pointsSequence.forEach((point, idx) => {
        if (idx === 0) return;
        
        const passageAtPoint = pPassages.find(pas => pas.checkpointId === point.id);
        const label = segmentNames[idx - 1] || `${pointsSequence[idx-1].name} → ${point.name}`;

        if (passageAtPoint) {
          const currentAbsTime = passageAtPoint.timestamp;
          const segmentDuration = currentAbsTime - lastPointTime;
          const segmentDist = point.distance - lastPointDist;
          
          segmentTimes[label] = formatMsToDisplay(segmentDuration).split('.')[0];
          splits.push({
            label,
            duration: formatMsToDisplay(segmentDuration).split('.')[0],
            speed: calculateSpeed(segmentDist, segmentDuration),
            rankOnSegment: 0 // Will be computed after mapping all
          });
          lastPointTime = currentAbsTime;
          lastPointDist = point.distance;
        } else {
          segmentTimes[label] = "--:--:--";
        }
      });

      return {
        id: p.id,
        bib: p.bib,
        fullName: `${p.lastName.toUpperCase()} ${p.firstName}`,
        firstName: p.firstName,
        lastName: p.lastName,
        category: p.category,
        gender: p.gender,
        club: p.club || "Individuel",
        city: p.city || "N/A",
        status: p.status,
        progress: Math.round(progress),
        rank: 0,
        rankGender: 0,
        rankCategory: 0,
        netTimeMs,
        displayTime: formatMsToDisplay(netTimeMs),
        displaySpeed: calculateSpeed(activeRace.distance, netTimeMs),
        lastCheckpointName: lastPassage?.checkpointName || "Départ",
        passedCheckpointsCount: passedMandatory,
        lastTimestamp,
        segmentTimes,
        splits,
        birthYear: p.birthYear,
        license: p.license,
        isManualRank: p.isManualRank,
        manualRank: p.manualRank,
        isRankLocked: p.isRankLocked
      } as RenderReadyResult;
    });

  // Tri et Rangs avec logique d'override manuel (Verrouillage & Cascade)
  const lockedResults = baseResults.filter(r => r.isRankLocked && r.manualRank !== undefined);
  const unlockedResults = baseResults.filter(r => !r.isRankLocked || r.manualRank === undefined);

  // Tri des automatiques (et non verrouillés) par performance
  unlockedResults.sort((a, b) => {
    if (a.passedCheckpointsCount !== b.passedCheckpointsCount) {
      return b.passedCheckpointsCount - a.passedCheckpointsCount;
    }
    if (a.netTimeMs > 0 && b.netTimeMs > 0) {
      return a.netTimeMs - b.netTimeMs;
    }
    // Fallback timestamp
    if (a.lastTimestamp > 0 && b.lastTimestamp > 0) {
        return a.lastTimestamp - b.lastTimestamp;
    }
    return 0;
  });

  // Tri des verrouillés par rang souhaité
  lockedResults.sort((a, b) => (a.manualRank || 0) - (b.manualRank || 0));

  // Fusion : on insère les verrouillés à leur position souhaitée (Cascade)
  const finalResults = [...unlockedResults];

  lockedResults.forEach(m => {
    let targetIndex = (m.manualRank || 1) - 1;
    if (targetIndex < 0) targetIndex = 0;
    // Si l'index est plus grand que la taille actuelle, on met à la fin
    if (targetIndex > finalResults.length) targetIndex = finalResults.length;
    
    finalResults.splice(targetIndex, 0, m);
  });

  const sorted = finalResults.map((item, index) => ({ ...item, rank: index + 1 }));

  // Rangs par Sexe
  ['M', 'F'].forEach(g => {
    let gRank = 1;
    sorted.forEach(item => { if (item.gender === g) item.rankGender = gRank++; });
  });

  // Rangs par Catégorie
  const cats = Array.from(new Set(sorted.map(s => s.category)));
  cats.forEach(c => {
    let cRank = 1;
    sorted.forEach(item => { if (item.category === c) item.rankCategory = cRank++; });
  });

  // Calcul des rangs par segment
  segmentNames.forEach((name) => {
      const finishersOfSegment = sorted
          .filter(r => r.segmentTimes[name] && r.segmentTimes[name] !== "--:--:--")
          .sort((a, b) => {
              const parse = (s: string) => {
                  const [h, m, s_] = s.split(':').map(Number);
                  return h * 3600 + m * 60 + s_;
              };
              return parse(a.segmentTimes[name]) - parse(b.segmentTimes[name]);
          });
      
      finishersOfSegment.forEach((r, idx) => {
          const split = r.splits.find(s => s.label === name);
          if (split) split.rankOnSegment = idx + 1;
      });
  });

  return sorted;
};
