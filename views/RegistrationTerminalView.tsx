import React, { useState, useEffect, useMemo } from 'react';
import { collection, onSnapshot, addDoc, doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { Participant, Race, ParticipantStatus, GlobalSettings } from '../types';
import { UserPlus, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';

const DEFAULT_CATEGORIES = [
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

const RegistrationTerminalView: React.FC = () => {
  const [races, setRaces] = useState<Race[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [settings, setSettings] = useState<GlobalSettings>({ bibRanges: {}, categories: DEFAULT_CATEGORIES });

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [gender, setGender] = useState('M');
  const [birthDate, setBirthDate] = useState('');
  const [license, setLicense] = useState('');
  const [club, setClub] = useState('');
  const [raceId, setRaceId] = useState('');
  const [bib, setBib] = useState('');
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const getNextBib = (rId: string, currentParticipants: Participant[], currentSettings: GlobalSettings) => {
    const range = currentSettings.bibRanges[rId];
    if (!range || typeof range.min !== 'number' || typeof range.max !== 'number') return '';
    const usedBibs = new Set(currentParticipants.filter(p => p.raceId === rId).map(p => parseInt(p.bib)).filter(n => !isNaN(n)));
    for (let i = range.min; i <= range.max; i++) {
      if (!usedBibs.has(i)) return i.toString();
    }
    return 'PLEIN';
  };

  useEffect(() => {
    const unsubRaces = onSnapshot(collection(db, 'races'), snap => {
      const r = snap.docs.map(d => ({ id: d.id, ...d.data() } as Race));
      setRaces(r);
      if (r.length > 0 && !raceId) setRaceId(r[0].id);
    });
    const unsubParts = onSnapshot(collection(db, 'participants'), snap => {
      setParticipants(snap.docs.map(d => ({ id: d.id, ...d.data() } as Participant)));
    });
    const fetchSettings = async () => {
      const docRef = doc(db, 'settings', 'global');
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const data = docSnap.data() as Partial<GlobalSettings>;
        setSettings({
          bibRanges: data.bibRanges || {},
          categories: data.categories?.length ? data.categories : DEFAULT_CATEGORIES
        });
      }
    };
    fetchSettings();

    return () => { unsubRaces(); unsubParts(); };
  }, []);

  // Auto-assign bib when race changes, if a range is configured
  useEffect(() => {
    if (raceId) {
      const next = getNextBib(raceId, participants, settings);
      if (next && next !== 'PLEIN') {
        setBib(next);
      } else if (next === 'PLEIN') {
        setBib(''); // Let user type manually if full or not configured
      }
    }
  }, [raceId, settings.bibRanges]); // Deliberately omitting participants to avoid overwriting user input while typing

  const currentYear = new Date().getFullYear();

  const category = useMemo(() => {
    if (!birthDate) return '';
    const birthYear = new Date(birthDate).getFullYear();
    const age = currentYear - birthYear;
    const cat = settings.categories.find(c => age >= c.minAge && age <= c.maxAge);
    return cat ? cat.name : 'SENIOR';
  }, [birthDate, settings.categories, currentYear]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName || !lastName || !birthDate || !raceId || !bib) {
      alert("Veuillez remplir les champs obligatoires.");
      return;
    }

    // Check if bib is already taken in this race
    const isTaken = participants.some(p => p.raceId === raceId && p.bib === bib);
    if (isTaken) {
      alert(`Le dossard ${bib} est déjà attribué dans cette épreuve.`);
      return;
    }

    setIsSubmitting(true);
    try {
      const birthYear = new Date(birthDate).getFullYear().toString();
      await addDoc(collection(db, 'participants'), {
        bib,
        firstName,
        lastName: lastName.toUpperCase(),
        gender,
        category,
        club,
        birthYear,
        license,
        raceId,
        status: ParticipantStatus.REGISTERED
      });
      
      setSuccessMsg(`Dossard #${bib} attribué à ${firstName} ${lastName.toUpperCase()}`);
      
      // Reset form
      setFirstName('');
      setLastName('');
      setBirthDate('');
      setLicense('');
      setClub('');
      
      // Auto-assign next bib
      const next = getNextBib(raceId, participants, settings);
      if (next && next !== 'PLEIN') {
        setBib(next);
      } else {
        setBib('');
      }
      
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err: any) {
      alert("Erreur: " + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 font-sans">
      <div className="bg-white w-full max-w-2xl rounded-[3rem] shadow-2xl overflow-hidden border border-slate-200">
        <div className="bg-blue-600 p-8 text-white text-center relative">
          <div className="w-20 h-20 bg-white/20 rounded-[2rem] flex items-center justify-center mx-auto mb-4 backdrop-blur-sm">
            <UserPlus size={40} />
          </div>
          <h1 className="text-3xl font-black uppercase tracking-tight">Inscription Rapide</h1>
          <p className="text-blue-200 font-bold mt-2 uppercase tracking-widest text-sm">Terminal d'affectation</p>
        </div>

        <div className="p-8">
          {successMsg && (
            <div className="mb-8 bg-emerald-50 border-2 border-emerald-200 text-emerald-700 p-6 rounded-2xl flex items-center gap-4 animate-in zoom-in-95">
              <CheckCircle2 size={32} className="text-emerald-500 shrink-0" />
              <div>
                <p className="font-black text-lg uppercase">Inscription Réussie</p>
                <p className="font-bold">{successMsg}</p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-2">Épreuve *</label>
                <select 
                  className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-6 py-4 font-black text-slate-900 outline-none focus:border-blue-500 transition-all"
                  value={raceId}
                  onChange={e => setRaceId(e.target.value)}
                  required
                >
                  <option value="" disabled>Choisir une épreuve</option>
                  {races.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-2">Dossard *</label>
                <input 
                  type="text" 
                  className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-6 py-4 font-black text-slate-900 outline-none focus:border-blue-500 transition-all"
                  value={bib}
                  onChange={e => setBib(e.target.value)}
                  placeholder="Ex: 101"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-2">Nom *</label>
                <input 
                  type="text" 
                  className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-6 py-4 font-black text-slate-900 uppercase outline-none focus:border-blue-500 transition-all"
                  value={lastName}
                  onChange={e => setLastName(e.target.value)}
                  placeholder="DUPONT"
                  required
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-2">Prénom *</label>
                <input 
                  type="text" 
                  className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-6 py-4 font-black text-slate-900 outline-none focus:border-blue-500 transition-all"
                  value={firstName}
                  onChange={e => setFirstName(e.target.value)}
                  placeholder="Jean"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="space-y-2">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-2">Sexe *</label>
                <select 
                  className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-6 py-4 font-black text-slate-900 outline-none focus:border-blue-500 transition-all"
                  value={gender}
                  onChange={e => setGender(e.target.value)}
                  required
                >
                  <option value="M">Homme (M)</option>
                  <option value="F">Femme (F)</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-2">Date de naissance *</label>
                <input 
                  type="date" 
                  className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-6 py-4 font-black text-slate-900 outline-none focus:border-blue-500 transition-all"
                  value={birthDate}
                  onChange={e => setBirthDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-2">Catégorie</label>
                <div className="w-full bg-slate-100 border-2 border-slate-100 rounded-2xl px-6 py-4 font-black text-slate-500 text-center">
                  {category || '-'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-2">Licence (Optionnel)</label>
                <input 
                  type="text" 
                  className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-6 py-4 font-black text-slate-900 outline-none focus:border-blue-500 transition-all"
                  value={license}
                  onChange={e => setLicense(e.target.value)}
                  placeholder="N° Licence"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-2">Club (Optionnel)</label>
                <input 
                  type="text" 
                  className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-6 py-4 font-black text-slate-900 outline-none focus:border-blue-500 transition-all"
                  value={club}
                  onChange={e => setClub(e.target.value)}
                  placeholder="Nom du club"
                />
              </div>
            </div>

            <button 
              type="submit" 
              disabled={isSubmitting || !bib}
              className="w-full bg-blue-600 text-white py-6 rounded-2xl font-black text-xl shadow-xl hover:bg-blue-700 active:scale-95 transition-all disabled:opacity-50 disabled:active:scale-100 flex items-center justify-center gap-3 mt-8"
            >
              {isSubmitting ? <RefreshCw className="animate-spin" /> : 'VALIDER L\'INSCRIPTION'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default RegistrationTerminalView;
