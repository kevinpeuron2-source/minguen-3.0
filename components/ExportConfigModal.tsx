import React, { useState, useEffect } from 'react';
import { ExportColumnConfig, ExportFieldKey, ExportSettings } from '../types';
import {
  DEFAULT_EXPORT_SETTINGS,
  EXPORT_FIELD_OPTIONS,
  KLIKEGO_EXPORT_SETTINGS,
} from '../services/exportEngine';
import {
  X,
  Save,
  ArrowUp,
  ArrowDown,
  Plus,
  Trash2,
  Sparkles,
  RotateCcw,
  Check,
  Settings2,
} from 'lucide-react';

interface ExportConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: ExportSettings;
  onSave: (newSettings: ExportSettings) => Promise<void>;
}

export const ExportConfigModal: React.FC<ExportConfigModalProps> = ({
  isOpen,
  onClose,
  settings,
  onSave,
}) => {
  const [draft, setDraft] = useState<ExportSettings>(settings);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDraft({
        delimiter: settings.delimiter || ';',
        finishedOnly: !!settings.finishedOnly,
        columns: settings.columns.map(c => ({ ...c })),
      });
    }
  }, [isOpen, settings]);

  if (!isOpen) return null;

  const updateColumn = (index: number, patch: Partial<ExportColumnConfig>) => {
    setDraft(prev => {
      const cols = [...prev.columns];
      cols[index] = { ...cols[index], ...patch };
      return { ...prev, columns: cols };
    });
  };

  const moveColumn = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= draft.columns.length) return;
    setDraft(prev => {
      const cols = [...prev.columns];
      const temp = cols[index];
      cols[index] = cols[target];
      cols[target] = temp;
      return { ...prev, columns: cols };
    });
  };

  const removeColumn = (index: number) => {
    setDraft(prev => ({
      ...prev,
      columns: prev.columns.filter((_, i) => i !== index),
    }));
  };

  const addColumn = () => {
    const firstOpt = EXPORT_FIELD_OPTIONS[0];
    setDraft(prev => ({
      ...prev,
      columns: [
        ...prev.columns,
        {
          id: `col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          field: firstOpt.key,
          headerName: firstOpt.label,
          enabled: true,
        },
      ],
    }));
  };

  const applyPreset = (preset: ExportSettings) => {
    setDraft({
      delimiter: preset.delimiter,
      finishedOnly: preset.finishedOnly,
      columns: preset.columns.map(c => ({ ...c })),
    });
  };

  const handleSave = async () => {
    const activeCount = draft.columns.filter(c => c.enabled).length;
    if (activeCount === 0) {
      alert('Veuillez activer au moins une colonne pour l’export.');
      return;
    }
    setIsSaving(true);
    try {
      await onSave(draft);
      onClose();
    } catch (err: any) {
      alert("Erreur lors de l'enregistrement : " + (err?.message || err));
    } finally {
      setIsSaving(false);
    }
  };

  const activeHeaders = draft.columns
    .filter(c => c.enabled)
    .map(c => c.headerName.trim() || c.field);

  return (
    <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md z-[200] flex items-center justify-center p-4">
      <div className="bg-white rounded-[2.5rem] w-full max-w-4xl shadow-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-8 border-b border-slate-100 flex justify-between items-center bg-slate-50 rounded-t-[2.5rem]">
          <div className="flex items-center gap-4">
            <div className="bg-indigo-600 p-3 rounded-2xl text-white">
              <Settings2 size={24} />
            </div>
            <div>
              <h2 className="text-2xl font-black text-slate-900 uppercase tracking-tight">
                Paramétrage de l'Export
              </h2>
              <p className="text-slate-500 font-bold text-xs uppercase mt-0.5">
                Définir l'ordre, le contenu et le nom exact des colonnes (Klikego, CSV, Excel)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-3 bg-white hover:bg-slate-200 rounded-full transition-colors"
          >
            <X size={22} className="text-slate-400" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-8 space-y-6">
          {/* Quick Presets & General Options */}
          <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-50 p-5 rounded-2xl border border-slate-100">
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => applyPreset(KLIKEGO_EXPORT_SETTINGS)}
                className="bg-indigo-600 text-white px-5 py-2.5 rounded-xl font-black text-xs uppercase flex items-center gap-2 hover:bg-indigo-700 transition-colors shadow-sm"
              >
                <Sparkles size={15} /> Modèle Klikego
              </button>
              <button
                type="button"
                onClick={() => applyPreset(DEFAULT_EXPORT_SETTINGS)}
                className="bg-white border border-slate-200 text-slate-600 px-4 py-2.5 rounded-xl font-black text-xs uppercase flex items-center gap-2 hover:bg-slate-100 transition-colors"
              >
                <RotateCcw size={15} /> Par défaut
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-xs font-black text-slate-600 uppercase cursor-pointer">
                <span>Séparateur CSV :</span>
                <select
                  value={draft.delimiter}
                  onChange={e =>
                    setDraft(prev => ({ ...prev, delimiter: e.target.value as ';' | ',' }))
                  }
                  className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 font-black text-slate-900 outline-none focus:border-indigo-500"
                >
                  <option value=";">Point-virgule (;)</option>
                  <option value=",">Virgule (,)</option>
                </select>
              </label>

              <label className="flex items-center gap-2 text-xs font-black text-slate-600 uppercase cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={draft.finishedOnly}
                  onChange={e =>
                    setDraft(prev => ({ ...prev, finishedOnly: e.target.checked }))
                  }
                  className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span>Arrivés uniquement</span>
              </label>
            </div>
          </div>

          {/* Preview */}
          <div className="bg-indigo-50/60 border border-indigo-100 rounded-2xl p-4">
            <p className="text-[10px] font-black uppercase text-indigo-500 tracking-widest mb-1.5">
              Aperçu de la ligne d'en-tête ({activeHeaders.length} colonnes actives)
            </p>
            <p className="font-mono text-xs font-bold text-indigo-950 break-all">
              {activeHeaders.join(` ${draft.delimiter} `) || '(Aucune colonne active)'}
            </p>
          </div>

          {/* Columns List */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-12 gap-3 px-3 text-[10px] font-black uppercase text-slate-400 tracking-widest">
              <div className="col-span-1 text-center">Actif</div>
              <div className="col-span-5">Nom dans le fichier exporté</div>
              <div className="col-span-4">Donnée correspondante</div>
              <div className="col-span-2 text-right">Ordre</div>
            </div>

            {draft.columns.map((col, idx) => (
              <div
                key={col.id}
                className={`grid grid-cols-12 gap-3 items-center p-3 rounded-2xl border-2 transition-all ${
                  col.enabled
                    ? 'bg-white border-slate-100 shadow-sm'
                    : 'bg-slate-50 border-slate-100 opacity-55'
                }`}
              >
                <div className="col-span-1 flex justify-center">
                  <button
                    type="button"
                    onClick={() => updateColumn(idx, { enabled: !col.enabled })}
                    className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors ${
                      col.enabled
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-200 text-slate-400'
                    }`}
                    title={col.enabled ? 'Désactiver' : 'Activer'}
                  >
                    {col.enabled && <Check size={16} />}
                  </button>
                </div>

                <div className="col-span-5">
                  <input
                    type="text"
                    value={col.headerName}
                    onChange={e => updateColumn(idx, { headerName: e.target.value })}
                    placeholder="Nom de la colonne..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 font-black text-sm text-slate-900 outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="col-span-4">
                  <select
                    value={col.field}
                    onChange={e =>
                      updateColumn(idx, { field: e.target.value as ExportFieldKey })
                    }
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-bold text-xs text-slate-700 outline-none focus:border-indigo-500"
                  >
                    {EXPORT_FIELD_OPTIONS.map(opt => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-span-2 flex items-center justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => moveColumn(idx, -1)}
                    disabled={idx === 0}
                    className="p-2 text-slate-400 hover:text-indigo-600 disabled:opacity-25 rounded-lg hover:bg-slate-100"
                    title="Monter"
                  >
                    <ArrowUp size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveColumn(idx, 1)}
                    disabled={idx === draft.columns.length - 1}
                    className="p-2 text-slate-400 hover:text-indigo-600 disabled:opacity-25 rounded-lg hover:bg-slate-100"
                    title="Descendre"
                  >
                    <ArrowDown size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeColumn(idx)}
                    className="p-2 text-slate-300 hover:text-red-500 rounded-lg hover:bg-red-50"
                    title="Supprimer"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={addColumn}
              className="w-full py-3.5 border-2 border-dashed border-slate-200 rounded-2xl font-black text-xs uppercase text-slate-500 hover:border-indigo-300 hover:text-indigo-600 hover:bg-indigo-50/30 transition-all flex items-center justify-center gap-2"
            >
              <Plus size={16} /> Ajouter une colonne
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-slate-100 bg-slate-50 rounded-b-[2.5rem] flex justify-end gap-4">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-3.5 font-black text-slate-400 hover:bg-slate-200 rounded-xl transition-colors text-sm uppercase"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="bg-indigo-600 text-white px-8 py-3.5 rounded-xl font-black text-sm uppercase shadow-lg shadow-indigo-200 hover:bg-indigo-700 transition-all active:scale-95 flex items-center gap-2 disabled:opacity-50"
          >
            <Save size={18} /> Enregistrer
          </button>
        </div>
      </div>
    </div>
  );
};
