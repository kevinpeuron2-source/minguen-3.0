import React, { useState, useMemo, useEffect } from 'react';
import { useRaceKernel } from '../hooks/useRaceKernel';
import { DEFAULT_EXPORT_SETTINGS, generateResultsCSV, generateResultsExcel } from '../services/exportEngine';
import { db } from '../firebase';
import { collection, doc, writeBatch, getDocs, query, where, onSnapshot, setDoc } from 'firebase/firestore';
import { 
  Trophy, 
  FileSpreadsheet, 
  Filter, 
  ChevronDown, 
  ChevronUp, 
  Medal, 
  Settings2, 
  Check,
  TrendingUp,
  Wind,
  GitCompare,
  X,
  RotateCw,
  Info,
  RefreshCw,
  RefreshCcw,
  Edit2,
  Lock,
  AlertTriangle
} from 'lucide-react';
import { RenderReadyResult, ParticipantStatus, Passage, Participant, ExportSettings } from '../types';
import { useDatabase } from '../context/DatabaseContext';
import { ParticipantEditModal } from '../components/ParticipantEditModal';
import { ExportConfigModal } from '../components/ExportConfigModal';

const ResultsView: React.FC = () => {
  const { isAdmin } = useDatabase();
  const [selectedRaceId, setSelectedRaceId] = useState('');
  const [expandedBibs, setExpandedBibs] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<'all' | 'category' | 'podium'>('all');
  const [selectedCat, setSelectedCat] = useState('all');

  // States pour l'ajustement Admin
  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [adjustingRunner, setAdjustingRunner] = useState<RenderReadyResult | null>(null);
  const [refBib, setRefBib] = useState('');
  const [isAdjusting, setIsAdjusting] = useState(false);

  // States pour l'édition complète (Modal)
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingParticipant, setEditingParticipant] = useState<Participant | null>(null);

  // States pour le paramétrage de l'export (Klikego / personnalisé)
  const [showExportConfigModal, setShowExportConfigModal] = useState(false);
  const [exportSettings, setExportSettings] = useState<ExportSettings>(DEFAULT_EXPORT_SETTINGS);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'settings', 'global'), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        if (data?.exportSettings?.columns?.length) {
          setExportSettings(data.exportSettings as ExportSettings);
        }
      }
    });
    return () => unsub();
  }, []);

  const handleSaveExportSettings = async (newSettings: ExportSettings) => {
    await setDoc(doc(db, 'settings', 'global'), { exportSettings: newSettings }, { merge: true });
    setExportSettings(newSettings);
  };

  const [visibleCols, setVisibleCols] = useState({
    rank: true,
    rankGender: true,
    rankCategory: true,
    bib: true,
    name: true,
    category: true,
    gender: true,
    club: true,
    city: true,
    time: true,
    speed: true,
    segments: false
  });

  const { kernelResults, races, refreshRanking, passages, participants } = useRaceKernel(selectedRaceId);

  // Conflict Detection
  const rankConflicts = useMemo(() => {
    const locked = kernelResults.filter(r => r.isRankLocked && r.manualRank !== undefined);
    const ranks = locked.map(r => r.manualRank);
    const duplicates = ranks.filter((item, index) => ranks.indexOf(item) !== index);
    return duplicates.length > 0;
  }, [kernelResults]);

  if (!selectedRaceId && races.length > 0) {
    setSelectedRaceId(races[0].id);
  }

  const activeRace = races.find(r => r.id === selectedRaceId);
  const categories = useMemo(() => Array.from(new Set(kernelResults.map(p => p.category))), [kernelResults]);

  const displayResults = useMemo(() => {
    let filtered = kernelResults.filter(r => r.status === ParticipantStatus.FINISHED);
    if (viewMode === 'category' && selectedCat !== 'all') {
      filtered = filtered.filter(f => f.category === selectedCat);
    } else if (viewMode === 'podium') {
      filtered = filtered.slice(0, 3);
    }
    return filtered;
  }, [kernelResults, viewMode, selectedCat]);

  const podiumH = useMemo(() => kernelResults.filter(r => r.gender === 'M' && r.status === ParticipantStatus.FINISHED).slice(0, 4), [kernelResults]);
  const podiumF = useMemo(() => kernelResults.filter(r => r.gender === 'F' && r.status === ParticipantStatus.FINISHED).slice(0, 4), [kernelResults]);

  const toggleExpand = (bib: string) => {
    setExpandedBibs(prev => prev.includes(bib) ? prev.filter(b => b !== bib) : [...prev, bib]);
  };

  const toggleCol = (key: keyof typeof visibleCols) => {
    setVisibleCols(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handleEditClick = (r: RenderReadyResult) => {
    // Find the full participant object
    const p = participants.find(part => part.id === r.id);
    if (p) {
      setEditingParticipant(p);
      setShowEditModal(true);
    } else {
      alert("Participant introuvable dans la base brute.");
    }
  };

  const handleSaveEdit = async (updatedParticipant: Participant, newFinishTime?: number) => {
    try {
      const batch = writeBatch(db);
      
      // 1. Update Participant Data
      const pRef = doc(db, 'participants', updatedParticipant.id);
      const updateData: Record<string, any> = {
        ...updatedParticipant,
        lastName: updatedParticipant.lastName.toUpperCase()
      };
      Object.keys(updateData).forEach(key => {
        if (updateData[key] === undefined) delete updateData[key];
      });
      batch.update(pRef, updateData);

      // 2. Handle Time Update if provided
      if (newFinishTime !== undefined) {
        // Find race start time
        const race = races.find(r => r.id === updatedParticipant.raceId);
        const startTime = updatedParticipant.startTime || race?.startTime || 0;
        const newTimestamp = startTime + newFinishTime;

        // Find existing finish passage
        const existingFinish = passages.find(p => p.participantId === updatedParticipant.id && p.checkpointId === 'finish');

        if (existingFinish) {
          const passRef = doc(db, 'passages', existingFinish.id);
          batch.update(passRef, {
            timestamp: newTimestamp,
            netTime: newFinishTime
          });
        } else {
          const newPassRef = doc(collection(db, 'passages'));
          batch.set(newPassRef, {
            participantId: updatedParticipant.id,
            bib: updatedParticipant.bib,
            checkpointId: 'finish',
            checkpointName: 'Arrivée',
            timestamp: newTimestamp,
            netTime: newFinishTime
          } as Passage);
        }
      }

      await batch.commit();
      setShowEditModal(false);
      setEditingParticipant(null);
    } catch (err: any) {
      alert("Erreur lors de la sauvegarde : " + err.message);
    }
  };

  const handleForceRecalculate = async () => {
    if (!window.confirm("Êtes-vous sûr de vouloir recalculer et forcer le classement ? Cette action est irréversible.")) return;

    const sorted = [...kernelResults].sort((a, b) => {
      // 1. Checkpoints Descending
      if (b.passedCheckpointsCount !== a.passedCheckpointsCount) {
        return b.passedCheckpointsCount - a.passedCheckpointsCount;
      }
      // 2. Net Time Ascending (Strict)
      // If both have time, sort by time
      if (a.netTimeMs > 0 && b.netTimeMs > 0) {
        return a.netTimeMs - b.netTimeMs;
      }
      // If only one has time, they come first
      if (a.netTimeMs > 0) return -1;
      if (b.netTimeMs > 0) return 1;
      
      // Fallback (e.g. both 0)
      return 0;
    });

    const batch = writeBatch(db);
    const categoryCounters: Record<string, number> = {};

    sorted.forEach((p, index) => {
      const newRank = index + 1;
      
      // Category Rank
      const catKey = p.category; 
      if (!categoryCounters[catKey]) categoryCounters[catKey] = 0;
      categoryCounters[catKey]++;
      const newRankCat = categoryCounters[catKey];

      const ref = doc(db, 'participants', p.id);
      batch.update(ref, {
        rank: newRank,
        rankCategory: newRankCat
      });
    });

    try {
      await batch.commit();
      alert("Classement recalculé et mis à jour avec succès !");
    } catch (e) {
      console.error(e);
      alert("Erreur lors de la mise à jour.");
    }
  };

  const handleAdjustRanking = async () => {
    if (!adjustingRunner || !refBib || isAdjusting) return;
    setIsAdjusting(true);

    try {
      // 1. Trouver le participant de référence
      const refRunner = kernelResults.find(r => r.bib === refBib);
      if (!refRunner) {
        alert(`Le dossard ${refBib} est introuvable.`);
        setIsAdjusting(false);
        return;
      }

      // 2. Récupérer les passages du dossard de référence
      const refPassagesSnap = await getDocs(query(collection(db, 'passages'), where('participantId', '==', refRunner.id)));
      if (refPassagesSnap.empty) {
        alert(`Le dossard ${refBib} n'a aucun temps enregistré.`);
        setIsAdjusting(false);
        return;
      }

      // 3. Récupérer et supprimer les anciens passages du participant cible
      const targetPassagesSnap = await getDocs(query(collection(db, 'passages'), where('participantId', '==', adjustingRunner.id)));
      
      const batch = writeBatch(db);
      targetPassagesSnap.forEach(d => batch.delete(d.ref));

      // 4. Copier les passages avec décalage de 100ms sur le temps final
      const startTime = activeRace?.startTime || Date.now();

      refPassagesSnap.forEach(refDoc => {
        const refData = refDoc.data() as Passage;
        const newPassageRef = doc(collection(db, 'passages'));
        
        const isFinish = refData.checkpointId === 'finish';
        const newTimestamp = isFinish ? refData.timestamp + 100 : refData.timestamp;
        const newNetTime = newTimestamp - startTime;

        batch.set(newPassageRef, {
          ...refData,
          participantId: adjustingRunner.id,
          bib: adjustingRunner.bib,
          timestamp: newTimestamp,
          netTime: newNetTime
        });
      });

      await batch.commit();
      
      alert(`Dossard ${adjustingRunner.bib} repositionné derrière le ${refBib} (+0.1s). Classement mis à jour.`);
      setShowAdjustModal(false);
      setAdjustingRunner(null);
      setRefBib('');
    } catch (err: any) {
      alert("Erreur lors de l'ajustement : " + err.message);
    } finally {
      setIsAdjusting(false);
    }
  };

  return (
    <div className="space-y-12 pb-24 animate-in fade-in duration-500">
      <header className="bg-white p-10 rounded-[3rem] border border-slate-200 shadow-soft flex flex-col md:flex-row justify-between items-center gap-8">
        <div className="flex items-center gap-6">
          <div className="bg-indigo-600 p-4 rounded-3xl shadow-xl shadow-indigo-100">
            <Trophy size={32} className="text-white" />
          </div>
          <div>
            <h1 className="text-4xl font-black text-slate-900 tracking-tight uppercase">Palmarès Officiel</h1>
            <p className="text-slate-400 font-bold uppercase text-[10px] tracking-widest mt-1">Homologation des temps et tronçons</p>
          </div>
        </div>
        <div className="flex gap-4 w-full md:w-auto flex-wrap justify-end">
          <select 
            className="flex-1 md:w-64 bg-slate-50 border-2 border-slate-100 rounded-2xl px-6 py-4 font-black text-sm outline-none focus:ring-4 focus:ring-indigo-50 cursor-pointer transition-all"
            value={selectedRaceId}
            onChange={e => setSelectedRaceId(e.target.value)}
          >
            {races.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>

          {isAdmin && (
            <>
              <button 
                onClick={refreshRanking}
                className="bg-orange-50 text-orange-600 px-6 py-4 rounded-2xl font-black text-xs uppercase flex items-center gap-2 hover:bg-orange-100 transition-all"
                title="Recalculer les rangs (Standard)"
              >
                <RefreshCw size={18} />
              </button>
              <button 
                onClick={handleForceRecalculate}
                className="bg-orange-600 text-white px-6 py-4 rounded-2xl font-black text-xs uppercase flex items-center gap-2 shadow-lg shadow-orange-200 hover:bg-orange-700 transition-all active:scale-95"
                title="Corriger & Recalculer le Classement (Strict)"
              >
                <RefreshCcw size={18} />
                <span className="hidden xl:inline">Corriger</span>
              </button>
            </>
          )}

          <button 
            onClick={() => setShowExportConfigModal(true)}
            className="bg-slate-100 text-slate-700 px-5 py-4 rounded-2xl font-black text-xs uppercase flex items-center gap-2 hover:bg-slate-200 transition-all"
            title="Paramétrer les colonnes d'export (Klikego...)"
          >
            <Settings2 size={18} />
            <span className="hidden xl:inline">Config Export</span>
          </button>

          <button 
            onClick={() => generateResultsCSV(kernelResults, activeRace?.name || 'Resultats', exportSettings)}
            className="bg-slate-900 text-white px-6 py-4 rounded-2xl font-black text-xs uppercase flex items-center gap-2 shadow-lg hover:bg-indigo-600 transition-all active:scale-95"
          >
            <FileSpreadsheet size={18} /> CSV
          </button>

          <button 
            onClick={() => generateResultsExcel(kernelResults, activeRace?.name || 'Resultats', exportSettings)}
            className="bg-emerald-600 text-white px-6 py-4 rounded-2xl font-black text-xs uppercase flex items-center gap-2 shadow-lg hover:bg-emerald-700 transition-all active:scale-95"
          >
            <FileSpreadsheet size={18} /> Excel
          </button>
        </div>
      </header>

      {rankConflicts && (
        <div className="bg-red-50 border-l-4 border-red-500 text-red-700 p-6 rounded-2xl shadow-lg flex items-center gap-4 animate-pulse">
          <div className="bg-red-100 p-3 rounded-full">
            <AlertTriangle size={24} className="text-red-600" />
          </div>
          <div>
            <p className="font-black text-lg uppercase tracking-tight">Attention : Conflit de rang verrouillé !</p>
            <p className="text-sm font-bold opacity-80">Plusieurs coureurs sont verrouillés sur le même rang. Veuillez corriger via l'édition manuelle.</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <PodiumBlock title="Podium Hommes" runners={podiumH} accent="indigo" />
        <PodiumBlock title="Podium Femmes" runners={podiumF} accent="rose" />
      </div>

      <div className="flex flex-col xl:flex-row gap-10">
        <aside className="xl:w-80 space-y-8 shrink-0">
          <div className="bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-soft space-y-10">
            <div>
              <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                <Filter size={14} /> Filtres Rapides
              </h3>
              <div className="space-y-2">
                {(['all', 'category', 'podium'] as const).map(mode => (
                  <button 
                    key={mode}
                    onClick={() => setViewMode(mode)}
                    className={`w-full text-left px-5 py-3 rounded-xl font-bold text-sm transition-all ${
                      viewMode === mode 
                        ? 'bg-indigo-600 text-white shadow-lg' 
                        : 'bg-slate-50 text-slate-400 hover:bg-slate-100 hover:text-slate-600'
                    }`}
                  >
                    {mode === 'all' ? 'Classement Général' : mode === 'category' ? 'Par Catégorie' : 'Top 3 Overall'}
                  </button>
                ))}
              </div>
            </div>

            {viewMode === 'category' && (
              <div className="animate-in slide-in-from-top-2">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3 block">Catégorie cible</label>
                <select 
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 font-bold text-sm outline-none focus:ring-4 focus:ring-indigo-50"
                  value={selectedCat}
                  onChange={e => setSelectedCat(e.target.value)}
                >
                  <option value="all">Toutes</option>
                  {categories.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            )}

            <div>
              <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                <Settings2 size={14} /> Colonnes dynamiques
              </h3>
              <div className="grid grid-cols-1 gap-2">
                {Object.entries(visibleCols).map(([key, isVisible]) => (
                  <label 
                    key={key} 
                    className={`flex items-center justify-between px-4 py-3 rounded-xl border-2 transition-all cursor-pointer ${
                      isVisible ? 'border-indigo-100 bg-indigo-50/50 text-indigo-700' : 'border-slate-50 text-slate-300 opacity-50'
                    }`}
                  >
                    <span className="text-[10px] font-black uppercase tracking-tighter">
                      {key === 'rank' ? 'Rang' : 
                       key === 'rankGender' ? 'Rang H/F' : 
                       key === 'rankCategory' ? 'Rang Caté' : 
                       key === 'bib' ? 'Dossard' : 
                       key === 'name' ? 'Athlète' : 
                       key === 'category' ? 'Catégorie' : 
                       key === 'gender' ? 'Sexe' : 
                       key === 'club' ? 'Club' : 
                       key === 'city' ? 'Ville' : 
                       key === 'time' ? 'Temps' : 
                       key === 'speed' ? 'Vitesse' : 'Tronçons'}
                    </span>
                    <input 
                      type="checkbox" 
                      className="hidden" 
                      checked={isVisible} 
                      onChange={() => toggleCol(key as keyof typeof visibleCols)} 
                    />
                    {isVisible && <Check size={14} />}
                  </label>
                ))}
              </div>
            </div>
          </div>
        </aside>

        <div className="flex-1 bg-white rounded-[3rem] border border-slate-200 shadow-soft overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-[10px] font-black text-slate-400 uppercase tracking-widest bg-slate-50/50">
                  <th className="py-6 px-4"></th>
                  {visibleCols.rank && <th className="py-6 px-4">Rang</th>}
                  {visibleCols.rankGender && <th className="py-6 px-4">H/F</th>}
                  {visibleCols.rankCategory && <th className="py-6 px-4">Caté</th>}
                  {visibleCols.bib && <th className="py-6 px-4">Dos.</th>}
                  {visibleCols.name && <th className="py-6 px-6">Nom</th>}
                  {visibleCols.category && <th className="py-6 px-4">Caté.</th>}
                  {visibleCols.gender && <th className="py-6 px-4">Sexe</th>}
                  {visibleCols.club && <th className="py-6 px-6">Club</th>}
                  {visibleCols.city && <th className="py-6 px-6">Ville</th>}
                  {visibleCols.time && <th className="py-6 px-6 text-right">Temps</th>}
                  {visibleCols.speed && <th className="py-6 px-6 text-right">Vitesse</th>}
                  {isAdmin && <th className="py-6 px-4 text-center">Admin</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayResults.map((r) => {
                  const isExpanded = expandedBibs.includes(r.bib);
                  return (
                    <React.Fragment key={r.id}>
                      <tr 
                        className={`group cursor-pointer hover:bg-indigo-50/20 transition-colors ${isExpanded ? 'bg-indigo-50/30' : ''}`}
                        onClick={() => toggleExpand(r.bib)}
                      >
                        <td className="py-6 px-4 text-center">
                          {isExpanded ? <ChevronUp size={16} className="text-indigo-600 mx-auto" /> : <ChevronDown size={16} className="text-slate-200 mx-auto" />}
                        </td>
                        {visibleCols.rank && (
                          <td className="py-6 px-4 font-black">
                            <div className="flex items-center gap-2">
                              <span className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                                r.isRankLocked ? 'bg-red-100 text-red-600 ring-2 ring-red-200' : 
                                r.rank <= 3 ? 'bg-amber-100 text-amber-600' : 'bg-slate-100 text-slate-400'
                              }`}>
                                {r.rank}
                              </span>
                              {r.isRankLocked && <Lock size={14} className="text-red-500" />}
                            </div>
                          </td>
                        )}
                        {visibleCols.rankGender && (
                          <td className="py-6 px-4">
                            <span className="text-[11px] font-black text-slate-400">#{r.rankGender}</span>
                          </td>
                        )}
                        {visibleCols.rankCategory && (
                          <td className="py-6 px-4">
                             <span className="text-[11px] font-black text-slate-400">#{r.rankCategory}</span>
                          </td>
                        )}
                        {visibleCols.bib && <td className="py-6 px-4 font-black mono text-indigo-600 text-lg">#{r.bib}</td>}
                        {visibleCols.name && (
                          <td className="py-6 px-6">
                            <div className="font-black text-slate-900 uppercase tracking-tight">{r.fullName}</div>
                          </td>
                        )}
                        {visibleCols.category && <td className="py-6 px-4 text-[11px] font-black text-slate-400">{r.category}</td>}
                        {visibleCols.gender && <td className="py-6 px-4 font-black text-slate-400">{r.gender}</td>}
                        {visibleCols.club && <td className="py-6 px-6 text-xs font-bold text-slate-400 uppercase truncate max-w-[120px]">{r.club}</td>}
                        {visibleCols.city && <td className="py-6 px-6 text-xs font-bold text-slate-400 uppercase">{r.city}</td>}
                        {visibleCols.time && <td className="py-6 px-6 font-black mono text-slate-900 text-right text-lg">{r.displayTime}</td>}
                        {visibleCols.speed && <td className="py-6 px-6 font-black text-indigo-600 mono text-sm text-right">{r.displaySpeed} <span className="text-[10px] opacity-40">km/h</span></td>}
                        {isAdmin && (
                          <td className="py-6 px-4 text-center">
                            <div className="flex justify-center gap-2">
                              <button 
                                onClick={(e) => { e.stopPropagation(); handleEditClick(r); }}
                                className="p-3 bg-white text-indigo-500 hover:bg-indigo-600 hover:text-white border border-indigo-100 rounded-xl transition-all shadow-sm"
                                title="Éditer complet"
                              >
                                <Edit2 size={18} />
                              </button>
                              <button 
                                onClick={(e) => { e.stopPropagation(); setAdjustingRunner(r); setRefBib(''); setShowAdjustModal(true); }}
                                className="p-3 bg-white text-slate-400 hover:bg-slate-600 hover:text-white border border-slate-100 rounded-xl transition-all shadow-sm"
                                title="Ajuster le rang (Décalage)"
                              >
                                <GitCompare size={18} />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                      {isExpanded && (
                        <tr className="bg-slate-50/50">
                          <td colSpan={13} className="px-10 py-10">
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 animate-in fade-in slide-in-from-top-4">
                              {r.splits.map((split, idx) => (
                                <div key={idx} className="bg-white p-6 rounded-[2rem] border border-slate-200 shadow-sm group hover:border-indigo-500 transition-all relative overflow-hidden">
                                  <div className="absolute top-0 right-0 p-3 opacity-5">
                                      <TrendingUp size={40} />
                                  </div>
                                  <div className="flex justify-between items-start mb-4">
                                    <span className="text-[9px] font-black text-indigo-500 uppercase tracking-widest">{split.label}</span>
                                    <span className="text-[9px] font-black text-slate-300 uppercase">#{split.rankOnSegment}</span>
                                  </div>
                                  <p className="text-xl font-black text-slate-900 mono mb-2">{split.duration}</p>
                                  <div className="flex items-center gap-2 text-slate-400">
                                      <Wind size={12} />
                                      <span className="text-[10px] font-bold">{split.speed} km/h</span>
                                  </div>
                                </div>
                              ))}
                              {r.splits.length === 0 && (
                                <p className="col-span-full py-6 text-center text-slate-400 italic text-xs">Aucune donnée de tronçon disponible.</p>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
            {displayResults.length === 0 && (
              <div className="py-32 text-center flex flex-col items-center justify-center gap-4 bg-slate-50/50">
                <Trophy size={48} className="text-slate-200" />
                <p className="text-slate-400 font-black uppercase tracking-[0.2em] text-[10px]">En attente des premières homologations</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal Ajustement Rang Admin */}
      {showAdjustModal && adjustingRunner && (
        <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-xl z-[150] flex items-center justify-center p-6">
          <div className="bg-white rounded-[3.5rem] p-12 w-full max-w-lg shadow-2xl animate-in zoom-in duration-200">
            <div className="flex justify-between items-start mb-10">
              <div>
                <h2 className="text-3xl font-black text-slate-900 uppercase flex items-center gap-4">
                  <GitCompare className="text-indigo-600" size={32} /> Ajuster Classement
                </h2>
                <p className="text-slate-500 font-bold text-xs uppercase mt-2">Cible : #{adjustingRunner.bib} {adjustingRunner.lastName}</p>
              </div>
              <button onClick={() => setShowAdjustModal(false)} className="p-4 bg-slate-50 text-slate-400 hover:text-slate-900 rounded-full transition-colors"><X size={32}/></button>
            </div>

            <div className="space-y-8">
              <div className="bg-indigo-50 border border-indigo-100 p-6 rounded-[2rem] flex items-start gap-4">
                <Info size={24} className="text-indigo-600 mt-1 shrink-0" />
                <p className="text-[11px] font-bold text-indigo-800 leading-relaxed uppercase">
                  Recaler derrière un autre dossard : le dossard {adjustingRunner.bib} sera positionné à <strong>+0.1s</strong> du dossard de référence.
                </p>
              </div>

              <div className="space-y-3">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block ml-2">Dossard de référence</label>
                <input 
                  type="text" 
                  autoFocus
                  className="w-full bg-slate-50 border-4 border-slate-100 rounded-[2rem] px-8 py-6 text-center text-6xl font-black text-indigo-600 outline-none focus:border-indigo-500 transition-all placeholder:text-slate-200"
                  placeholder="00"
                  value={refBib}
                  onChange={e => setRefBib(e.target.value)}
                />
              </div>

              <div className="flex gap-4 pt-4">
                <button 
                  onClick={() => setShowAdjustModal(false)}
                  className="flex-1 py-6 font-black text-slate-400 uppercase tracking-widest hover:bg-slate-50 rounded-2xl transition-all"
                >
                  Annuler
                </button>
                <button 
                  onClick={handleAdjustRanking} 
                  disabled={!refBib || isAdjusting}
                  className="flex-2 bg-indigo-600 text-white py-6 rounded-2xl font-black text-xl shadow-2xl shadow-indigo-100 flex items-center justify-center gap-4 active:scale-95 transition-all disabled:opacity-30 uppercase"
                >
                  {isAdjusting ? <RotateCw className="animate-spin" /> : 'Confirmer Recalage'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* New Comprehensive Edit Modal */}
      {showEditModal && editingParticipant && (
        <ParticipantEditModal
          isOpen={showEditModal}
          onClose={() => setShowEditModal(false)}
          participant={editingParticipant}
          races={races}
          passages={passages}
          allParticipants={participants}
          onSave={handleSaveEdit}
        />
      )}

      {/* Modal Paramétrage Export (Klikego / personnalisé) */}
      <ExportConfigModal
        isOpen={showExportConfigModal}
        onClose={() => setShowExportConfigModal(false)}
        settings={exportSettings}
        onSave={handleSaveExportSettings}
      />
    </div>
  );
};

const PodiumBlock: React.FC<{ title: string, runners: RenderReadyResult[], accent: 'indigo' | 'rose' }> = ({ title, runners, accent }) => {
  const bgColors = {
    indigo: 'bg-indigo-50 border-indigo-100 text-indigo-900',
    rose: 'bg-rose-50 border-rose-100 text-rose-900'
  };

  return (
    <div className={`p-8 rounded-[3rem] border-2 shadow-soft relative overflow-hidden ${bgColors[accent]}`}>
      <div className="absolute top-0 right-0 p-6 opacity-5">
        <Medal size={80} />
      </div>
      <h2 className="text-xl font-black uppercase tracking-tight mb-8 flex items-center gap-3">
        <Medal size={24} /> {title}
      </h2>
      <div className="space-y-4">
        {runners.map((runner, i) => (
          <div key={runner.id} className="bg-white p-5 rounded-3xl flex items-center justify-between shadow-sm border border-black/5 hover:translate-x-2 transition-transform">
            <div className="flex items-center gap-5">
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center font-black text-lg ${
                i === 0 ? 'bg-amber-100 text-amber-600' : 
                i === 1 ? 'bg-slate-100 text-slate-500' : 
                i === 2 ? 'bg-orange-100 text-orange-600' : 'bg-slate-50 text-slate-400'
              }`}>
                {i + 1}
              </div>
              <div>
                <p className="font-black uppercase tracking-tight text-slate-900 leading-none">{runner.fullName}</p>
                <p className="text-[9px] font-bold text-slate-400 uppercase mt-1">{runner.club} • {runner.city}</p>
              </div>
            </div>
            <div className="text-right">
              <p className="font-black mono text-slate-900 text-lg leading-none">{runner.displayTime.split('.')[0]}</p>
              <p className="text-[9px] font-black text-slate-400 uppercase mt-1 tracking-widest">{runner.category}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ResultsView;