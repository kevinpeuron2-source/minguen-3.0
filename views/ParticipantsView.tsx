
import React, { useState, useEffect, useCallback } from 'react';
import { collection, onSnapshot, addDoc, deleteDoc, doc, updateDoc, writeBatch, query, where, getDocs, orderBy, getDoc, setDoc, deleteField } from 'firebase/firestore';
import { db } from '../firebase';
import { Participant, Race, ParticipantStatus, Passage } from '../types';
import { Users, Search, Filter, Trash2, Edit2, UserPlus, X, CheckCircle2, AlertCircle, FileUp, ArrowRight, Settings2, Sparkles, GitCompare, RotateCw, Info, ExternalLink } from 'lucide-react';
import { useDatabase } from '../context/DatabaseContext';
import { parseCSV } from '../utils/csv';
import { ParticipantEditModal } from '../components/ParticipantEditModal';
import { GlobalSettings, CategoryDef } from '../types';
import * as XLSX from 'xlsx';

const ParticipantsView: React.FC = () => {
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [races, setRaces] = useState<Race[]>([]);
  const [passages, setPassages] = useState<Passage[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRaceId, setSelectedRaceId] = useState('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  
  // New Edit Modal State
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingParticipant, setEditingParticipant] = useState<Participant | null>(null);

  const [showMappingModal, setShowMappingModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [globalSettings, setGlobalSettings] = useState<GlobalSettings>({ bibRanges: {}, categories: [] });
  
  // States pour l'outil d'ajustement
  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [adjustingPart, setAdjustingPart] = useState<Participant | null>(null);
  const [refBib, setRefBib] = useState('');
  const [isAdjusting, setIsAdjusting] = useState(false);

  const { setDbError } = useDatabase();

  const [csvData, setCsvData] = useState<any[]>([]);
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [genderValueMap, setGenderValueMap] = useState<Record<string, 'M' | 'F'>>({});
  const [importLoading, setImportLoading] = useState(false);

  const [newPart, setNewPart] = useState<Partial<Participant>>({
    bib: '', firstName: '', lastName: '', gender: 'M', birthYear: '', category: 'SENIOR', club: '', license: '', status: ParticipantStatus.REGISTERED, raceId: ''
  });

  const computeCategoryFromBirthYear = useCallback((birthYearStr: string, categories: CategoryDef[]): string => {
    const trimmed = birthYearStr.trim();
    if (!/^\d{4}$/.test(trimmed)) return '';
    const year = parseInt(trimmed, 10);
    const currentYear = new Date().getFullYear();
    const age = currentYear - year;
    if (age < 0 || age > 130) return '';
    const matched = categories.find(c => age >= c.minAge && age <= c.maxAge);
    return matched ? matched.name : 'SENIOR';
  }, []);

  const handleError = useCallback((err: any) => {
    setDbError(err.message);
  }, [setDbError]);

  useEffect(() => {
    const unsubRaces = onSnapshot(collection(db, 'races'), (snap) => {
      setRaces(snap.docs.map(d => ({ id: d.id, ...d.data() } as Race)));
    }, handleError);

    const unsubParts = onSnapshot(collection(db, 'participants'), (snap) => {
      setParticipants(snap.docs.map(d => ({ id: d.id, ...d.data() } as Participant)));
    }, handleError);

    const unsubPassages = onSnapshot(query(collection(db, 'passages'), orderBy('timestamp', 'asc')), (snap) => {
      setPassages(snap.docs.map(d => ({ id: d.id, ...d.data() } as Passage)));
    }, handleError);

    const DEFAULT_CATS: CategoryDef[] = [
      { name: 'EA', minAge: 7, maxAge: 9 },
      { name: 'PO', minAge: 10, maxAge: 11 },
      { name: 'BE', minAge: 12, maxAge: 13 },
      { name: 'MI', minAge: 14, maxAge: 15 },
      { name: 'CA', minAge: 16, maxAge: 17 },
      { name: 'JU', minAge: 18, maxAge: 19 },
      { name: 'ES', minAge: 20, maxAge: 22 },
      { name: 'SE', minAge: 23, maxAge: 34 },
      { name: 'M0', minAge: 35, maxAge: 39 },
      { name: 'M1', minAge: 40, maxAge: 44 },
      { name: 'M2', minAge: 45, maxAge: 49 },
      { name: 'M3', minAge: 50, maxAge: 54 },
      { name: 'M4', minAge: 55, maxAge: 59 },
      { name: 'M5', minAge: 60, maxAge: 64 },
      { name: 'M6', minAge: 65, maxAge: 69 },
      { name: 'M7', minAge: 70, maxAge: 74 },
      { name: 'M8', minAge: 75, maxAge: 79 },
      { name: 'M9', minAge: 80, maxAge: 84 },
      { name: 'M10', minAge: 85, maxAge: 120 },
    ];

    const fetchSettings = async () => {
      const docRef = doc(db, 'settings', 'global');
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const data = docSnap.data() as Partial<GlobalSettings>;
        setGlobalSettings({
          bibRanges: data.bibRanges || {},
          categories: data.categories?.length ? data.categories : DEFAULT_CATS,
        });
      } else {
        setGlobalSettings({
          bibRanges: {},
          categories: DEFAULT_CATS,
        });
      }
    };
    fetchSettings();

    return () => { unsubRaces(); unsubParts(); unsubPassages(); };
  }, [handleError]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isExcel = /\.(xlsx|xls)$/i.test(file.name);
    const reader = new FileReader();

    const processParsedData = (rawData: any[]) => {
      const data = rawData.filter(row =>
        row && Object.values(row).some(v => String(v ?? '').trim() !== '')
      );
      if (data.length === 0) {
        alert("Aucune donnée détectée dans le fichier.");
        return;
      }

      const headers = Object.keys(data[0]);
      setCsvHeaders(headers);
      setCsvData(data);

      // Auto-detect mapping (accent-insensitive)
      const normalize = (s: string) =>
        s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();

      const newMapping: Record<string, string> = {};
      headers.forEach(h => {
        const upper = normalize(h);
        if (['DOSSARD', 'N DOSSARD', 'NO DOSSARD', 'BIB', 'NUMERO', 'NO'].includes(upper)) newMapping.bib = h;
        if (['NOM', 'LASTNAME', 'SURNAME', 'NOM DE FAMILLE'].includes(upper)) newMapping.lastName = h;
        if (['PRENOM', 'FIRSTNAME', 'NAME'].includes(upper)) newMapping.firstName = h;
        if (['SEXE', 'SEX', 'GENRE', 'S', 'GENDER', 'CIV', 'CIVILITE', 'H/F', 'M/F'].includes(upper)) newMapping.gender = h;
        if (['CATEGORIE', 'CAT', 'CATEGORY'].includes(upper)) newMapping.category = h;
        if (['CLUB', 'TEAM', 'EQUIPE'].includes(upper)) newMapping.club = h;
        if (['ANNEE', 'NAISSANCE', 'ANNEE DE NAISSANCE', 'AN', 'YEAR', 'BIRTHYEAR'].includes(upper)) newMapping.birthYear = h;
        if (['LICENCE', 'NUM_LICENCE', 'N LICENCE', 'LICENSE'].includes(upper)) newMapping.license = h;
        if (['COURSE', 'RACE', 'EPREUVE'].includes(upper)) newMapping.race = h;
      });

      setMapping(newMapping);
      setGenderValueMap({});
      setShowMappingModal(true);
    };

    reader.onload = (event) => {
      try {
        if (isExcel) {
          const buffer = event.target?.result as ArrayBuffer;
          const workbook = XLSX.read(new Uint8Array(buffer), { type: 'array' });
          const firstSheetName = workbook.SheetNames[0];
          if (!firstSheetName) {
            alert("Le fichier Excel ne contient aucune feuille.");
            return;
          }
          const worksheet = workbook.Sheets[firstSheetName];
          const jsonData = XLSX.utils.sheet_to_json(worksheet, { defval: '' }) as any[];
          processParsedData(jsonData);
        } else {
          const text = event.target?.result as string;
          const data = parseCSV(text);
          processParsedData(data);
        }
      } catch (err: any) {
        alert("Erreur lors de la lecture du fichier : " + (err?.message || "Format invalide"));
      }
    };

    if (isExcel) {
      reader.readAsArrayBuffer(file);
    } else {
      reader.readAsText(file);
    }
    e.target.value = '';
  };

  const openEditModal = (p: Participant) => {
    setEditingParticipant(p);
    setShowEditModal(true);
  };

  const handleSaveEdit = async (updatedParticipant: Participant, newFinishTime?: number) => {
    try {
      const batch = writeBatch(db);
      
      // 1. Update Participant Data
      const pRef = doc(db, 'participants', updatedParticipant.id);
      
      const updateData: any = { 
        ...updatedParticipant, 
        lastName: updatedParticipant.lastName.toUpperCase() 
      };

      // Remove any undefined fields to prevent Firestore errors
      Object.keys(updateData).forEach(key => {
        if (updateData[key] === undefined) {
          delete updateData[key];
        }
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
        
        // If status is not FINISHED, update it? 
        // The modal allows changing status manually, so we respect `updatedParticipant.status`.
        // But if we set a time, usually it implies FINISHED.
        // However, let's stick to what the user selected in the form for status.
      }

      await batch.commit();
      setShowEditModal(false);
      setEditingParticipant(null);
    } catch (err: any) {
      alert("Erreur lors de la sauvegarde : " + err.message);
    }
  };

  const openAdjustModal = (p: Participant) => {
    setAdjustingPart(p);
    setRefBib('');
    setShowAdjustModal(true);
  };

  const handleAdjustRanking = async () => {
    if (!adjustingPart || !refBib || isAdjusting) return;
    setIsAdjusting(true);

    try {
      // 1. Trouver le participant de référence dans la même course
      const refPart = participants.find(p => p.bib === refBib && p.raceId === adjustingPart.raceId);
      if (!refPart) {
        alert(`Dossard de référence ${refBib} introuvable dans cette épreuve.`);
        setIsAdjusting(false);
        return;
      }

      // 2. Récupérer les passages du participant de référence
      const refPassagesSnap = await getDocs(query(collection(db, 'passages'), where('participantId', '==', refPart.id)));
      if (refPassagesSnap.empty) {
        alert(`Le dossard ${refBib} n'a aucun temps enregistré.`);
        setIsAdjusting(false);
        return;
      }

      // 3. Récupérer et supprimer les anciens passages du participant cible
      const targetPassagesSnap = await getDocs(query(collection(db, 'passages'), where('participantId', '==', adjustingPart.id)));
      
      const batch = writeBatch(db);
      targetPassagesSnap.forEach(doc => batch.delete(doc.ref));

      // 4. Copier les passages avec décalage de 100ms sur le temps final
      const race = races.find(r => r.id === adjustingPart.raceId);
      const startTime = adjustingPart.startTime || race?.startTime || Date.now();

      refPassagesSnap.forEach(refDoc => {
        const refData = refDoc.data() as Passage;
        const newPassageRef = doc(collection(db, 'passages'));
        
        // On ajoute 100ms seulement si c'est le point d'arrivée
        const isFinish = refData.checkpointId === 'finish';
        const newTimestamp = isFinish ? refData.timestamp + 100 : refData.timestamp;
        const newNetTime = newTimestamp - startTime;

        batch.set(newPassageRef, {
          ...refData,
          participantId: adjustingPart.id,
          bib: adjustingPart.bib,
          timestamp: newTimestamp,
          netTime: newNetTime
        });
      });

      // 5. Mettre à jour le statut du participant cible
      batch.update(doc(db, 'participants', adjustingPart.id), { 
        status: refPart.status 
      });

      await batch.commit();
      
      alert(`Correction terminée : Le dossard ${adjustingPart.bib} a été recalé à +0,1s du dossard ${refBib}. Le classement a été mis à jour.`);
      setShowAdjustModal(false);
    } catch (err: any) {
      alert("Erreur lors de l'ajustement : " + err.message);
    } finally {
      setIsAdjusting(false);
    }
  };

  const executeImport = async () => {
    setImportLoading(true);
    try {
      const CHUNK_SIZE = 450;
      for (let i = 0; i < csvData.length; i += CHUNK_SIZE) {
        const batch = writeBatch(db);
        const chunk = csvData.slice(i, i + CHUNK_SIZE);
        for (const row of chunk) {
          const pRef = doc(collection(db, 'participants'));
          const rawBirthYear = String(row[mapping.birthYear] ?? '').trim();
          const rawCategory = String(row[mapping.category] ?? '').trim();
          const autoCategory = rawCategory || computeCategoryFromBirthYear(rawBirthYear, globalSettings.categories) || 'SENIOR';
          const rawGender = mapping.gender ? String(row[mapping.gender] ?? '').trim() : '';
          const upperGender = rawGender.toUpperCase();
          let resolvedGender: 'M' | 'F' = 'M';
          if (mapping.gender && genderValueMap[rawGender]) {
            resolvedGender = genderValueMap[rawGender];
          } else if (upperGender === 'F' || upperGender.startsWith('F')) {
            resolvedGender = 'F';
          } else if (upperGender === 'M' || upperGender.startsWith('M')) {
            resolvedGender = 'M';
          }
          batch.set(pRef, {
            bib: String(row[mapping.bib] ?? '').trim(),
            lastName: String(row[mapping.lastName] ?? '').trim().toUpperCase(),
            firstName: String(row[mapping.firstName] ?? '').trim(),
            gender: resolvedGender,
            category: autoCategory.toUpperCase(),
            club: String(row[mapping.club] ?? '').trim(),
            birthYear: rawBirthYear,
            license: String(row[mapping.license] ?? '').trim(),
            raceId: races.find(r => r.name.toLowerCase() === String(row[mapping.race] ?? '').trim().toLowerCase())?.id || (races.length > 0 ? races[0].id : ''),
            status: ParticipantStatus.REGISTERED
          });
        }
        await batch.commit();
      }
      setShowMappingModal(false);
      alert(`${csvData.length} participants importés !`);
    } catch (err: any) { alert(err.message); } finally { setImportLoading(false); }
  };

  const handleSave = async () => {
    if (!newPart.bib || !newPart.lastName || !newPart.raceId) return;
    try {
      const payload: Record<string, any> = {
        ...newPart,
        lastName: newPart.lastName?.toUpperCase(),
        category: (newPart.category || 'SENIOR').toUpperCase(),
      };
      Object.keys(payload).forEach(key => {
        if (payload[key] === undefined) delete payload[key];
      });

      if (editingId) {
        await updateDoc(doc(db, 'participants', editingId), payload);
        setEditingId(null);
      } else {
        await addDoc(collection(db, 'participants'), { ...payload, status: ParticipantStatus.REGISTERED });
      }
      setShowAddModal(false);
      setNewPart({ bib: '', firstName: '', lastName: '', gender: 'M', birthYear: '', category: 'SENIOR', club: '', license: '', status: ParticipantStatus.REGISTERED, raceId: '' });
    } catch (err: any) { alert(err.message); }
  };

  const handleSaveSettings = async () => {
    try {
      await setDoc(doc(db, 'settings', 'global'), globalSettings);
      setShowSettingsModal(false);
      alert('Paramètres sauvegardés avec succès.');
    } catch (err: any) {
      alert('Erreur lors de la sauvegarde: ' + err.message);
    }
  };

  const filteredParticipants = participants.filter(p => {
    const matchesSearch = `${p.firstName} ${p.lastName} ${p.bib}`.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesSearch && (selectedRaceId === 'all' || p.raceId === selectedRaceId);
  }).sort((a, b) => (parseInt(a.bib) || 0) - (parseInt(b.bib) || 0));

  return (
    <div className="space-y-8 pb-20">
      <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-4xl font-black text-slate-900 tracking-tight uppercase">Participants</h1>
          <p className="text-slate-500 font-medium">Gestion et correction du classement</p>
        </div>
        <div className="flex gap-3 w-full md:w-auto">
          <button onClick={() => window.open('#/registration-terminal', '_blank')} className="flex-1 md:flex-initial bg-slate-800 text-white px-6 py-4 rounded-[2rem] font-black flex items-center justify-center gap-3 shadow-sm hover:bg-slate-900 transition-colors">
            <ExternalLink size={20} /> Terminal Inscription
          </button>
          <button onClick={() => setShowSettingsModal(true)} className="flex-1 md:flex-initial bg-white border-2 border-slate-100 text-slate-600 px-6 py-4 rounded-[2rem] font-black flex items-center justify-center gap-3 hover:bg-slate-50 transition-colors shadow-sm">
            <Settings2 size={20} /> Paramètres
          </button>
          <label className="flex-1 md:flex-initial bg-white border-2 border-slate-100 text-slate-600 px-6 py-4 rounded-[2rem] font-black flex items-center justify-center gap-3 cursor-pointer hover:bg-slate-50 transition-colors shadow-sm">
            <FileUp size={20} /> Importer Excel / CSV
            <input type="file" accept=".csv,.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv" className="hidden" onChange={handleFileUpload} />
          </label>
          <button onClick={() => { setEditingId(null); setShowAddModal(true); }} className="flex-1 md:flex-initial bg-blue-600 text-white px-8 py-4 rounded-[2rem] font-black flex items-center justify-center gap-3 shadow-xl hover:scale-105 transition-transform"><UserPlus size={24} /> Ajouter</button>
        </div>
      </header>

      <div className="bg-white p-8 rounded-[3rem] border border-slate-100 shadow-sm flex flex-col md:flex-row gap-6 items-center">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-300" size={20} />
          <input type="text" placeholder="Rechercher un participant..." className="w-full bg-slate-50 border-2 border-slate-50 rounded-2xl pl-14 pr-6 py-4 font-bold text-slate-900 outline-none focus:border-blue-500" value={searchTerm} onChange={e => setSearchTerm(e.target.value)}/>
        </div>
        <select className="bg-slate-50 border-2 border-slate-50 rounded-2xl px-6 py-4 font-bold text-slate-900 outline-none focus:border-blue-500" value={selectedRaceId} onChange={e => setSelectedRaceId(e.target.value)}>
          <option value="all">Toutes les épreuves</option>
          {races.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
      </div>

      <div className="bg-white rounded-[3rem] border border-slate-100 shadow-xl overflow-hidden">
        <table className="w-full text-left">
          <thead>
            <tr className="text-[10px] font-black text-slate-400 uppercase tracking-widest bg-slate-50/50">
              <th className="py-6 px-8">Dossard</th>
              <th className="py-6 px-6">Concurrent</th>
              <th className="py-6 px-6">Épreuve</th>
              <th className="py-6 px-8 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {filteredParticipants.map(p => (
              <tr key={p.id} className="group hover:bg-slate-50/50">
                <td className="py-6 px-8 text-2xl font-black mono text-blue-600">#{p.bib}</td>
                <td className="py-6 px-6 font-black text-slate-900 uppercase">
                  {p.lastName} {p.firstName}
                  <div className="text-[9px] text-slate-400 mt-1">{p.club || 'Individuel'} • {p.category}</div>
                </td>
                <td className="py-6 px-6"><span className="text-[10px] font-black text-slate-600 bg-slate-100 px-3 py-1 rounded-full">{races.find(r => r.id === p.raceId)?.name || 'N/A'}</span></td>
                <td className="py-6 px-8 text-right opacity-0 group-hover:opacity-100 transition-opacity">
                  <div className="flex justify-end gap-2">
                    <button 
                      onClick={() => openAdjustModal(p)}
                      title="Ajuster le rang"
                      className="p-3 bg-white text-indigo-400 hover:text-indigo-600 border border-slate-100 rounded-xl transition-all shadow-sm"
                    >
                      <GitCompare size={18} />
                    </button>
                    <button onClick={() => { openEditModal(p); }} className="p-3 bg-white text-slate-400 hover:text-blue-600 border border-slate-100 rounded-xl transition-all shadow-sm"><Edit2 size={18} /></button>
                    <button onClick={() => deleteDoc(doc(db, 'participants', p.id))} className="p-3 bg-white text-slate-400 hover:text-red-500 border border-slate-100 rounded-xl transition-all shadow-sm"><Trash2 size={18} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Modal Paramètres */}
      {showSettingsModal && (
        <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-md z-[150] flex items-center justify-center p-4">
          <div className="bg-white rounded-[3rem] p-10 w-full max-w-3xl shadow-2xl overflow-y-auto max-h-[90vh]">
            <div className="flex justify-between items-start mb-8">
              <h2 className="text-3xl font-black text-slate-900 flex items-center gap-3 uppercase tracking-tight">
                <Settings2 className="text-blue-600" /> Paramètres d'Inscription
              </h2>
              <button onClick={() => setShowSettingsModal(false)} className="p-2 hover:bg-slate-100 rounded-full text-slate-400"><X size={24}/></button>
            </div>

            <div className="space-y-8">
              {/* Plages de Dossards */}
              <div>
                <h3 className="text-xl font-black text-slate-800 mb-4 uppercase">Plages de Dossards par Épreuve</h3>
                <div className="space-y-4">
                  {races.map(race => (
                    <div key={race.id} className="flex items-center gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-100">
                      <span className="font-bold text-slate-700 w-1/3 truncate">{race.name}</span>
                      <div className="flex items-center gap-2 flex-1">
                        <input 
                          type="number" 
                          placeholder="Min" 
                          className="w-full bg-white border-2 border-slate-200 rounded-xl px-4 py-2 font-bold outline-none focus:border-blue-500"
                          value={globalSettings.bibRanges[race.id]?.min || ''}
                          onChange={e => setGlobalSettings(prev => ({
                            ...prev, 
                            bibRanges: { ...prev.bibRanges, [race.id]: { ...prev.bibRanges[race.id], min: parseInt(e.target.value) || 0 } }
                          }))}
                        />
                        <span className="text-slate-400 font-black">-</span>
                        <input 
                          type="number" 
                          placeholder="Max" 
                          className="w-full bg-white border-2 border-slate-200 rounded-xl px-4 py-2 font-bold outline-none focus:border-blue-500"
                          value={globalSettings.bibRanges[race.id]?.max || ''}
                          onChange={e => setGlobalSettings(prev => ({
                            ...prev, 
                            bibRanges: { ...prev.bibRanges, [race.id]: { ...prev.bibRanges[race.id], max: parseInt(e.target.value) || 0 } }
                          }))}
                        />
                      </div>
                    </div>
                  ))}
                  {races.length === 0 && <p className="text-sm text-slate-400 italic">Aucune épreuve configurée.</p>}
                </div>
              </div>

              {/* Catégories */}
              <div>
                <h3 className="text-xl font-black text-slate-800 mb-4 uppercase">Catégories (Tranches d'âge)</h3>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  {globalSettings.categories.map((cat, idx) => (
                    <div key={idx} className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex flex-col gap-2">
                      <input 
                        type="text" 
                        className="bg-white border-2 border-slate-200 rounded-xl px-3 py-1 font-black text-center outline-none focus:border-blue-500 uppercase"
                        value={cat.name}
                        onChange={e => {
                          const newCats = [...globalSettings.categories];
                          newCats[idx].name = e.target.value;
                          setGlobalSettings({ ...globalSettings, categories: newCats });
                        }}
                      />
                      <div className="flex items-center gap-2">
                        <input 
                          type="number" 
                          className="w-full bg-white border-2 border-slate-200 rounded-xl px-2 py-1 text-sm font-bold text-center outline-none focus:border-blue-500"
                          value={cat.minAge}
                          onChange={e => {
                            const newCats = [...globalSettings.categories];
                            newCats[idx].minAge = parseInt(e.target.value) || 0;
                            setGlobalSettings({ ...globalSettings, categories: newCats });
                          }}
                        />
                        <span className="text-slate-400 text-xs font-black">à</span>
                        <input 
                          type="number" 
                          className="w-full bg-white border-2 border-slate-200 rounded-xl px-2 py-1 text-sm font-bold text-center outline-none focus:border-blue-500"
                          value={cat.maxAge}
                          onChange={e => {
                            const newCats = [...globalSettings.categories];
                            newCats[idx].maxAge = parseInt(e.target.value) || 0;
                            setGlobalSettings({ ...globalSettings, categories: newCats });
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <button 
                  onClick={() => setGlobalSettings(prev => ({ ...prev, categories: [...prev.categories, { name: 'NOUV', minAge: 0, maxAge: 99 }] }))}
                  className="mt-4 text-sm font-bold text-blue-600 hover:text-blue-800"
                >
                  + Ajouter une catégorie
                </button>
              </div>

              <button 
                onClick={handleSaveSettings}
                className="w-full bg-blue-600 text-white py-6 rounded-2xl font-black text-xl shadow-xl hover:bg-blue-700 active:scale-95 transition-all"
              >
                SAUVEGARDER LES PARAMÈTRES
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Ajustement Rang */}
      {showAdjustModal && adjustingPart && (
        <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-md z-[150] flex items-center justify-center p-4">
          <div className="bg-white rounded-[3rem] p-10 w-full max-w-md shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex justify-between items-start mb-8">
              <div>
                <h2 className="text-2xl font-black text-slate-900 flex items-center gap-3 uppercase tracking-tight">
                  <GitCompare className="text-indigo-600" /> Corriger le rang
                </h2>
                <p className="text-slate-400 text-xs font-bold mt-1">Ajustement pour #{adjustingPart.bib} {adjustingPart.lastName}</p>
              </div>
              <button onClick={() => setShowAdjustModal(false)} className="p-2 hover:bg-slate-100 rounded-full text-slate-300"><X size={24}/></button>
            </div>

            <div className="space-y-6">
              <div className="bg-indigo-50 p-4 rounded-2xl border border-indigo-100 flex items-start gap-3">
                <Info size={16} className="text-indigo-500 mt-1 shrink-0" />
                <p className="text-[10px] font-bold text-indigo-800 leading-relaxed">
                  Cet outil va copier tous les temps de passage du dossard de référence vers le dossard {adjustingPart.bib}, en ajoutant 0.1s au temps final.
                </p>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Dossard de référence</label>
                <input 
                  type="text" 
                  className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-6 py-5 font-black text-4xl text-center text-indigo-600 outline-none focus:border-indigo-500 transition-all placeholder:text-slate-200"
                  placeholder="25"
                  value={refBib}
                  onChange={e => setRefBib(e.target.value)}
                  autoFocus
                />
              </div>

              <button 
                onClick={handleAdjustRanking} 
                disabled={!refBib || isAdjusting}
                className="w-full bg-indigo-600 text-white py-6 rounded-2xl font-black text-lg shadow-xl shadow-indigo-100 flex items-center justify-center gap-3 active:scale-95 transition-all disabled:opacity-30"
              >
                {isAdjusting ? <RotateCw className="animate-spin" /> : 'VALIDER LE RECALAGE'}
              </button>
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

      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-[3rem] p-10 w-full max-w-2xl shadow-2xl max-h-[90vh] overflow-y-auto">
            <h2 className="text-3xl font-black mb-8">{editingId ? 'Modifier' : 'Nouveau Participant'}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase text-slate-400 ml-2">Dossard *</label>
                <input type="text" className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl p-5 font-black outline-none focus:border-blue-500" value={newPart.bib || ''} onChange={e => setNewPart({...newPart, bib: e.target.value})} placeholder="Ex: 101"/>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase text-slate-400 ml-2">Épreuve *</label>
                <select className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl p-5 font-black outline-none focus:border-blue-500" value={newPart.raceId || ''} onChange={e => setNewPart({...newPart, raceId: e.target.value})}>
                  <option value="">Choisir course...</option>
                  {races.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase text-slate-400 ml-2">Nom *</label>
                <input type="text" className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl p-5 font-black uppercase outline-none focus:border-blue-500" value={newPart.lastName || ''} onChange={e => setNewPart({...newPart, lastName: e.target.value})} placeholder="DUPONT"/>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase text-slate-400 ml-2">Prénom</label>
                <input type="text" className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl p-5 font-black outline-none focus:border-blue-500" value={newPart.firstName || ''} onChange={e => setNewPart({...newPart, firstName: e.target.value})} placeholder="Jean"/>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase text-slate-400 ml-2">Année de naissance</label>
                <input
                  type="number"
                  min={1900}
                  max={new Date().getFullYear()}
                  className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl p-5 font-black outline-none focus:border-blue-500"
                  value={newPart.birthYear || ''}
                  onChange={e => {
                    const val = e.target.value.slice(0, 4);
                    const autoCat = computeCategoryFromBirthYear(val, globalSettings.categories);
                    setNewPart({
                      ...newPart,
                      birthYear: val,
                      category: autoCat || (val.trim() === '' ? 'SENIOR' : newPart.category)
                    });
                  }}
                  placeholder="Ex: 1990"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase text-slate-400 ml-2">Catégorie (auto)</label>
                <input
                  type="text"
                  className="w-full bg-blue-50/70 border-2 border-blue-100 text-blue-700 rounded-2xl p-5 font-black uppercase outline-none focus:border-blue-500"
                  value={newPart.category || ''}
                  onChange={e => setNewPart({...newPart, category: e.target.value.toUpperCase()})}
                  placeholder="SENIOR"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase text-slate-400 ml-2">Sexe</label>
                <select className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl p-5 font-black outline-none focus:border-blue-500" value={newPart.gender || 'M'} onChange={e => setNewPart({...newPart, gender: e.target.value})}>
                  <option value="M">Homme (M)</option>
                  <option value="F">Femme (F)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase text-slate-400 ml-2">Club (Optionnel)</label>
                <input type="text" className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl p-5 font-black outline-none focus:border-blue-500" value={newPart.club || ''} onChange={e => setNewPart({...newPart, club: e.target.value})} placeholder="Club"/>
              </div>
            </div>
            <div className="flex gap-4 pt-10">
              <button onClick={() => setShowAddModal(false)} className="flex-1 py-5 font-black text-slate-400">Annuler</button>
              <button onClick={handleSave} className="flex-1 bg-blue-600 text-white py-5 rounded-2xl font-black">Enregistrer</button>
            </div>
          </div>
        </div>
      )}
      
      {showMappingModal && (
        <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-xl z-[150] flex items-center justify-center p-4">
          <div className="bg-white rounded-[3.5rem] p-12 w-full max-w-4xl shadow-2xl overflow-y-auto max-h-[90vh]">
            <h2 className="text-4xl font-black mb-2 flex items-center gap-4"><Sparkles className="text-blue-500"/> Import Intelligent</h2>
            <p className="text-slate-500 font-bold mb-8">
              Vous vous apprêtez à importer <span className="text-blue-600">{csvData.length} participants</span>
              {mapping.birthYear && mapping.license ? " avec Année de naissance et Licence renseignées." : "."}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {[
                { key: 'bib', label: 'Dossard (Obligatoire)' },
                { key: 'lastName', label: 'Nom (Obligatoire)' },
                { key: 'firstName', label: 'Prénom (Obligatoire)' },
                { key: 'category', label: 'Catégorie' },
                { key: 'gender', label: 'Sexe (M/F)' },
                { key: 'birthYear', label: 'Année de naissance' },
                { key: 'club', label: 'Club' },
                { key: 'license', label: 'Licence' },
                { key: 'race', label: 'Course (Optionnel)' }
              ].map(field => {
                // Analyse des valeurs de sexe non reconnues (autre que M / F strict)
                const genderIssues = field.key === 'gender' && mapping.gender
                  ? (() => {
                      const counts = new Map<string, number>();
                      csvData.forEach(row => {
                        const raw = String(row[mapping.gender] ?? '').trim();
                        const upper = raw.toUpperCase();
                        if (upper !== 'M' && upper !== 'F') {
                          counts.set(raw, (counts.get(raw) || 0) + 1);
                        }
                      });
                      return Array.from(counts.entries()).map(([rawValue, count]) => ({
                        rawValue,
                        label: rawValue === '' ? '(Case vide)' : rawValue,
                        count,
                        mappedTo: genderValueMap[rawValue],
                      }));
                    })()
                  : [];

                const hasGenderProblem = field.key === 'gender' && (
                  !mapping.gender || genderIssues.some(item => !item.mappedTo)
                );

                return (
                  <div key={field.key} className={`space-y-2 ${field.key === 'gender' && genderIssues.length > 0 ? 'md:col-span-2' : ''}`}>
                    <label className="text-xs font-black uppercase text-slate-400 tracking-widest ml-2 flex items-center gap-2">
                      <span>{field.label}</span>
                      {hasGenderProblem && (
                        <span
                          className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-500 text-white font-black text-xs shadow-sm"
                          title="Écritures non reconnues à affecter à M ou F"
                        >
                          *
                        </span>
                      )}
                    </label>
                    <select 
                      className={`w-full bg-slate-50 border-2 rounded-2xl p-4 font-black outline-none focus:border-blue-500 transition-colors ${
                        hasGenderProblem
                          ? 'border-amber-400 bg-amber-50/40 text-slate-900'
                          : mapping[field.key]
                            ? 'border-blue-200 text-slate-900'
                            : 'border-slate-100 text-slate-400'
                      }`}
                      value={mapping[field.key] || ''} 
                      onChange={e => {
                        const nextVal = e.target.value;
                        setMapping({...mapping, [field.key]: nextVal});
                        if (field.key === 'gender') {
                          setGenderValueMap({});
                        }
                      }}
                    >
                      <option value="">-- Ignorer --</option>
                      {csvHeaders.map(h => <option key={h} value={h}>{h}</option>)}
                    </select>
                    
                    {/* Validation & Affectation en direct du Sexe */}
                    {field.key === 'gender' && !mapping.gender && (
                      <div className="flex items-center gap-2 text-amber-600 text-xs font-bold mt-1 px-2">
                        <AlertCircle size={14} />
                        <span>* Colonne sexe non détectée : sélectionnez-la dans la liste ci-dessus.</span>
                      </div>
                    )}

                    {field.key === 'gender' && mapping.gender && genderIssues.length === 0 && (
                      <div className="flex items-center gap-2 text-emerald-500 text-xs font-bold mt-1 px-2">
                        <CheckCircle2 size={14} /> Format valide (M / F)
                      </div>
                    )}

                    {field.key === 'gender' && mapping.gender && genderIssues.length > 0 && (
                      <div className="mt-3 bg-amber-50/70 border-2 border-amber-200 rounded-2xl p-4 space-y-3">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <div className="flex items-center gap-2 text-amber-700 text-xs font-black uppercase">
                            <AlertCircle size={15} />
                            <span>
                              {genderIssues.filter(i => !i.mappedTo).length > 0
                                ? `* ${genderIssues.filter(i => !i.mappedTo).length} écriture(s) à affecter à M ou F :`
                                : 'Toutes les écritures sont affectées !'}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {genderIssues.map(item => (
                            <div
                              key={item.rawValue || '__empty__'}
                              className={`flex items-center justify-between gap-2 bg-white border-2 rounded-xl px-3.5 py-2.5 ${
                                item.mappedTo ? 'border-emerald-200' : 'border-amber-300'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  {!item.mappedTo && <span className="text-amber-600 font-black text-sm">*</span>}
                                  <span className="font-black text-sm text-slate-900 truncate" title={item.label}>
                                    "{item.label}"
                                  </span>
                                </div>
                                <span className="text-[10px] font-bold text-slate-400 uppercase">
                                  {item.count} ligne{item.count > 1 ? 's' : ''}
                                </span>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setGenderValueMap(prev => ({ ...prev, [item.rawValue]: 'M' }))}
                                  className={`px-3 py-1.5 rounded-lg font-black text-xs uppercase transition-all ${
                                    item.mappedTo === 'M'
                                      ? 'bg-blue-600 text-white shadow-sm'
                                      : 'bg-slate-100 text-slate-500 hover:bg-blue-50 hover:text-blue-600'
                                  }`}
                                >
                                  M
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setGenderValueMap(prev => ({ ...prev, [item.rawValue]: 'F' }))}
                                  className={`px-3 py-1.5 rounded-lg font-black text-xs uppercase transition-all ${
                                    item.mappedTo === 'F'
                                      ? 'bg-rose-600 text-white shadow-sm'
                                      : 'bg-slate-100 text-slate-500 hover:bg-rose-50 hover:text-rose-600'
                                  }`}
                                >
                                  F
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            
            <div className="flex gap-6 mt-12">
              <button onClick={() => setShowMappingModal(false)} className="flex-1 py-6 font-black text-slate-400 hover:bg-slate-50 rounded-[2rem] transition-colors">Annuler</button>
              <button onClick={executeImport} disabled={importLoading} className="flex-2 bg-blue-600 text-white py-6 rounded-[2rem] font-black text-xl shadow-2xl disabled:opacity-30 hover:bg-blue-700 transition-colors flex items-center justify-center gap-3">
                {importLoading ? <RotateCw className="animate-spin" /> : <><FileUp size={24} /> Lancer l'importation</>}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ParticipantsView;
