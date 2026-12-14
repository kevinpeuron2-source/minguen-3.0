import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { collection, onSnapshot, doc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { Race, Participant, RaceStatus, Passage, ParticipantStatus } from '../types';
import { Trophy, Users, Activity, Flag, Edit3, Check, MapPin, PlayCircle, Zap, ChevronRight, Lock, Unlock, ExternalLink, Smartphone, QrCode } from 'lucide-react';
import { useDatabase } from '../context/DatabaseContext';
import { LiveQrModal } from '../components/LiveQrModal';

const Dashboard: React.FC = () => {
  const [races, setRaces] = useState<Race[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [passages, setPassages] = useState<Passage[]>([]);
  const [eventName, setEventName] = useState('Mon Événement');
  const [isEditingName, setIsEditingName] = useState(false);
  const { setDbError, isPermissionDenied, config, updateConfig } = useDatabase();
  const [liveCodeDraft, setLiveCodeDraft] = useState(config.livePassword || '1805');
  const [showMobileQr, setShowMobileQr] = useState(false);
  const mobileLiveUrl = typeof window !== 'undefined'
    ? `${window.location.origin}${window.location.pathname}#/live-mobile`
    : '';

  useEffect(() => {
    setLiveCodeDraft(config.livePassword || '1805');
  }, [config.livePassword]);

  const handleError = useCallback((err: any) => {
    setDbError(err.message || String(err));
  }, [setDbError]);

  useEffect(() => {
    const unsubRaces = onSnapshot(collection(db, 'races'), (snap) => {
      setRaces(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Race)));
    }, handleError);
    const unsubParticipants = onSnapshot(collection(db, 'participants'), (snap) => {
      setParticipants(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Participant)));
    }, handleError);
    const unsubPassages = onSnapshot(collection(db, 'passages'), (snap) => {
      setPassages(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Passage)));
    }, handleError);
    const unsubSettings = onSnapshot(doc(db, 'settings', 'event'), (snap) => {
      if (snap.exists()) setEventName(snap.data().name);
    }, handleError);
    return () => { unsubRaces(); unsubParticipants(); unsubPassages(); unsubSettings(); };
  }, [handleError]);

  const saveEventName = async () => {
    try {
      await setDoc(doc(db, 'settings', 'event'), { name: eventName });
      setIsEditingName(false);
    } catch (err: any) { setDbError(err.message); }
  };

  const raceFlows = useMemo(() => {
    return races.map(race => {
      const raceParticipants = participants.filter(p => p.raceId === race.id);
      const counts: Record<string, number> = { 'start': 0, 'finish': 0 };
      raceParticipants.forEach(p => {
        if (p.status === ParticipantStatus.FINISHED) counts.finish++;
        else if (p.status === ParticipantStatus.STARTED) counts.start++;
      });
      return { ...race, counts, total: raceParticipants.length };
    });
  }, [races, participants]);

  const stats = [
    { label: 'Courses Actives', value: races.filter(r => r.status === RaceStatus.RUNNING).length, icon: Zap, color: 'text-indigo-600', bg: 'bg-indigo-50' },
    { label: 'Participants', value: participants.length, icon: Users, color: 'text-emerald-600', bg: 'bg-emerald-50' },
    { label: 'Derniers Passages', value: passages.length, icon: Trophy, color: 'text-amber-600', bg: 'bg-amber-50' },
    { label: 'Points Terrain', value: races.reduce((acc, r) => acc + r.checkpoints.length, 0), icon: MapPin, color: 'text-purple-600', bg: 'bg-purple-50' },
  ];

  if (isPermissionDenied) return null;

  return (
    <div className="space-y-12 animate-in fade-in duration-500">
      <header className="flex flex-col gap-6">
        <div className="flex items-center gap-6 group">
          {isEditingName ? (
            <div className="flex items-center gap-4 bg-white p-4 rounded-3xl border border-slate-200 w-full max-w-2xl shadow-soft">
              <input type="text" value={eventName} onChange={(e) => setEventName(e.target.value)} className="text-4xl font-black text-slate-900 outline-none bg-transparent px-4 py-2 w-full" autoFocus onKeyDown={(e) => e.key === 'Enter' && saveEventName()}/>
              <button onClick={saveEventName} className="p-4 bg-indigo-600 text-white rounded-2xl shadow-lg shadow-indigo-100 hover:bg-indigo-700 transition-all active:scale-95"><Check size={28} /></button>
            </div>
          ) : (
            <div className="relative">
              <h1 className="text-6xl md:text-7xl font-black text-slate-900 tracking-tighter uppercase leading-none">{eventName}</h1>
              <div className="flex items-center gap-4 mt-4">
                <button onClick={() => setIsEditingName(true)} className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-xl text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-indigo-600 shadow-sm"><Edit3 size={14} /> Renommer l'événement</button>
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
          {stats.map((stat, i) => (
            <div key={i} className="group bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-soft transition-all hover:-translate-y-1">
              <div className={`${stat.bg} ${stat.color} w-14 h-14 rounded-2xl flex items-center justify-center mb-6`}><stat.icon size={28} /></div>
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">{stat.label}</p>
              <p className="text-4xl font-black text-slate-900 tracking-tighter mono">{stat.value}</p>
            </div>
          ))}
        </div>

        {/* Contrôle d'accès Minguen Live (Curseur Libre / Code) */}
        <div className="bg-white p-6 md:p-8 rounded-[2.5rem] border border-slate-200 shadow-soft flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 transition-colors ${
              config.liveRequireCode ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'
            }`}>
              {config.liveRequireCode ? <Lock size={26} /> : <Unlock size={26} />}
            </div>
            <div>
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-black text-slate-900 uppercase tracking-tight">Accès Minguen Live</h2>
                <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                  config.liveRequireCode ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
                }`}>
                  {config.liveRequireCode ? 'Protégé par code' : 'Accès Libre'}
                </span>
              </div>
              <p className="text-xs font-bold text-slate-400 mt-1">
                {config.liveRequireCode
                  ? 'Les spectateurs doivent saisir le code pour consulter le suivi Live.'
                  : 'Tout le monde peut accéder librement au classement Live sans code.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            {config.liveRequireCode && (
              <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-2xl px-4 py-2">
                <span className="text-[10px] font-black uppercase text-slate-400">Code :</span>
                <input
                  type="text"
                  value={liveCodeDraft}
                  onChange={e => setLiveCodeDraft(e.target.value)}
                  onBlur={() => {
                    if (liveCodeDraft.trim() && liveCodeDraft !== config.livePassword) {
                      updateConfig({ livePassword: liveCodeDraft.trim() });
                    }
                  }}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && liveCodeDraft.trim()) {
                      updateConfig({ livePassword: liveCodeDraft.trim() });
                    }
                  }}
                  className="w-24 bg-white border border-slate-200 rounded-xl px-3 py-1.5 font-black text-center text-slate-900 mono outline-none focus:border-indigo-500"
                />
                {liveCodeDraft.trim() !== config.livePassword && (
                  <button
                    type="button"
                    onClick={() => updateConfig({ livePassword: liveCodeDraft.trim() || '1805' })}
                    className="p-1.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors"
                    title="Enregistrer le code"
                  >
                    <Check size={14} />
                  </button>
                )}
              </div>
            )}

            {/* Curseur Toggle */}
            <div className="flex items-center gap-3 bg-slate-50 px-4 py-2.5 rounded-2xl border border-slate-200">
              <span className={`text-[11px] font-black uppercase ${!config.liveRequireCode ? 'text-emerald-600' : 'text-slate-400'}`}>
                Libre
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={config.liveRequireCode}
                onClick={() => updateConfig({ liveRequireCode: !config.liveRequireCode })}
                className={`relative inline-flex h-8 w-16 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  config.liveRequireCode ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
                title="Basculer l'accès Minguen Live (Libre / Avec code)"
              >
                <span
                  className={`pointer-events-none inline-block h-7 w-7 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                    config.liveRequireCode ? 'translate-x-8' : 'translate-x-0'
                  }`}
                />
              </button>
              <span className={`text-[11px] font-black uppercase ${config.liveRequireCode ? 'text-amber-600' : 'text-slate-400'}`}>
                Avec code
              </span>
            </div>

            <a
              href="#/live"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2 px-4 py-3 bg-slate-900 text-white rounded-2xl text-xs font-black uppercase hover:bg-indigo-600 transition-colors"
            >
              <ExternalLink size={15} /> Ouvrir Live
            </a>

            <div className="flex items-center gap-2">
              <a
                href="#/live-mobile"
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 px-4 py-3 bg-indigo-600 text-white rounded-2xl text-xs font-black uppercase hover:bg-indigo-700 transition-colors"
              >
                <Smartphone size={15} /> Live Smartphone
              </a>
              <button
                type="button"
                onClick={() => setShowMobileQr(true)}
                className="p-3 bg-indigo-50 text-indigo-600 border border-indigo-200 rounded-2xl hover:bg-indigo-100 transition-colors"
                title="QR Code du Live Smartphone"
              >
                <QrCode size={18} />
              </button>
            </div>
          </div>
        </div>

        {/* Contrôle d'accès spécifique au Live Smartphone */}
        <div className="bg-white px-6 py-5 md:px-8 rounded-[2rem] border border-slate-200 shadow-soft flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-colors ${
              config.mobileLiveLocked ? 'bg-rose-50 text-rose-600' : 'bg-teal-50 text-teal-600'
            }`}>
              <Smartphone size={22} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight">Accès Live Smartphone</h3>
                <span className={`px-3 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                  config.mobileLiveLocked ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                }`}>
                  {config.mobileLiveLocked ? 'Verrouillé' : 'Ouvert'}
                </span>
              </div>
              <p className="text-xs font-bold text-slate-400 mt-0.5">
                {config.mobileLiveLocked
                  ? 'Affiche : « site bientôt accessible, le temps d’aller boire un verre au bar, et ça sera revenu ».'
                  : 'Le Live Smartphone affiche les classements en temps réel.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 bg-slate-50 px-4 py-2 rounded-2xl border border-slate-200 shrink-0 self-start sm:self-center">
            <span className={`text-[11px] font-black uppercase ${!config.mobileLiveLocked ? 'text-emerald-600' : 'text-slate-400'}`}>
              Ouvert
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={config.mobileLiveLocked}
              onClick={() => updateConfig({ mobileLiveLocked: !config.mobileLiveLocked })}
              className={`relative inline-flex h-8 w-16 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                config.mobileLiveLocked ? 'bg-rose-500' : 'bg-emerald-500'
              }`}
              title="Verrouiller ou déverrouiller l'accès au Live Smartphone"
            >
              <span
                className={`pointer-events-none inline-block h-7 w-7 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                  config.mobileLiveLocked ? 'translate-x-8' : 'translate-x-0'
                }`}
              />
            </button>
            <span className={`text-[11px] font-black uppercase ${config.mobileLiveLocked ? 'text-rose-600' : 'text-slate-400'}`}>
              Verrouillé
            </span>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
        <div className="lg:col-span-2 space-y-8">
           <h2 className="text-xs font-black text-slate-400 uppercase tracking-[0.3em] flex items-center gap-3"><Activity size={16} className="text-indigo-600" /> Télémétrie des épreuves</h2>
           <div className="grid grid-cols-1 gap-8">
              {raceFlows.map(race => (
                <div key={race.id} className="bg-white p-10 rounded-[3rem] border border-slate-200 shadow-soft relative overflow-hidden group hover:border-indigo-200 transition-all">
                  <div className="absolute top-0 left-0 w-1.5 h-full bg-slate-100 group-hover:bg-indigo-600 transition-colors"></div>
                  <div className="flex justify-between items-center mb-12">
                    <div className="flex items-center gap-4">
                      <div className={`w-3 h-3 rounded-full ${race.status === RaceStatus.RUNNING ? 'bg-emerald-500 animate-pulse' : 'bg-slate-200'}`}></div>
                      <h3 className="text-2xl font-black text-slate-900 uppercase tracking-tight">{race.name}</h3>
                    </div>
                    <div className="flex items-center gap-8">
                      <div className="text-right"><p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Participants</p><p className="text-2xl font-black text-indigo-600 mono leading-none">{race.total}</p></div>
                      <div className="text-right"><p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Fini</p><p className="text-2xl font-black text-emerald-500 mono leading-none">{race.counts.finish}</p></div>
                    </div>
                  </div>
                  <div className="relative pt-12 pb-6 px-4">
                    <div className="absolute top-[60px] left-10 right-10 h-1 bg-slate-100 rounded-full"></div>
                    <div className="flex justify-between items-start relative z-10">
                      <div className="flex flex-col items-center">
                        <div className="w-10 h-10 rounded-full bg-white border-2 border-indigo-500 text-indigo-600 flex items-center justify-center shadow-sm"><PlayCircle size={14} /></div>
                        <div className="mt-6 text-center"><span className="block text-xl font-black text-slate-900 mono leading-none">{race.counts.start}</span><span className="text-[8px] font-black text-slate-400 uppercase mt-1">Départ</span></div>
                      </div>
                      <div className="flex flex-col items-center">
                        <div className="w-14 h-14 rounded-full bg-white border-2 border-emerald-500 text-emerald-600 flex items-center justify-center shadow-md"><Trophy size={20} /></div>
                        <div className="mt-4 text-center"><span className="block text-3xl font-black text-emerald-600 mono leading-none">{race.counts.finish}</span><span className="text-[8px] font-black text-slate-400 uppercase mt-1">Arrivée</span></div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
           </div>
        </div>

        <div className="space-y-8">
           <h2 className="text-xs font-black text-slate-400 uppercase tracking-[0.3em] flex items-center gap-3"><Zap size={16} className="text-amber-500" /> Flux d'événements</h2>
           <div className="bg-white rounded-[3rem] border border-slate-200 p-8 shadow-soft space-y-6 max-h-[800px] overflow-y-auto scrollbar-hide">
             {passages.sort((a,b) => b.timestamp - a.timestamp).slice(0, 10).map((p) => (
                <div key={p.id} className="flex items-center justify-between p-5 rounded-2xl bg-slate-50 border border-slate-100">
                   <div className="flex items-center gap-5">
                      <div className="w-12 h-12 bg-white text-indigo-600 rounded-xl flex items-center justify-center font-black text-lg shadow-sm border border-slate-200">{p.bib}</div>
                      <div><p className="font-black text-xs text-slate-900 uppercase">{p.checkpointName}</p><p className="text-[9px] text-slate-400 font-bold uppercase mono mt-0.5">{new Date(p.timestamp).toLocaleTimeString([], { hour12: false })}</p></div>
                   </div>
                   <ChevronRight size={16} className="text-slate-200" />
                </div>
             ))}
           </div>
        </div>
      </div>
      <LiveQrModal
        isOpen={showMobileQr}
        onClose={() => setShowMobileQr(false)}
        url={mobileLiveUrl}
        title="Minguen Live Smartphone"
      />
    </div>
  );
};

export default Dashboard;