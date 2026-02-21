
import React, { useState } from 'react';
import { Copy, Check, ExternalLink } from 'lucide-react';

interface CodeViewerProps {
  code: string;
}

const CodeViewer: React.FC<CodeViewerProps> = ({ code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden shadow-2xl">
      <div className="px-6 py-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5">
            <div className="w-3 h-3 rounded-full bg-red-500/80" />
            <div className="w-3 h-3 rounded-full bg-amber-500/80" />
            <div className="w-3 h-3 rounded-full bg-emerald-500/80" />
          </div>
          <span className="ml-4 text-sm font-medium text-slate-400 code-font">AppReplica.tsx</span>
        </div>
        <button
          onClick={handleCopy}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors text-sm"
        >
          {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
          {copied ? 'Copied!' : 'Copy Code'}
        </button>
      </div>
      <div className="flex-1 overflow-auto p-6 code-font text-sm leading-relaxed whitespace-pre text-slate-300">
        {code.split('\n').map((line, i) => (
          <div key={i} className="flex gap-6 group">
            <span className="w-8 text-right text-slate-600 select-none group-hover:text-slate-400">{i + 1}</span>
            <span className="flex-1">
              {line.split(/([{}()[\]<>=+\-*/&|!?:;,.])/).map((part, j) => {
                let color = 'text-slate-300';
                if (/^import|export|const|let|function|return|if|else|interface|enum|type|async|await$/.test(part)) color = 'text-purple-400';
                if (/^[A-Z][a-zA-Z]*$/.test(part)) color = 'text-blue-400';
                if (/^['"`]/.test(part)) color = 'text-amber-200';
                return <span key={j} className={color}>{part}</span>;
              })}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default CodeViewer;
