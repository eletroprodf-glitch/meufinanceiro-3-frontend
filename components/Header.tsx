
import React from 'react';
import SparklesIcon from './icons/SparklesIcon';

const Header: React.FC = () => {
  return (
    <header className="text-center">
      <div className="flex items-center justify-center gap-3">
        <SparklesIcon className="w-8 h-8 text-sky-400" />
        <h1 className="text-4xl sm:text-5xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-sky-400 to-emerald-400">
          Assistente de Escrita
        </h1>
      </div>
      <p className="mt-3 text-lg text-slate-400">
        Dê vida às suas ideias com o poder da IA.
      </p>
    </header>
  );
};

export default Header;
