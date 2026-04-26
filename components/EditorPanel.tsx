import React, { useRef } from 'react';
import { PanelProps } from '../types';
import { Trash2, UploadCloud } from 'lucide-react';

export const EditorPanel: React.FC<PanelProps> = ({ 
  title, 
  value, 
  onChange, 
  onClear,
  onFileUpload,
  isLoading,
  onScroll, 
  scrollRef,
  className = "" 
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file && onFileUpload) {
      onFileUpload(file);
    }
    event.target.value = '';
  };

  return (
    <div className={`flex flex-col h-full ${className}`}>
      <div className="bg-slate-200 border-b border-slate-300 px-4 py-2 text-xs font-bold uppercase tracking-wider text-slate-600 flex justify-between items-center shrink-0">
        <div className="flex items-center gap-3">
          <span>{title}</span>
          {isLoading && (
            <span className="text-slate-500 text-[10px] uppercase tracking-[0.18em]">Loading…</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {onFileUpload && (
            <>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="text-slate-500 hover:text-indigo-700 transition-colors flex items-center gap-1"
                title="Upload document"
              >
                <UploadCloud size={14} />
                <span className="hidden xl:inline">Upload</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.txt"
                className="hidden"
                onChange={handleFileInputChange}
              />
            </>
          )}
          {onClear && value && value.length > 0 && (
            <button 
              onClick={onClear}
              className="text-slate-500 hover:text-red-600 transition-colors flex items-center gap-1"
              title="Clear text"
            >
              <Trash2 size={14} />
              <span className="hidden xl:inline">Clear</span>
            </button>
          )}
        </div>
      </div>
      <textarea
        ref={scrollRef as React.RefObject<HTMLTextAreaElement>}
        className="flex-1 w-full p-6 resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500/50 bg-white font-serif text-lg leading-relaxed text-slate-800 shadow-inner overflow-y-auto"
        value={value}
        onChange={(e) => onChange && onChange(e.target.value)}
        onScroll={onScroll}
        placeholder="Paste your text here or upload a PDF / DOCX document."
        spellCheck={false}
      />
    </div>
  );
};