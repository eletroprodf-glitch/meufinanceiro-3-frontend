
import React from 'react';
import LoadingSpinner from './icons/LoadingSpinner';

interface ResultDisplayProps {
  result: string;
  isLoading: boolean;
  error: string | null;
}

const ResultDisplay: React.FC<ResultDisplayProps> = ({ result, isLoading, error }) => {
  const renderContent = () => {
    if (isLoading) {
      return (
        <div className="flex flex-col items-center justify-center text-slate-400">
          <LoadingSpinner className="w-10 h-10 animate-spin text-sky-500" />
          <p className="mt-4 text-lg">A IA está pensando...</p>
          <p className="text-sm">Isso pode levar alguns segundos.</p>
        </div>
      );
    }
    if (error) {
      return (
        <div className="flex flex-col items-center justify-center text-center">
            <span className="text-3xl mb-2">😟</span>
            <p className="text-red-400 font-semibold">Ocorreu um Erro</p>
            <p className="text-red-400 mt-2 text-sm">{error}</p>
        </div>
      );
    }
    if (result) {
      return (
        <div className="prose prose-invert prose-p:text-slate-300 prose-headings:text-slate-100 whitespace-pre-wrap">
            {result}
        </div>
      );
    }
    return (
        <div className="text-center text-slate-500">
            <p className="text-xl">Seu texto gerado aparecerá aqui.</p>
            <p>Comece digitando um prompt acima.</p>
        </div>
    );
  };

  return (
    <div className="mt-4 border-t border-slate-700">
      <div className="p-6 sm:p-8 min-h-[250px] flex items-center justify-center">
        {renderContent()}
      </div>
    </div>
  );
};

export default ResultDisplay;
