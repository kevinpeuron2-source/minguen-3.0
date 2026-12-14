import { ExportFieldKey, ExportSettings, ParticipantStatus, RenderReadyResult } from '../types';
import { sanitizeForCSV } from '../utils/formatters';
import * as XLSX from 'xlsx';

export const EXPORT_FIELD_OPTIONS: { key: ExportFieldKey; label: string }[] = [
  { key: 'rank', label: 'Rang Scratch' },
  { key: 'rankGender', label: 'Rang H/F (Sexe)' },
  { key: 'rankCategory', label: 'Rang Catégorie' },
  { key: 'bib', label: 'Dossard' },
  { key: 'lastName', label: 'Nom' },
  { key: 'firstName', label: 'Prénom' },
  { key: 'fullName', label: 'Nom Prénom' },
  { key: 'category', label: 'Catégorie' },
  { key: 'gender', label: 'Sexe (M/F)' },
  { key: 'birthYear', label: 'Année de naissance' },
  { key: 'club', label: 'Club' },
  { key: 'city', label: 'Ville' },
  { key: 'license', label: 'Numéro de licence' },
  { key: 'lastCheckpointName', label: 'Dernier point de passage' },
  { key: 'displayTime', label: 'Temps (HH:MM:SS.cc)' },
  { key: 'displayTimeShort', label: 'Temps (HH:MM:SS)' },
  { key: 'displaySpeed', label: 'Vitesse moyenne (km/h)' },
  { key: 'progress', label: 'Progression (%)' },
  { key: 'status', label: 'Statut' },
];

export const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  delimiter: ';',
  finishedOnly: false,
  columns: [
    { id: 'col-rank', field: 'rank', headerName: 'Rang', enabled: true },
    { id: 'col-bib', field: 'bib', headerName: 'Dossard', enabled: true },
    { id: 'col-lastName', field: 'lastName', headerName: 'Nom', enabled: true },
    { id: 'col-firstName', field: 'firstName', headerName: 'Prénom', enabled: true },
    { id: 'col-category', field: 'category', headerName: 'Catégorie', enabled: true },
    { id: 'col-rankCategory', field: 'rankCategory', headerName: 'Place_Cat', enabled: true },
    { id: 'col-gender', field: 'gender', headerName: 'Sexe', enabled: true },
    { id: 'col-birthYear', field: 'birthYear', headerName: 'Année', enabled: true },
    { id: 'col-club', field: 'club', headerName: 'Club', enabled: true },
    { id: 'col-license', field: 'license', headerName: 'Licence', enabled: true },
    { id: 'col-lastCp', field: 'lastCheckpointName', headerName: 'Dernier Point', enabled: true },
    { id: 'col-time', field: 'displayTime', headerName: 'Temps', enabled: true },
    { id: 'col-speed', field: 'displaySpeed', headerName: 'Vitesse (km/h)', enabled: true },
    { id: 'col-progress', field: 'progress', headerName: 'Progression (%)', enabled: true },
  ],
};

export const KLIKEGO_EXPORT_SETTINGS: ExportSettings = {
  delimiter: ';',
  finishedOnly: true,
  columns: [
    { id: 'klk-place', field: 'rank', headerName: 'Place', enabled: true },
    { id: 'klk-bib', field: 'bib', headerName: 'Dossard', enabled: true },
    { id: 'klk-lastName', field: 'lastName', headerName: 'Nom', enabled: true },
    { id: 'klk-firstName', field: 'firstName', headerName: 'Prénom', enabled: true },
    { id: 'klk-gender', field: 'gender', headerName: 'Sexe', enabled: true },
    { id: 'klk-category', field: 'category', headerName: 'Catégorie', enabled: true },
    { id: 'klk-birthYear', field: 'birthYear', headerName: 'Année', enabled: true },
    { id: 'klk-club', field: 'club', headerName: 'Club', enabled: true },
    { id: 'klk-license', field: 'license', headerName: 'Licence', enabled: true },
    { id: 'klk-time', field: 'displayTimeShort', headerName: 'Temps', enabled: true },
    { id: 'klk-rankGender', field: 'rankGender', headerName: 'Place Sexe', enabled: true },
    { id: 'klk-rankCategory', field: 'rankCategory', headerName: 'Place Cat', enabled: true },
  ],
};

