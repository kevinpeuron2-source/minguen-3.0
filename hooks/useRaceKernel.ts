import { useState, useEffect, useMemo, useCallback } from 'react';
import { collection, onSnapshot, query, orderBy, writeBatch, doc } from 'firebase/firestore';
import { db } from '../firebase';
import { Race, Participant, Passage, RenderReadyResult, RaceStats, ParticipantStatus, SegmentStats } from '../types';
import { computeRaceResults } from '../utils/raceLogic';

export const useRaceKernel = (selectedRaceId: string) => {
  const [races, setRaces] = useState<Race[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [passages, setPassages] = useState<Passage[]>([]);
  const [isSyncing, setIsSyncing] = useState(true);

  useEffect(() => {
    const unsubRaces = onSnapshot(collection(db, 'races'), (snap) => {
      setRaces(snap.docs.map(d => ({ id: d.id, ...d.data() } as Race)));
    });

    const unsubParts = onSnapshot(collection(db, 'participants'), (snap) => {
      setParticipants(snap.docs.map(d => ({ id: d.id, ...d.data() } as Participant)));
    });

    const qPassages = query(collection(db, 'passages'), orderBy('timestamp', 'asc'));
    const unsubPassages = onSnapshot(qPassages, (snap) => {
      setPassages(snap.docs.map(d => ({ id: d.id, ...d.data() } as Passage)));
      setIsSyncing(false);
    });

    return () => {
      unsubRaces();
      unsubParts();
      unsubPassages();
    };
  }, []);

  const kernelResults = useMemo<RenderReadyResult[]>(() => {
    const activeRace = races.find(r => r.id === selectedRaceId);
    if (!activeRace) return [];
    return computeRaceResults(activeRace, participants, passages);
  }, [races, participants, passages, selectedRaceId]);

  const stats = useMemo<RaceStats>(() => {
    return {
      totalEngaged: kernelResults.length,
      finishedCount: kernelResults.filter(r => r.status === ParticipantStatus.FINISHED).length,
      dnfCount: kernelResults.filter(r => r.status === ParticipantStatus.DNF).length,
      onTrackCount: kernelResults.filter(r => r.status === ParticipantStatus.STARTED).length,
    };
  }, [kernelResults]);

  const refreshRanking = useCallback(async () => {
    if (kernelResults.length === 0) return;
    
    const batch = writeBatch(db);
    kernelResults.forEach(r => {
      const ref = doc(db, 'participants', r.id);
      batch.update(ref, {
        rank: r.rank,
        rankCategory: r.rankCategory,
        rankGender: r.rankGender
      });
    });

    try {
      await batch.commit();
      console.log('Rangs recalculés et mis à jour dans Firebase');
    } catch (error) {
      console.error('Erreur lors de la mise à jour des rangs:', error);
    }
  }, [kernelResults]);

  return { kernelResults, stats, races, participants, passages, isSyncing, refreshRanking };
};