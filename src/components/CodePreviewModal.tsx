import React, { useEffect, useState } from 'react';
import { Check, Code2, Copy, Download, Eye, FolderOpen, Trash2, X } from 'lucide-react';
import { ProjectFile } from '../types';

interface CodePreviewModalProps {
  open: boolean;
  files: ProjectFile[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onUpdateCode: (id: string, code: string) => void;
  onDeleteFile: (id: string) => void;
  onAskGenerate: () => void;
  onClose: () => void;
}

export const CodePreviewModal: React.FC<CodePreviewModalProps> = ({
  open,
  files,
  selectedId,
  onSelect,
  onUpdateCode,
  onDeleteFile,
  onAskGenerate,
  onClose,
}) => {
  const [tab, setTab] = useState<'preview' | 'code'>('preview');
  const [copied, setCopied] = useState(false);

  const activeFile = files.find((f) => f.id === selectedId) || files[0] || null;
  const isHtml = activeFile ? /\.html?$/i.test(activeFile.filename) || activeFile.language.toLowerCase() === 'html' : false;

  useEffect(() => {
    if (activeFile && !isHtml) {
      setTab('code');
    } else if (activeFile && isHtml) {
      setTab('preview');
    }
  }, [activeFile?.id, isHtml]);

  if (!open) return null;

  const handleCopy = async () => {
    if (!activeFile) return;
    await navigator.clipboard.writeText(activeFile.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    if (!activeFile) return;
    const blob = new Blob([activeFile.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#0B0813]/98 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Coding Sandbox and Live Preview"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300 border border-cyan-400/25">
            <Code2 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-white sm:text-base">
              {activeFile ? activeFile.filename : 'ShrzuProjects Sandbox'}
            </h2>
            <p className="truncate text-xs text-purple-200/65">
              Documents/ShrzuProjects · {files.length} saved {files.length === 1 ? 'file' : 'files'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isHtml && (
            <div className="hidden sm:flex items-center rounded-xl bg-white/5 p-1 border border-white/10">
              <button
                type="button"
                onClick={() => setTab('preview')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  tab === 'preview' ? 'bg-pink-500/25 text-pink-100' : 'text-purple-200/70 hover:text-white'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                Live Preview
              </button>
              <button
                type="button"
                onClick={() => setTab('code')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  tab === 'code' ? 'bg-cyan-500/20 text-cyan-100' : 'text-purple-200/70 hover:text-white'
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                Source
              </button>
            </div>
          )}

          {activeFile && (
            <>
              <button
                type="button"
                onClick={handleCopy}
                aria-label="Copy code"
                className="flex h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-medium text-purple-100 hover:bg-white/10"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                aria-label="Save file to device"
                className="flex h-10 items-center gap-1.5 rounded-xl border border-cyan-400/25 bg-cyan-500/15 px-3 text-xs font-medium text-cyan-100 hover:bg-cyan-500/25"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Save</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Sandbox"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/5 text-purple-100 hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Mobile Tab Switch */}
      {isHtml && (
        <div className="flex items-center gap-2 border-b border-white/10 px-4 py-2 sm:hidden">
          <button
            type="button"
            onClick={() => setTab('preview')}
            className={`flex-1 flex h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-medium ${
              tab === 'preview' ? 'bg-pink-500/25 text-pink-100 border border-pink-400/30' : 'bg-white/5 text-purple-200/75'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            Live Preview
          </button>
          <button
            type="button"
            onClick={() => setTab('code')}
            className={`flex-1 flex h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-medium ${
              tab === 'code' ? 'bg-cyan-500/20 text-cyan-100 border border-cyan-400/30' : 'bg-white/5 text-purple-200/75'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            Source
          </button>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Saved Files Sidebar */}
        <aside className="flex shrink-0 flex-row gap-2 overflow-x-auto border-b border-white/10 p-3 lg:w-64 lg:flex-col lg:overflow-y-auto lg:border-b-0 lg:border-r">
          <div className="hidden lg:flex items-center justify-between px-1 pb-2 text-xs text-purple-200/70">
            <span className="flex items-center gap-1.5 font-medium">
              <FolderOpen className="h-3.5 w-3.5 text-pink-300" />
              ShrzuProjects
            </span>
          </div>
          {files.map((f) => {
            const active = activeFile?.id === f.id;
            return (
              <div
                key={f.id}
                className={`group flex shrink-0 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition ${
                  active
                    ? 'border-pink-400/40 bg-pink-500/15 text-white'
                    : 'border-white/5 bg-white/[0.03] text-purple-200/75 hover:bg-white/[0.07]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(f.id)}
                  className="truncate text-left font-mono"
                >
                  {f.filename}
                </button>
                {files.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteFile(f.id)}
                    aria-label={`Delete ${f.filename}`}
                    className="opacity-60 hover:text-rose-300 hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
          <button
            type="button"
            onClick={() => {
              onClose();
              onAskGenerate();
            }}
            className="shrink-0 rounded-xl border border-dashed border-cyan-400/35 bg-cyan-500/10 px-3 py-2 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20 lg:mt-2"
          >
            + Generate with Shrzu
          </button>
        </aside>

        {/* Preview or Editor */}
        <div className="min-h-0 flex-1 bg-[#0E0A1A]">
          {!activeFile ? (
            <div className="flex h-full items-center justify-center p-6 text-center text-sm text-purple-200/70">
              Ask Shrzu to generate an HTML app, Kotlin screen, or Python script to preview it here.
            </div>
          ) : tab === 'preview' && isHtml ? (
            <iframe
              title={`Live Preview: ${activeFile.filename}`}
              srcDoc={activeFile.code}
              sandbox="allow-scripts"
              className="h-full w-full border-0 bg-white"
            />
          ) : (
            <textarea
              value={activeFile.code}
              onChange={(e) => onUpdateCode(activeFile.id, e.target.value)}
              spellCheck={false}
              aria-label="Code editor"
              className="h-full w-full resize-none bg-[#090612] p-4 font-mono text-xs leading-relaxed text-purple-100 focus:outline-none sm:text-sm"
            />
          )}
        </div>
      </div>
    </div>
  );
};
