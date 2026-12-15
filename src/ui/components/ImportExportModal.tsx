import { useState } from 'react';
import type { FormatId, MindMapFormatAdapter } from '../../patterns/adapter/FormatAdapter';

interface ImportExportModalProps {
  formats: MindMapFormatAdapter[];
  onExport: (format: FormatId) => string;
  onImport: (format: FormatId, raw: string) => void;
  onClose: () => void;
}

export function ImportExportModal({
  formats,
  onExport,
  onImport,
  onClose,
}: ImportExportModalProps) {
  const [mode, setMode] = useState<'export' | 'import'>('export');
  const [format, setFormat] = useState<FormatId>('json');
  const [importText, setImportText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const activeAdapter = formats.find((f) => f.id === format) ?? formats[0];
  const exportedText = mode === 'export' ? onExport(format) : '';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(exportedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setError('Clipboard permission unavailable in this browser.');
    }
  };

  const handleDownload = () => {
    const blob = new Blob([exportedText], { type: activeAdapter.mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mindmap${activeAdapter.extension}`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportSubmit = () => {
    setError(null);
    try {
      onImport(format, importText);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed.');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Import / Export (Adapter Pattern)</h2>
          <button className="btn" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="modal-body">
          <div className="tab-bar">
            <button
              className={`tab-btn ${mode === 'export' ? 'active' : ''}`}
              onClick={() => {
                setMode('export');
                setError(null);
              }}
            >
              Export
            </button>
            <button
              className={`tab-btn ${mode === 'import' ? 'active' : ''}`}
              onClick={() => {
                setMode('import');
                setImportText(onExport(format));
                setError(null);
              }}
            >
              Import
            </button>
          </div>

          <div className="tab-bar">
            {formats.map((adapter) => (
              <button
                key={adapter.id}
                className={`tab-btn ${format === adapter.id ? 'active' : ''}`}
                onClick={() => {
                  setFormat(adapter.id);
                  if (mode === 'import') {
                    setImportText(onExport(adapter.id));
                  }
                  setError(null);
                }}
              >
                {adapter.label} ({adapter.extension})
              </button>
            ))}
          </div>

          {mode === 'export' ? (
            <textarea className="code-area" readOnly value={exportedText} />
          ) : (
            <textarea
              className="code-area"
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={`Paste ${activeAdapter.label} content here…`}
            />
          )}

          {error && (
            <div style={{ color: '#dc2626', fontSize: 12.5, fontWeight: 500 }}>{error}</div>
          )}
        </div>

        <div className="modal-footer">
          {mode === 'export' ? (
            <>
              <button className="btn" onClick={handleCopy}>
                {copied ? 'Copied!' : 'Copy'}
              </button>
              <button className="btn btn-primary" onClick={handleDownload}>
                Download {activeAdapter.extension}
              </button>
            </>
          ) : (
            <button className="btn btn-primary" onClick={handleImportSubmit}>
              Import as {activeAdapter.label}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
