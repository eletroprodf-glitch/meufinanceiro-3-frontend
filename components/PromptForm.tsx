
import React from 'react';
import { Tone, Format } from '../types';
import SparklesIcon from './icons/SparklesIcon';

interface PromptFormProps {
  prompt: string;
  setPrompt: (prompt: string) => void;
  tone: Tone;
  setTone: (tone: Tone) => void;
  format: Format;
  setFormat: (format: Format) => void;
  isLoading: boolean;
  onSubmit: () => void;
}

const PromptForm: React.FC<PromptFormProps> = ({
  prompt,
  setPrompt,
  tone,
  setTone,
  format,
  setFormat,
  isLoading,
  onSubmit,
}) => {
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      onSubmit();
    }
  };

  return (
    <div className="p-6 sm:p-8">
      <div className="flex flex-col gap-6">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Digite sua ideia, tópico ou rascunho aqui... (Ctrl+Enter para enviar)"
          className="w-full min-h-[150px] p-4 bg-slate-900 border border-slate-700 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none transition-shadow text-slate-200 placeholder-slate-500 resize-y"
          disabled={isLoading}
        />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="tone" className="block text-sm font-medium text-slate-400 mb-2">
              Tom
            </label>
            <select
              id="tone"
              value={tone}
              onChange={(e) => setTone(e.target.value as Tone)}
              className="w-full p-3 bg-slate-900 border border-slate-700 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none transition-shadow appearance-none"
              disabled={isLoading}
            >
              {Object.values(Tone).map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="format" className="block text-sm font-medium text-slate-400 mb-2">
              Formato
            </label>
            <select
              id="format"
              value={format}
              onChange={(e) => setFormat(e.target.value as Format)}
              className="w-full p-3 bg-slate-900 border border-slate-700 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none transition-shadow appearance-none"
              disabled={isLoading}
            >
              {Object.values(Format).map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
          </div>
        </div>
        <button
          onClick={onSubmit}
          disabled={isLoading || !prompt.trim()}
          className="w-full flex items-center justify-center gap-2 bg-sky-600 hover:bg-sky-500 disabled:bg-slate-700 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-bold py-3 px-4 rounded-lg transition-all duration-300 transform hover:scale-105 disabled:scale-100"
        >
          {isLoading ? 'Gerando...' : 'Gerar Texto'}
          {!isLoading && <SparklesIcon className="w-5 h-5" />}
        </button>
      </div>
    </div>
  );
};

export default PromptForm;