export const extractExportValue = (r: RenderReadyResult, field: ExportFieldKey): string | number => {
  switch (field) {
    case 'rank':
      return r.rank;
    case 'rankGender':
      return r.rankGender;
    case 'rankCategory':
      return r.rankCategory;
    case 'bib':
      return r.bib;
    case 'lastName':
      return r.lastName;
    case 'firstName':
      return r.firstName;
    case 'fullName':
      return r.fullName;
    case 'category':
      return r.category;
    case 'gender':
      return r.gender;
    case 'birthYear':
      return r.birthYear || '';
    case 'club':
      return r.club;
    case 'city':
      return r.city;
    case 'license':
      return r.license || '';
    case 'lastCheckpointName':
      return r.lastCheckpointName;
    case 'displayTime':
      return r.displayTime;
    case 'displayTimeShort':
      return r.displayTime ? r.displayTime.split('.')[0] : '00:00:00';
    case 'displaySpeed':
      return r.displaySpeed;
    case 'progress':
      return `${r.progress}%`;
    case 'status':
      return r.status;
    default:
      return '';
  }
};

const filterExportResults = (results: RenderReadyResult[], settings: ExportSettings): RenderReadyResult[] => {
  if (settings.finishedOnly) {
    return results.filter(r => r.status === ParticipantStatus.FINISHED);
  }
  return results;
};

export const getResultsCSVContent = (
  results: RenderReadyResult[],
  settings: ExportSettings = DEFAULT_EXPORT_SETTINGS
): string => {
  const activeCols = (settings.columns || DEFAULT_EXPORT_SETTINGS.columns).filter(c => c.enabled);
  const filteredResults = filterExportResults(results, settings);

  if (filteredResults.length === 0 || activeCols.length === 0) return "";

  const delimiter = settings.delimiter || ';';
  const headers = activeCols.map(col => sanitizeForCSV(col.headerName));

  const rows = filteredResults.map(r =>
    activeCols.map(col => {
      const val = extractExportValue(r, col.field);
      return typeof val === 'number' ? val : sanitizeForCSV(val);
    })
  );

  return [
    headers.join(delimiter),
    ...rows.map(row => row.join(delimiter))
  ].join('\n');
};

/**
 * Génère un CSV plat personnalisable à partir des résultats du Kernel
 */
export const generateResultsCSV = (
  results: RenderReadyResult[],
  raceName: string,
  settings: ExportSettings = DEFAULT_EXPORT_SETTINGS
) => {
  const csvContent = getResultsCSVContent(results, settings);
  if (!csvContent) {
    alert("Aucun résultat à exporter avec les paramètres actuels.");
    return;
  }

  const blob = new Blob(["\ufeff" + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `Minguen_Resultats_${raceName.replace(/\s+/g, '_')}_${timestamp}.csv`;

  link.setAttribute("href", url);
  link.setAttribute("download", filename);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

/**
 * Génère un fichier Excel (.xlsx) personnalisable à partir des résultats du Kernel
 */
export const generateResultsExcel = (
  results: RenderReadyResult[],
  raceName: string,
  settings: ExportSettings = DEFAULT_EXPORT_SETTINGS
) => {
  const activeCols = (settings.columns || DEFAULT_EXPORT_SETTINGS.columns).filter(c => c.enabled);
  const filteredResults = filterExportResults(results, settings);

  if (filteredResults.length === 0 || activeCols.length === 0) {
    alert("Aucun résultat à exporter avec les paramètres actuels.");
    return;
  }

  const aoa: (string | number)[][] = [
    activeCols.map(c => c.headerName),
    ...filteredResults.map(r => activeCols.map(col => extractExportValue(r, col.field)))
  ];

  const worksheet = XLSX.utils.aoa_to_sheet(aoa);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Résultats');

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `Minguen_Resultats_${raceName.replace(/\s+/g, '_')}_${timestamp}.xlsx`;
  XLSX.writeFile(workbook, filename);
};