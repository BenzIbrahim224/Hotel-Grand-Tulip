import { useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  DatabaseBackup,
  Download,
  FolderOpen,
  RotateCcw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { OrchidDatabase } from '../../types/orchid';
import {
  CsvFileKey,
  CsvImportEntry,
  importCsvFiles,
  serializeDatabaseToCsvFiles,
} from '../../utils/csvEngine';
import {
  HighlightToken,
  ParsedCAnalysis,
  tokenizeCLine,
} from '../../utils/cCodeParser';
import { hashText } from '../../utils/orchidLogic';

interface OrchidCodeStudioProps {
  sourceCode: string;
  sourceLoading: boolean;
  analysis: ParsedCAnalysis;
  db: OrchidDatabase;
  hasBackup: boolean;
  backupTime: string | null;
  onCreateBackup: () => number;
  onRestoreBackup: () => boolean;
  onImportCsvPatch: (patch: Partial<OrchidDatabase>, imported: CsvImportEntry[]) => void;
  onReloadAttachedCsv: () => void;
  onLoadSampleDemo: () => void;
  onNotify: (msg: string) => void;
}

type StudioTab = 'source' | 'csv' | 'structs' | 'hash';

const TOKEN_COLORS: Record<HighlightToken['kind'], string> = {
  plain: 'text-slate-200',
  keyword: 'text-teal-300 font-medium',
  type: 'text-sky-300',
  string: 'text-amber-200',
  comment: 'text-slate-500 italic',
  preprocessor: 'text-indigo-300',
  number: 'text-emerald-300',
  func: 'text-cyan-200',
};

const SWATCHES = [
  'bg-teal-600 text-white',
  'bg-sky-600 text-white',
  'bg-indigo-600 text-white',
  'bg-slate-600 text-white',
  'bg-emerald-700 text-white',
  'bg-amber-600 text-white',
  'bg-cyan-700 text-white',
  'bg-violet-700 text-white',
];

export function OrchidCodeStudio({
  sourceCode,
  sourceLoading,
  analysis,
  db,
  hasBackup,
  backupTime,
  onCreateBackup,
  onRestoreBackup,
  onImportCsvPatch,
  onReloadAttachedCsv,
  onLoadSampleDemo,
  onNotify,
}: OrchidCodeStudioProps) {
  const [tab, setTab] = useState<StudioTab>('source');
  const [selectedLine, setSelectedLine] = useState<number | null>(null);
  const [codeSearch, setCodeSearch] = useState('');
  const [copied, setCopied] = useState(false);

  // CSV explorer & importer
  const csvFiles = useMemo(() => serializeDatabaseToCsvFiles(db), [db]);
  const [activeCsv, setActiveCsv] = useState<CsvFileKey>('users.csv');
  const selectedCsv = csvFiles.find((f) => f.fileName === activeCsv) ?? csvFiles[0];
  const [isDraggingCsv, setIsDraggingCsv] = useState(false);
  const [lastImport, setLastImport] = useState<{
    imported: CsvImportEntry[];
    ignoredCount: number;
  } | null>(null);
  const multiFileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const singleFileInputRef = useRef<HTMLInputElement>(null);

  // Hash tester
  const [hashInput, setHashInput] = useState('Admin@123');
  const computedHash = useMemo(() => hashText(hashInput), [hashInput]);

  const codeLines = useMemo(() => sourceCode.split(/\r?\n/), [sourceCode]);

  const matchingLineNumbers = useMemo(() => {
    const q = codeSearch.trim().toLowerCase();
    if (!q) return [];
    const hits: number[] = [];
    codeLines.forEach((l, i) => {
      if (l.toLowerCase().includes(q)) hits.push(i + 1);
    });
    return hits;
  }, [codeLines, codeSearch]);

  const jumpToLine = (line: number) => {
    setTab('source');
    setSelectedLine(line);
    requestAnimationFrame(() => {
      const el = document.getElementById(`orchid-c-line-${line}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  const handleCopyC = async () => {
    try {
      await navigator.clipboard.writeText(sourceCode);
      setCopied(true);
      onNotify('Copied Hotel_management.c to clipboard.');
      setTimeout(() => setCopied(false), 1600);
    } catch {
      onNotify('Clipboard unavailable.');
    }
  };

  const handleDownloadC = () => {
    const blob = new Blob([sourceCode], { type: 'text/x-c' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'hotel.c';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadCsv = (name: string, content: string) => {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Downloaded ${name}.`);
  };

  const handleDownloadAllCsv = () => {
    csvFiles.forEach((file, index) => {
      window.setTimeout(() => {
        const blob = new Blob([file.content], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = file.fileName;
        a.click();
        URL.revokeObjectURL(url);
      }, index * 140);
    });
    onNotify('Exporting all 9 CSV files for your C program.');
  };

  const processUploadedFiles = async (
    fileList: FileList | null,
    explicitTarget?: CsvFileKey
  ) => {
    if (!fileList || fileList.length === 0) return;
    const candidates = Array.from(fileList).filter((f) => {
      if (explicitTarget) return true;
      const lower = f.name.toLowerCase();
      return lower.endsWith('.csv') || lower.endsWith('.csv.bak') || lower.endsWith('.bak');
    });

    if (candidates.length === 0) {
      onNotify('No .csv or .csv.bak files were found in that selection.');
      return;
    }

    const loaded = await Promise.all(
      candidates.map(async (f) => ({
        name: f.name,
        content: await f.text(),
      }))
    );

    const result = importCsvFiles(loaded, explicitTarget);
    if (result.imported.length === 0) {
      onNotify('Could not match those files to your 8 hotel.c CSV schemas.');
      setLastImport({ imported: [], ignoredCount: result.ignored.length });
      return;
    }

    if (result.patch.users && result.patch.users.length === 0) {
      delete result.patch.users;
      onNotify('Skipped empty users.csv so at least one login account remains.');
    }

    onImportCsvPatch(result.patch, result.imported);
    setActiveCsv(result.imported[0].target);
    setLastImport({
      imported: result.imported,
      ignoredCount: result.ignored.length,
    });
  };

  const totalCsvBytes = csvFiles.reduce((s, f) => s + f.bytes, 0);

  return (
    <div className="space-y-6">
      {/* Real Parsed Code Metrics */}
      <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="px-5 py-4">
          <p className="text-xs text-slate-500">Attached source</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {analysis.totalLines}
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            {analysis.codeLines} code · {analysis.commentLines} comment lines
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-slate-500">C Structs</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {analysis.structs.length}
          </p>
          <p className="text-xs text-slate-500 truncate">
            User, Room, Booking, Order, Feedback…
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-slate-500">Functions</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {analysis.functions.length}
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            {analysis.defines.length} #define constants
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs text-slate-500">CSV Data Tables</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {csvFiles.length} files
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            {(totalCsvBytes / 1024).toFixed(2)} KB total live
          </p>
        </div>
        <div className="px-5 py-4 col-span-2 lg:col-span-1">
          <p className="text-xs text-slate-500">Backup snapshot</p>
          <p className="mt-1 text-lg font-semibold font-mono text-slate-900">
            {hasBackup ? '*.csv.bak' : 'None yet'}
          </p>
          <p className="text-xs text-slate-500 truncate">
            {hasBackup ? `Saved ${backupTime}` : 'Create in CSV tab'}
          </p>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto max-w-full">
        {(
          [
            { id: 'source', label: 'Your hotel.c Source' },
            { id: 'csv', label: `${csvFiles.length} Live CSV Files & Backup` },
            { id: 'structs', label: 'Struct Memory Layouts' },
            { id: 'hash', label: 'FNV-1a Hash Tester' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
              tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: FULL SOURCE CODE */}
      {tab === 'source' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
            <div className="p-4 space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-900">Code Outline</h3>
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={codeSearch}
                  onChange={(e) => setCodeSearch(e.target.value)}
                  placeholder="Find in hotel.c..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-slate-200 rounded-md focus:border-teal-600 focus:outline-none"
                />
              </div>
              {codeSearch.trim() && (
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="tabular-nums">{matchingLineNumbers.length} line(s)</span>
                  {matchingLineNumbers.length > 0 && (
                    <button
                      type="button"
                      onClick={() => jumpToLine(matchingLineNumbers[0])}
                      className="text-teal-700 font-medium hover:underline"
                    >
                      Jump L{matchingLineNumbers[0]}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="p-4 space-y-1.5 max-h-48 overflow-y-auto">
              <p className="text-xs font-medium text-slate-500">
                Structs ({analysis.structs.length})
              </p>
              {analysis.structs.map((st) => (
                <button
                  key={`${st.name}-${st.line}`}
                  type="button"
                  onClick={() => jumpToLine(st.line)}
                  className="w-full flex justify-between text-left px-2 py-1 rounded text-xs hover:bg-slate-100 font-mono"
                >
                  <span className="text-slate-800 truncate">{st.name}</span>
                  <span className="text-slate-400 tabular-nums ml-2 shrink-0">
                    {st.totalSize}B · L{st.line}
                  </span>
                </button>
              ))}
            </div>

            <div className="p-4 space-y-1 max-h-80 overflow-y-auto">
              <p className="text-xs font-medium text-slate-500">
                Functions ({analysis.functions.length})
              </p>
              {analysis.functions.map((fn) => (
                <button
                  key={`${fn.name}-${fn.line}`}
                  type="button"
                  onClick={() => jumpToLine(fn.line)}
                  className="w-full flex justify-between text-left px-2 py-1 rounded text-xs hover:bg-slate-100 font-mono"
                >
                  <span className="text-slate-700 truncate">{fn.name}()</span>
                  <span className="text-slate-400 tabular-nums ml-2 shrink-0">L{fn.line}</span>
                </button>
              ))}
            </div>
          </aside>

          <div className="lg:col-span-9 bg-slate-950 border border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="text-white">
                Hotel_management.c{' '}
                <span className="text-slate-400">
                  · {codeLines.length} lines · gcc hotel.c -o hotel
                </span>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyC}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-slate-200 border border-slate-700 rounded hover:bg-slate-800"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadC}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-slate-200 border border-slate-700 rounded hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download .c
                </button>
              </div>
            </div>

            {sourceLoading ? (
              <div className="p-12 text-center font-mono text-xs text-slate-400">
                Loading attached C source file…
              </div>
            ) : (
              <div className="max-h-[620px] overflow-auto terminal-scroll py-3 font-mono text-xs leading-6">
                <table className="w-full border-collapse">
                  <tbody>
                    {codeLines.map((line, i) => {
                      const no = i + 1;
                      const isHit =
                        codeSearch.trim().length > 0 &&
                        line.toLowerCase().includes(codeSearch.trim().toLowerCase());
                      const tokens = tokenizeCLine(line);
                      return (
                        <tr
                          key={no}
                          id={`orchid-c-line-${no}`}
                          onClick={() => setSelectedLine(no)}
                          className={
                            selectedLine === no
                              ? 'bg-teal-900/55'
                              : isHit
                                ? 'bg-amber-900/35'
                                : 'hover:bg-slate-900/60'
                          }
                        >
                          <td className="select-none text-right pr-4 pl-4 text-slate-500 w-12 align-top tabular-nums">
                            {no}
                          </td>
                          <td className="pr-6 whitespace-pre">
                            {tokens.length === 0
                              ? '\u00A0'
                              : tokens.map((tok, ti) => (
                                  <span key={ti} className={TOKEN_COLORS[tok.kind]}>
                                    {tok.text}
                                  </span>
                                ))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: 8 LIVE CSV FILES & BACKUP/RESTORE */}
      {tab === 'csv' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-slate-900">
                Atomic CSV Storage &amp; .bak Backup / Restore
              </h2>
              <p className="text-xs text-slate-600">
                Pre-loaded directly from your attached CSV files. Matches <span className="font-mono">openSave()</span> / <span className="font-mono">closeSave()</span> (<span className="font-mono">*.csv.tmp → rename()</span>) and updates all {csvFiles.length} tables live.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onLoadSampleDemo}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-teal-800 border border-teal-200 bg-teal-50/70 rounded-lg hover:bg-teal-100/70 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Load Sample Demo
              </button>
              <button
                type="button"
                onClick={() => {
                  onReloadAttachedCsv();
                  onNotify('Reloaded your original attached CSV files.');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Reload Attached CSVs
              </button>
              <button
                type="button"
                onClick={handleDownloadAllCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Export All {csvFiles.length} CSVs
              </button>
              <button
                type="button"
                onClick={() => {
                  onCreateBackup();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <DatabaseBackup className="h-3.5 w-3.5" />
                Create *.csv.bak Backup
              </button>
              <button
                type="button"
                disabled={!hasBackup}
                onClick={() => {
                  onRestoreBackup();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restore From Backup
              </button>
            </div>
          </div>

          {/* Drag-and-drop / multi-file / folder importer */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingCsv(true);
            }}
            onDragLeave={() => setIsDraggingCsv(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingCsv(false);
              void processUploadedFiles(e.dataTransfer.files);
            }}
            className={`rounded-xl border border-dashed p-5 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
              isDraggingCsv
                ? 'border-teal-600 bg-teal-50/60'
                : 'border-slate-300 bg-white'
            }`}
          >
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-slate-900">
                Import Your Own C Database CSV Files
              </h3>
              <p className="text-xs text-slate-600">
                Drop your <span className="font-mono">.csv</span> (or <span className="font-mono">.csv.bak</span>) files here, select multiple files, or pick your entire C project folder. Tables auto-match by filename or header row, stay saved in your browser, and save a <span className="font-mono">.bak</span> restore point first.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <input
                ref={multiFileInputRef}
                type="file"
                multiple
                accept=".csv,.bak,.txt"
                className="hidden"
                onChange={(e) => {
                  void processUploadedFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <input
                ref={folderInputRef}
                type="file"
                multiple
                webkitdirectory=""
                className="hidden"
                onChange={(e) => {
                  void processUploadedFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <input
                ref={singleFileInputRef}
                type="file"
                accept=".csv,.bak,.txt"
                className="hidden"
                onChange={(e) => {
                  void processUploadedFiles(e.target.files, selectedCsv.fileName);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => multiFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                Select CSV Files
              </button>
              <button
                type="button"
                onClick={() => folderInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 border border-slate-300 bg-white rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                Pick Project Folder
              </button>
            </div>
          </div>

          {lastImport && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 flex items-start justify-between gap-4 text-xs">
              <div className="space-y-1">
                {lastImport.imported.length > 0 ? (
                  <>
                    <p className="font-semibold text-teal-800">
                      Imported {lastImport.imported.length} CSV table
                      {lastImport.imported.length === 1 ? '' : 's'} into the live app
                      {lastImport.ignoredCount > 0
                        ? ` · ${lastImport.ignoredCount} unrelated file(s) skipped`
                        : ''}
                    </p>
                    <p className="font-mono text-[11px] text-slate-600 tabular-nums">
                      {lastImport.imported
                        .map(
                          (item) =>
                            `${item.target}: ${item.rows} rows${
                              item.skipped > 0 ? ` (${item.skipped} skipped)` : ''
                            }`
                        )
                        .join(' · ')}
                    </p>
                  </>
                ) : (
                  <p className="font-medium text-rose-700">
                    No matching hotel.c CSV headers or filenames were found ({lastImport.ignoredCount} file(s) checked). Use &quot;Replace File&quot; inside the viewer to force-load a renamed CSV.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setLastImport(null)}
                className="text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
                aria-label="Dismiss import summary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
              {csvFiles.map((f) => {
                const active = f.fileName === selectedCsv.fileName;
                return (
                  <button
                    key={f.fileName}
                    type="button"
                    onClick={() => setActiveCsv(f.fileName)}
                    className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                      active ? 'bg-slate-900 text-white' : 'hover:bg-slate-50 text-slate-900'
                    }`}
                  >
                    <div className="flex items-baseline justify-between text-xs font-mono">
                      <span className="font-semibold">{f.fileName}</span>
                      <span className={`tabular-nums ${active ? 'text-teal-300' : 'text-slate-500'}`}>
                        {f.records} rows · {f.bytes} B
                      </span>
                    </div>
                    <p
                      className={`text-[11px] mt-0.5 truncate ${
                        active ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {f.cMacro} · {f.description}
                    </p>
                  </button>
                );
              })}
            </aside>

            <div className="lg:col-span-8 bg-slate-950 border border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                <span className="text-white">
                  {selectedCsv.fileName}{' '}
                  <span className="text-slate-400 tabular-nums">
                    ({selectedCsv.records} records · {selectedCsv.bytes} bytes)
                  </span>
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => singleFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-teal-200 border border-teal-700/70 rounded hover:bg-teal-900/40 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Replace File
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadCsv(selectedCsv.fileName, selectedCsv.content)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-slate-200 border border-slate-700 rounded hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download CSV
                  </button>
                </div>
              </div>
              <pre className="p-4 max-h-[500px] overflow-auto terminal-scroll font-mono text-[11px] leading-6 text-emerald-200">
                {selectedCsv.content}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: STRUCT MEMORY LAYOUTS */}
      {tab === 'structs' && (
        <div className="space-y-5">
          {analysis.structs.map((st) => (
            <section
              key={`${st.name}-${st.line}`}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold font-mono text-slate-900">
                    typedef struct {st.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Line {st.line} · {st.alignment}-byte alignment (64-bit estimate)
                  </p>
                </div>
                <span className="text-sm font-mono text-teal-700 font-semibold tabular-nums">
                  sizeof({st.name}) ≈ {st.totalSize} bytes
                </span>
              </div>

              <div className="flex w-full h-9 rounded-lg overflow-hidden border border-slate-200">
                {st.fields.map((f, idx) => {
                  const pct = Math.max(1.2, (f.size / st.totalSize) * 100);
                  return (
                    <div
                      key={`${f.name}-${f.offset}`}
                      style={{ width: `${pct}%` }}
                      title={`${f.name} (${f.cType}) — offset +${f.offset}, ${f.size}B`}
                      className={`${
                        f.isPadding ? 'bg-slate-200 text-slate-600' : SWATCHES[idx % SWATCHES.length]
                      } flex items-center justify-center px-1 text-[10px] font-mono truncate border-r border-white/25 last:border-r-0`}
                    >
                      {pct >= 8 ? f.name.replace(/\[.*\]/, '') : ''}
                    </div>
                  );
                })}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse font-mono">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-slate-500 font-sans">
                      <th className="py-2 pr-4 font-medium">Field</th>
                      <th className="py-2 pr-4 font-medium">Type</th>
                      <th className="py-2 pr-4 font-medium text-right">Offset</th>
                      <th className="py-2 font-medium text-right">Size (B)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {st.fields.map((f) => (
                      <tr
                        key={`${f.name}-${f.offset}`}
                        className={f.isPadding ? 'bg-slate-50 text-slate-400 italic' : 'text-slate-800'}
                      >
                        <td className="py-2 pr-4">{f.name}</td>
                        <td className="py-2 pr-4 text-slate-500">{f.cType}</td>
                        <td className="py-2 pr-4 text-right">+{f.offset}</td>
                        <td className="py-2 text-right font-medium">{f.size}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}

      {/* TAB 4: FNV-1A HASH TESTER */}
      {tab === 'hash' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Salted 64-bit FNV-1a Hash Visualizer
              </h2>
              <p className="text-slate-500 mt-1">
                Bit-for-bit match with <span className="font-mono">hashText()</span> in your C program using offset <span className="font-mono">1469598103934665603ULL</span>, prime <span className="font-mono">1099511628211ULL</span>, and salt <span className="font-mono">&quot;GIO$2026&quot;</span>.
              </p>
            </div>
            <div>
              <label htmlFor="fnv-input" className="block text-slate-600 mb-1">
                Input plaintext (password or lowercased security answer)
              </label>
              <input
                id="fnv-input"
                type="text"
                value={hashInput}
                onChange={(e) => setHashInput(e.target.value)}
                className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {['Admin@123', 'Manager@123', 'Reception@123', 'Guest@123', 'orchid'].map(
                (sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setHashInput(sample)}
                    className="px-2.5 py-1 font-mono border border-slate-200 rounded-md hover:bg-slate-50 text-slate-700"
                  >
                    {sample}
                  </button>
                )
              )}
            </div>
            <div className="p-4 bg-slate-950 text-emerald-300 rounded-lg font-mono">
              <p className="text-[11px] text-slate-400 mb-1">
                hashText(&quot;{hashInput}&quot;) → %016llx
              </p>
              <p className="text-lg font-semibold tracking-wider">{computedHash}</p>
            </div>
          </section>

          <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                Compare Against Stored users.csv Hashes
              </h3>
            </div>
            <div className="divide-y divide-slate-100 text-xs font-mono">
              {db.users.map((u) => {
                const pwMatch = u.passwordHash === computedHash;
                const ansMatch = u.securityAnswerHash === computedHash;
                return (
                  <div
                    key={u.username}
                    className={`px-5 py-3 flex items-center justify-between gap-2 ${
                      pwMatch || ansMatch ? 'bg-emerald-50/70' : ''
                    }`}
                  >
                    <div>
                      <span className="font-semibold text-slate-900">{u.username}</span>
                      <p className="text-[11px] text-slate-500">{u.passwordHash}</p>
                    </div>
                    <span
                      className={`font-sans text-xs font-medium ${
                        pwMatch || ansMatch ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    >
                      {pwMatch
                        ? 'Password match'
                        : ansMatch
                          ? 'Security answer match'
                          : 'No match'}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
