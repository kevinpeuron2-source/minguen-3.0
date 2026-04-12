import React, { useState, useEffect, useMemo } from 'react';
import { Participant, Race, Passage, RenderReadyResult, SegmentStats, ParticipantStatus } from '../types';
import { formatMsToDisplay, calculateSpeed } from '../utils/formatters';
import { computeRaceResults } from '../utils/raceLogic';
import { X, Save, Clock, Activity, MapPin, Trophy, Timer, Lock, Unlock } from 'lucide-react';

interface ParticipantEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  participant: Participant;
  races: Race[];
  passages: Passage[];
  allParticipants: Participant[];
  onSave: (updatedParticipant: Participant, newFinishTime?: number) => Promise<void>;
}

import { deleteField } from 'firebase/firestore';

export const ParticipantEditModal: React.FC<ParticipantEditModalProps> = ({
  isOpen,
  onClose,
  participant,
  races,
  passages,
  allParticipants,
  onSave
}) => {
  const [formData, setFormData] = useState<Participant>({ ...participant });
  const [manualTimeStr, setManualTimeStr] = useState('');
  const [manualRankStr, setManualRankStr] = useState('');
  const [isRankLocked, setIsRankLocked] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Find the race for this participant
  const race = useMemo(() => races.find(r => r.id === formData.raceId), [races, formData.raceId]);

  // Compute results for this participant to get stats
  const computedResult = useMemo(() => {
    if (!race) return null;
    // We need to compute results for ALL participants in this race to get the correct rank
    const raceParticipants = allParticipants.filter(p => p.raceId === race.id);
    const racePassages = passages.filter(p => raceParticipants.some(rp => rp.id === p.participantId));
    
    const results = computeRaceResults(race, raceParticipants, racePassages);
    return results.find(r => r.id === formData.id);
  }, [race, allParticipants, passages, formData.id]);

  // Initialize manual time and rank from computed result or existing data
  useEffect(() => {
    if (computedResult) {
      setManualTimeStr(formatMsToDisplay(computedResult.netTimeMs));
      // If manual rank exists, use it. Otherwise use computed rank.
      setManualRankStr(formData.isManualRank && formData.manualRank ? formData.manualRank.toString() : computedResult.rank.toString());
      setIsRankLocked(!!formData.isRankLocked);
    } else {
      setManualTimeStr('');
      setManualRankStr('');
      setIsRankLocked(false);
    }
  }, [computedResult, formData.isManualRank, formData.manualRank, formData.isRankLocked]);

  // Calculate dynamic stats based on manualTimeStr
  const dynamicStats = useMemo(() => {
    if (!race) return { speed: '0.00', pace: '00:00' };
    
    // Parse manual time string HH:MM:SS.ms
    const parseTime = (str: string) => {
      const parts = str.split(/[:.]/);
      if (parts.length < 3) return 0;
      const h = parseInt(parts[0]) || 0;
      const m = parseInt(parts[1]) || 0;
      const s = parseInt(parts[2]) || 0;
      const ms = parseInt(parts[3]) || 0;
      return (h * 3600000) + (m * 60000) + (s * 1000) + (ms * 10); // Assuming 2 digits for ms in input
    };

    const timeMs = parseTime(manualTimeStr);
    const speed = calculateSpeed(race.distance, timeMs);
    
    // Calculate Pace (min/km)
    let pace = "00:00";
    if (timeMs > 0 && race.distance > 0) {
      const totalMinutes = (timeMs / 60000);
      const paceDecimal = totalMinutes / race.distance;
      const paceMin = Math.floor(paceDecimal);
      const paceSec = Math.round((paceDecimal - paceMin) * 60);
      pace = `${paceMin.toString().padStart(2, '0')}:${paceSec.toString().padStart(2, '0')}`;
    }

    return { speed, pace, timeMs };
  }, [manualTimeStr, race]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const newRank = parseInt(manualRankStr);
      const hasValidNewRank = !isNaN(newRank);
      const isRankChanged = hasValidNewRank && newRank !== computedResult?.rank;
      
      let finalIsManualRank = formData.isManualRank;
      let finalManualRank: any = formData.manualRank;

      if (hasValidNewRank) {
        finalIsManualRank = true;
        finalManualRank = newRank;
      } else if (manualRankStr.trim() === '') {
        // User cleared the input
        finalIsManualRank = false;
        finalManualRank = deleteField();
      }

      if (isRankLocked) {
        finalIsManualRank = true;
        if (!hasValidNewRank) {
           finalManualRank = computedResult?.rank || deleteField();
        }
      }

      const updatedPart: any = {
        ...formData,
        isManualRank: finalIsManualRank,
        manualRank: finalManualRank,
        isRankLocked: isRankLocked
      };

      await onSave(updatedPart, dynamicStats.timeMs > 0 ? dynamicStats.timeMs : undefined);
      onClose();
    } catch (error) {
      console.error(error);
      alert("Erreur lors de l'enregistrement");
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md z-[200] flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-[2rem] w-full max-w-5xl shadow-2xl flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="p-8 border-b border-slate-100 flex justify-between items-center bg-slate-50 rounded-t-[2rem]">
          <div>
            <h2 className="text-3xl font-black text-slate-900 uppercase tracking-tight">Édition Participant</h2>
            <p className="text-slate-500 font-bold text-xs uppercase mt-1">
              {formData.firstName} {formData.lastName} — Dossard #{formData.bib}
            </p>
          </div>
          <button onClick={onClose} className="p-3 bg-white hover:bg-slate-200 rounded-full transition-colors">
            <X size={24} className="text-slate-400" />
          </button>
        </div>

        {/* Body - Scrollable */}
        <div className="flex-1 overflow-y-auto p-8 space-y-8">
          
          {/* 1-11: Bloc Officiel */}
          <section className="space-y-6">
            <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
              <Trophy size={14} /> 01-11. Données Officielles
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Rank - Editable */}
              <div className={`space-y-2 p-4 rounded-xl border ${formData.isManualRank || isRankLocked ? 'bg-orange-50 border-orange-200' : 'bg-slate-50 border-slate-100'}`}>
                <div className="flex justify-between items-center">
                  <label className={`text-[10px] font-black uppercase ${formData.isManualRank || isRankLocked ? 'text-orange-500' : 'text-slate-400'}`}>Rang Scratch</label>
                  <div className="flex items-center gap-2">
                    {formData.isManualRank && !isRankLocked && (
                      <button 
                        onClick={() => {
                          setFormData({ ...formData, isManualRank: false, manualRank: undefined });
                          setManualRankStr(computedResult?.rank.toString() || '');
                          setIsRankLocked(false);
                        }}
                        className="text-[10px] font-bold text-orange-600 underline"
                      >
                        Réinitialiser
                      </button>
                    )}
                    <button 
                      onClick={() => setIsRankLocked(!isRankLocked)}
                      className={`p-1.5 rounded-full transition-colors ${isRankLocked ? 'bg-red-100 text-red-600' : 'bg-slate-200 text-slate-400 hover:bg-slate-300'}`}
                      title={isRankLocked ? "Rang verrouillé (Prioritaire)" : "Verrouiller ce rang"}
                    >
                      {isRankLocked ? <Lock size={14} /> : <Unlock size={14} />}
                    </button>
                  </div>
                </div>
                <input 
                  type="number" 
                  className={`w-full bg-transparent border-none p-0 font-black text-3xl outline-none focus:ring-0 ${isRankLocked ? 'text-red-600' : formData.isManualRank ? 'text-orange-600' : 'text-slate-900'}`}
                  value={manualRankStr}
                  onChange={e => {
                    setManualRankStr(e.target.value);
                    setFormData({ ...formData, isManualRank: true });
                    setIsRankLocked(true); // Auto-lock on edit
                  }}
                />
                {isRankLocked ? (
                   <span className="text-[10px] font-bold text-red-500 flex items-center gap-1">🔒 Rang Verrouillé</span>
                ) : formData.isManualRank && (
                   <span className="text-[10px] font-bold text-orange-500 flex items-center gap-1">✋ Modifié manuellement</span>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase text-slate-400">Dossard</label>
                <input 
                  type="text" 
                  className="w-full bg-slate-50 border-2 border-slate-100 rounded-xl p-4 font-black text-xl outline-none focus:border-blue-500"
                  value={formData.bib}
                  onChange={e => setFormData({...formData, bib: e.target.value})}
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase text-slate-400">Nom</label>
                <input 
                  type="text" 
                  className="w-full bg-slate-50 border-2 border-slate-100 rounded-xl p-4 font-black outline-none focus:border-blue-500 uppercase"
                  value={formData.lastName}
                  onChange={e => setFormData({...formData, lastName: e.target.value.toUpperCase()})}
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase text-slate-400">Prénom</label>
                <input 
                  type="text" 
                  className="w-full bg-slate-50 border-2 border-slate-100 rounded-xl p-4 font-black outline-none focus:border-blue-500"
                  value={formData.firstName}
                  onChange={e => setFormData({...formData, firstName: e.target.value})}
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase text-slate-400">Catégorie</label>
                <input 
                  type="text" 
                  className="w-full bg-slate-50 border-2 border-slate-100 rounded-xl p-4 font-black outline-none focus:border-blue-500 uppercase"
                  value={formData.category}
                  onChange={e => setFormData({...formData, category: e.target.value.toUpperCase()})}
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase text-slate-400">Sexe</label>
                <select 
                  className="w-full bg-slate-50 border-2 border-slate-100 rounded-xl p-4 font-black outline-none focus:border-blue-500"
                  value={formData.gender}
                  onChange={e => setFormData({...formData, gender: e.target.value})}
                >
                  <option value="M">Homme</option>
                  <option value="F">Femme</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase text-slate-400">Club</label>
                <input 
                  type="text" 
                  className="w-full bg-slate-50 border-2 border-slate-100 rounded-xl p-4 font-black outline-none focus:border-blue-500"
                  value={formData.club || ''}
                  onChange={e => setFormData({...formData, club: e.target.value})}
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase text-slate-400">Ville</label>
                <input 
                  type="text" 
                  className="w-full bg-slate-50 border-2 border-slate-100 rounded-xl p-4 font-black outline-none focus:border-blue-500"
                  value={formData.city || ''}
                  onChange={e => setFormData({...formData, city: e.target.value})}
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase text-slate-400">Épreuve</label>
                <select 
                  className="w-full bg-slate-50 border-2 border-slate-100 rounded-xl p-4 font-black outline-none focus:border-blue-500"
                  value={formData.raceId}
                  onChange={e => setFormData({...formData, raceId: e.target.value})}
                >
                  {races.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase text-slate-400">Statut</label>
                <select 
                  className="w-full bg-slate-50 border-2 border-slate-100 rounded-xl p-4 font-black outline-none focus:border-blue-500"
                  value={formData.status}
                  onChange={e => setFormData({...formData, status: e.target.value as ParticipantStatus})}
                >
                  <option value={ParticipantStatus.REGISTERED}>Inscrit</option>
                  <option value={ParticipantStatus.STARTED}>En course</option>
                  <option value={ParticipantStatus.FINISHED}>Terminé</option>
                  <option value={ParticipantStatus.DNF}>Abandon</option>
                </select>
              </div>
              {/* Official Time - Editable */}
              <div className="space-y-2 bg-indigo-50 p-4 rounded-xl border border-indigo-100">
                <label className="text-[10px] font-black uppercase text-indigo-400 flex items-center gap-2">
                  <Clock size={12} /> Temps Officiel
                </label>
                <input 
                  type="text" 
                  className="w-full bg-white border-2 border-indigo-100 rounded-xl p-4 font-black text-2xl text-indigo-600 outline-none focus:border-indigo-500 text-right mono"
                  value={manualTimeStr}
                  onChange={e => setManualTimeStr(e.target.value)}
                  placeholder="00:00:00.00"
                />
              </div>
            </div>
          </section>

          {/* 12-13: Vitesse & Allure */}
          <section className="space-y-6">
            <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
              <Activity size={14} /> 12-13. Performance (Calculé)
            </h3>
            <div className="grid grid-cols-2 gap-6">
              <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 flex flex-col items-center justify-center">
                <span className="text-[10px] font-black uppercase text-slate-400 mb-2">12. Vitesse Moyenne</span>
                <div className="text-4xl font-black text-slate-900 flex items-baseline gap-2">
                  {dynamicStats.speed} <span className="text-sm text-slate-400">km/h</span>
                </div>
              </div>
              <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 flex flex-col items-center justify-center">
                <span className="text-[10px] font-black uppercase text-slate-400 mb-2">13. Allure Moyenne</span>
                <div className="text-4xl font-black text-slate-900 flex items-baseline gap-2">
                  {dynamicStats.pace} <span className="text-sm text-slate-400">min/km</span>
                </div>
              </div>
            </div>
          </section>

          {/* 14+: Tronçons */}
          <section className="space-y-6">
            <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
              <MapPin size={14} /> 14+. Tronçons & Intermédiaires
            </h3>
            
            {computedResult?.splits && computedResult.splits.length > 0 ? (
              <div className="space-y-4">
                {computedResult.splits.map((split, idx) => (
                  <div key={idx} className="bg-white border-2 border-slate-100 rounded-2xl p-6 flex flex-col md:flex-row justify-between items-center gap-4 hover:border-slate-200 transition-colors">
                    <div className="flex items-center gap-4 w-full md:w-auto">
                      <div className="bg-slate-100 text-slate-500 w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm">
                        {idx + 14}
                      </div>
                      <div>
                        <h4 className="font-black text-slate-900 uppercase">{split.label}</h4>
                        <p className="text-xs font-bold text-slate-400 uppercase">Segment</p>
                      </div>
                    </div>

                    <div className="flex gap-8 w-full md:w-auto justify-between md:justify-end">
                      <div className="text-right">
                        <p className="text-[10px] font-black uppercase text-slate-400">Temps</p>
                        <p className="font-black text-xl text-slate-900 mono">{split.duration}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] font-black uppercase text-slate-400">Vitesse</p>
                        <p className="font-black text-xl text-slate-900 mono">{split.speed} <span className="text-xs">km/h</span></p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] font-black uppercase text-slate-400">Rang</p>
                        <div className="flex items-center gap-1 justify-end">
                          <span className="font-black text-xl text-indigo-600">#{split.rankOnSegment}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-slate-50 rounded-2xl p-8 text-center border border-slate-100 border-dashed">
                <p className="text-slate-400 font-bold text-sm">Aucune donnée de tronçon disponible pour ce participant.</p>
              </div>
            )}
          </section>

        </div>

        {/* Footer */}
        <div className="p-8 border-t border-slate-100 bg-slate-50 rounded-b-[2rem] flex justify-end gap-4">
          <button 
            onClick={onClose}
            className="px-8 py-4 font-black text-slate-400 hover:bg-slate-200 rounded-xl transition-colors"
          >
            Annuler
          </button>
          <button 
            onClick={handleSave}
            disabled={isSaving}
            className="bg-indigo-600 text-white px-10 py-4 rounded-xl font-black shadow-xl shadow-indigo-200 hover:bg-indigo-700 transition-all active:scale-95 flex items-center gap-3 disabled:opacity-50"
          >
            {isSaving ? <Activity className="animate-spin" /> : <><Save size={20} /> Enregistrer Modifications</>}
          </button>
        </div>

      </div>
    </div>
  );
};
