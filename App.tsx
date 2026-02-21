import { generateInsight } from "./services/generateInsight";
import { auth } from "./firebase";
import { onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut } from "firebase/auth";
import { loadUserData, saveUserData } from "./firestoreRepo";
import React, { useState, useEffect, createContext, useContext, useMemo, useRef } from 'react';
import { 
  LayoutDashboard, Wallet, FileText, Settings as SettingsIcon, Plus, LogOut,
  TrendingUp, TrendingDown, Trash2, Download, HandCoins, CheckCircle2,
  Clock, DollarSign, Phone, X, Zap, MessageCircle, Calendar as CalendarIcon,
  ChevronRight, MapPin, ClipboardList, Gavel, ShieldCheck, ReceiptText,
  BadgeDollarSign, BrainCircuit, Target, Loader2, Users, Bell, Send,
  Search, Kanban, UserPlus, Info, ArrowRightLeft, History, FileSpreadsheet,
  UserCheck, AlertCircle, MapPinned, UserSearch, Briefcase, User as UserIcon,
  Sparkles, Copy, Share2, Lightbulb, UploadCloud
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { jsPDF } from 'jspdf';
import { format, addMonths, subMonths, subDays } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { HfInference } from "@huggingface/inference";
import { 
  Transaction, Budget, UserSettings, TransactionType, Loan, 
  BudgetStatus, LoanPayment, BudgetItem,
  Contact, Activity, PipelineStage, AnalysisResult, User, UserData
} from './types';


// --- Utils ---

const normalizeCpf = (cpf: string) => cpf.replace(/\D/g, '');
const normalizeString = (str: string) => str.toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

// --- Data Persistence ---
const defaultSettings: UserSettings = { 
  companyName: 'Meu Negócio', 
  companyLogo: '',
  email: 'contato@email.com', phone: '(00) 00000-0000',
  address: 'Sua Rua, 123', cnpj: '00.000.000/0001-00',
  pricePerKm: 3.50, baseServiceFee: 150.00, monthlyGoal: 10000.00,
  pdfValidityDays: 15,
  pdfPaymentTerms: '50% de entrada e 50% na conclusão.',
  pdfExecutionTerms: 'A combinar após aprovação.',
  pdfReceiptText: `Recebemos de {CLIENTE_NOME}, portador(a) do CPF/CNPJ nº {CLIENTE_CPF}, a importância de R$ {VALOR_PAGO}, referente ao pagamento parcial/total dos serviços prestados conforme orçamento nº {ORCAMENTO_ID}.`,
  pdfContractClause1: `O presente contrato tem por objeto a prestação de serviços discriminada no orçamento nº {ORCAMENTO_ID}, que passa a ser parte integrante deste instrumento, detalhando os seguintes itens: {LISTA_ITENS}.`,
  pdfContractClause2: `A CONTRATADA se compromete a executar os serviços com a devida diligência e técnica, utilizando materiais de boa qualidade, respeitando os prazos acordados e fornecendo toda a mão de obra necessária para a completa execução do objeto.`,
  pdfContractClause3: `O CONTRATANTE se obriga a efetuar o pagamento do valor acordado na forma e prazo estipulados, fornecer todas as informações necessárias para a execução dos serviços e garantir o acesso da equipe da CONTRATADA ao local de execução, quando aplicável.`,
  pdfContractClause4: `Pela prestação dos serviços, o CONTRATANTE pagará à CONTRATADA o valor total de R$ {VALOR_TOTAL}. O pagamento será realizado conforme as condições estabelecidas no orçamento (proposta).`,
  pdfContractClause5: `O prazo para a execução dos serviços será estipulado em comum acordo entre as partes após a aprovação desta proposta e a confirmação do pagamento inicial. O presente contrato vigerá da data de sua assinatura até a conclusão e quitação total dos serviços.`,
  pdfContractClause6: `O contrato poderá ser rescindido por qualquer das partes mediante comunicação por escrito com 15 dias de antecedência. Em caso de rescisão por parte do CONTRATANTE, serão devidos os valores correspondentes aos serviços já executados até a data da notificação.`,
  pdfContractClause7: `Para dirimir quaisquer controvérsias oriundas do CONTRATO, as partes elegem o foro da comarca de {FORO_CIDADE}.`
};

const getInitialUserData = (): UserData => ({
  transactions: [],
  budgets: [],
  loans: [],
  contacts: [],
  activities: [],
  settings: defaultSettings,
});

const loadUsers = (): { [key: string]: User } => {
  const usersJson = localStorage.getItem('users');
  return usersJson ? JSON.parse(usersJson) : {};
};

const saveUsers = (users: { [key: string]: User }) => {
  localStorage.setItem('users', JSON.stringify(users));
};

// --- Context ---
const AppContext = createContext<{
  transactions: Transaction[];
  budgets: Budget[];
  loans: Loan[];
  contacts: Contact[];
  activities: Activity[];
  settings: UserSettings;
  addTransaction: (t: Omit<Transaction, 'id' | 'date'>) => void;
  deleteTransaction: (id: string) => void;
  addBudget: (b: Omit<Budget, 'id' | 'date' | 'paidAmount' | 'status'>) => void;
  updateBudgetStatus: (id: string, status: BudgetStatus) => void;
  deleteBudget: (id: string) => void;
  registerBudgetPayment: (id: string, amount: number) => void;
  addLoan: (l: Omit<Loan, 'id' | 'payments' | 'installmentsPaid' | 'status' | 'nextDueDate' | 'startDate'>) => void;
  payLoanInstallment: (loanId: string, amount: number, type: 'INTEREST' | 'PRINCIPAL' | 'FULL') => void;
  deleteLoan: (id: string) => void;
  addContact: (c: Omit<Contact, 'id' | 'createdAt' | 'updatedAt' | 'nameNormalized' | 'cpfNormalized'>) => Promise<string>;
  updateContact: (id: string, updates: Partial<Contact>) => void;
  addActivity: (a: Omit<Activity, 'id' | 'createdAt'>) => void;
  updateSettings: (s: Partial<UserSettings>) => void;
} | null>(null);

const App: React.FC = () => {
  const [firebaseUser, setFirebaseUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setLoading(false);
    });

    return () => unsubscribe();

  }, []);

  const handleLogout = async () => {
    await signOut(auth);
  };

  if (loading) {
    return (
      <div className="mobile-viewport bg-slate-950 flex items-center justify-center text-white">
        <Loader2 className="animate-spin" />
      </div>
    );
  }

  if (!firebaseUser) {
    return <LoginScreen />;
  }

  return (
    <AppContent
      currentUser={firebaseUser.uid}
      onLogout={handleLogout}
    />
  );
};
const LoginScreen: React.FC = () => {
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    try {
      if (isRegister) {
        await createUserWithEmailAndPassword(auth, email, password);
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="mobile-viewport bg-slate-950 flex flex-col items-center justify-center p-8">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-sm"
      >
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-indigo-600 rounded-3xl mb-4 shadow-lg shadow-indigo-500/30">
            <Zap className="text-white w-8 h-8" />
          </div>
          <h1 className="text-3xl font-black text-white tracking-tighter">
            MeuFinanceiro Pro
          </h1>
          <p className="text-slate-500 mt-1">
            Acesse sua conta para continuar.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <InputLabel label="E-mail" type="email" value={email} onChange={setEmail} />
          <InputLabel label="Senha" type="password" value={password} onChange={setPassword} />

          {error && (
            <p className="text-rose-500
 text-sm text-center font-bold">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="w-full bg-indigo-600 p-5 rounded-2xl text-white font-black text-sm uppercase tracking-widest shadow-xl active:scale-95 transition-transform"
          >
            {isRegister ? 'CADASTRAR E ENTRAR' : 'ENTRAR'}
          </button>

          <button
            type="button"
            onClick={() => setIsRegister(!isRegister)}
            className="w-full text-center text-slate-500 text-sm"
          >
            {isRegister ? 'Já tem uma conta?' : 'Não tem uma conta?'}{' '}
            <span className="font-bold text-indigo-400">
              {isRegister ? 'Faça login' : 'Cadastre-se'}
            </span>
          </button>
        </form>
      </motion.div>
    </div>
  );
};
const AppContent: React.FC<{ currentUser: string; onLogout: () => void }> = ({ currentUser, onLogout }) => {
  const [activeScreen, setActiveScreen] = useState('dashboard');
const [prompt,setPrompt] = useState("");
const [insight,setInsight] = useState("");
const [loadingAI,setLoadingAI] = useState(false);
const gerarInsight = async () => {

setLoadingAI(true);

try{

const res = await fetch("https://meuapp-api.vercel.app/api/insight",{

method:"POST",

headers:{
"Content-Type":"application/json"
},

body: JSON.stringify({
prompt
})

});

const data = await res.json();

setInsight(data.result);

}catch(e){

console.log(e);

}

setLoadingAI(false);

};

  const [userData, setUserData] = useState<UserData>(() => {
    const users = loadUsers();
    return users[currentUser]?.data || getInitialUserData();
  });
  
  const { transactions, budgets, loans, contacts, activities, settings } = userData;

 useEffect(() => {
  const unsubscribe = onAuthStateChanged(auth, (user) => {
  });
const gerarInsight = async () => {

if(!prompt.trim()){

alert("Digite algo para IA");

return;

}

setLoadingAI(true);

try{

const resposta = await fetch(
"https://meuapp-api.vercel.app/api/insight",
{

method:"POST",

headers:{
"Content-Type":"application/json"
},

body:JSON.stringify({

prompt

})

}

);

const data = await resposta.json();

setInsight(data.text);

}catch{

setInsight("Erro ao gerar insight");

}

setLoadingAI(false);

};


  return () => unsubscribe();
}, []);

  
  const addTransaction = (t: Omit<Transaction, 'id' | 'date'>) => {
    const newTransaction: Transaction = {
      ...t,
      id: `trans_${Date.now()}`,
      date: new Date().toISOString(),
    };
    setUserData(prev => ({ ...prev, transactions: [newTransaction, ...prev.transactions]}));
  };

  const deleteTransaction = (id: string) => {
    setUserData(prev => ({ ...prev, transactions: prev.transactions.filter(t => t.id !== id)}));
  };
  
  const addContact = (c: any): Promise<string> => {
    const newContact: Contact = {
      ...c,
      id: `contact_${Date.now()}`,
      nameNormalized: normalizeString(c.name),
      cpfNormalized: c.cpf ? normalizeCpf(c.cpf) : undefined,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setUserData(prev => ({ ...prev, contacts: [newContact, ...prev.contacts]}));
    return Promise.resolve(newContact.id);
  };
  
  const updateContact = (id: string, updates: Partial<Contact>) => {
    setUserData(prev => ({ ...prev, contacts: prev.contacts.map(c => c.id === id ? { ...c, ...updates, updatedAt: new Date().toISOString() } : c)}));
  };

  const addActivity = (a: any) => {
    const newActivity: Activity = {
      ...a,
      id: `act_${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    setUserData(prev => ({ ...prev, activities: [newActivity, ...prev.activities]}));
  };
  
  const addBudget = (b: Omit<Budget, 'id' | 'date' | 'paidAmount' | 'status'>) => {
    const sequentialId = `ORC-${(userData.budgets.length + 1).toString().padStart(4, '0')}`;
    const newBudget: Budget = {
      ...b,
      id: sequentialId,
      paidAmount: 0,
      status: 'PENDING',
      date: new Date().toISOString(),
    };
    setUserData(prev => ({ ...prev, budgets: [newBudget, ...prev.budgets]}));
  };
  
  const updateBudgetStatus = (id: string, status: BudgetStatus) => {
    setUserData(prev => ({ ...prev, budgets: prev.budgets.map(b => b.id === id ? { ...b, status } : b)}));
  };
  
  const registerBudgetPayment = (id: string, amount: number) => {
    let budgetClientName = 'N/A';
    const updatedBudgets = userData.budgets.map(b => {
      if (b.id === id) {
        budgetClientName = b.clientName;
        return { ...b, paidAmount: b.paidAmount + amount };
      }
      return b;
    });
    setUserData(prev => ({...prev, budgets: updatedBudgets}));
    addTransaction({ description: `RECEB. ORÇAMENTO: ${budgetClientName}`, amount, type: 'INCOME', category: 'Vendas' });
  };
  
  const deleteBudget = (id: string) => {
    setUserData(prev => ({ ...prev, budgets: prev.budgets.filter(b => b.id !== id)}));
  };
  
  const addLoan = (l: any) => {
    const newLoan: Loan = { 
      ...l, 
      id: `EMP-${(userData.loans.length + 1).toString().padStart(4, '0')}`, 
      payments: [], 
      installmentsPaid: 0, 
      status: 'ACTIVE', 
      nextDueDate: l.firstPaymentDate, 
      startDate: new Date().toISOString() 
    };
    setUserData(prev => ({...prev, loans: [newLoan, ...prev.loans]}));
    addTransaction({ description: `SAÍDA EMPRÉSTIMO: ${l.clientName}`, amount: l.capital, type: 'EXPENSE', category: 'Crédito' });
  };
  
  const payLoanInstallment = (loanId: string, amount: number, type: 'INTEREST' | 'PRINCIPAL' | 'FULL') => {
    const updatedLoans = userData.loans.map(loan => {
      if (loan.id === loanId) {
        const newPayment: LoanPayment = { id: `payment_${Date.now()}`, date: new Date().toISOString(), amount, type };
        const isPrincipal = type === 'PRINCIPAL' || type === 'FULL';
        const updatedPaid = isPrincipal ? loan.installmentsPaid + 1 : loan.installmentsPaid;
        const isPaid = type === 'FULL' || (loan.paymentType === 'INSTALLMENTS' && updatedPaid >= loan.installmentsCount);
        
        addTransaction({ description: `RECEB. CRÉDITO (${type}): ${loan.clientName}`, amount, type: 'INCOME', category: 'Receita Financeira' });

        const newStatus: 'ACTIVE' | 'PAID' = isPaid ? 'PAID' : 'ACTIVE';

        return {
          ...loan,
          payments: [...loan.payments, newPayment],
          installmentsPaid: updatedPaid,
          status: newStatus,
          nextDueDate: isPaid ? loan.nextDueDate : addMonths(new Date(loan.nextDueDate), 1).toISOString()
        };
      }
      return loan;
    });
    setUserData(prev => ({...prev, loans: updatedLoans}));
  };
  
  const deleteLoan = (id: string) => {
    setUserData(prev => ({ ...prev, loans: prev.loans.filter(l => l.id !== id)}));
  };
  
  const updateSettings = (s: Partial<UserSettings>) => {
    setUserData(prev => ({...prev, settings: {...prev.settings, ...s}}));
  };

  return (
    <AppContext.Provider value={{ 
      transactions, budgets, loans, contacts, activities, settings,
      addTransaction, deleteTransaction, addBudget, updateBudgetStatus, deleteBudget,
      registerBudgetPayment, addLoan, payLoanInstallment, deleteLoan,
      addContact, updateContact, addActivity, updateSettings
    }}>
      <div className="mobile-viewport bg-slate-950">
        <div className="flex-1 overflow-y-auto pb-24 scroll-smooth scrollbar-hide">
          <AnimatePresence mode="wait">
            {activeScreen === 'dashboard' && <Dashboard key="dash" />}
            {activeScreen === 'finance' && <Finance key="fin" />}
            {activeScreen === 'crm' && <CRMModule key="crm" />}
            {activeScreen === 'budgets' && <BudgetsScreen key="bud" />}
            {activeScreen === 'loans' && <LoansScreen key="loan" />}
            {activeScreen === 'settings' && <Settings onLogout={onLogout} key="set" />}
          </AnimatePresence>
        </div>
        <nav className="absolute bottom-0 left-0 right-0 h-20 bg-slate-900/95 backdrop-blur-xl border-t border-slate-800 flex items-center justify-around px-2 z-50">
          <TabButton icon={LayoutDashboard} label="Home" active={activeScreen === 'dashboard'} onClick={() => setActiveScreen('dashboard')} />
          <TabButton icon={Wallet} label="Finance" active={activeScreen === 'finance'} onClick={() => setActiveScreen('finance')} />
          <TabButton icon={Users} label="CRM" active={activeScreen === 'crm'} onClick={() => setActiveScreen('crm')} />
          <TabButton icon={FileText} label="Orç." active={activeScreen === 'budgets'} onClick={() => setActiveScreen('budgets')} />
          <TabButton icon={HandCoins} label="Crédito" active={activeScreen === 'loans'} onClick={() => setActiveScreen('loans')} />
          <TabButton icon={SettingsIcon} label="Perfil" active={activeScreen === 'settings'} onClick={() => setActiveScreen('settings')} />
        </nav>
      </div>
    </AppContext.Provider>
  );
};

// --- CRM MODULE ---
const CRMModule = () => {
  const [view, setView] = useState<'home' | 'pipeline' | 'search' | 'detail'>('home');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="h-full flex flex-col">
      {view === 'home' && <CRMHome onViewPipeline={() => setView('pipeline')} onViewSearch={() => setView('search')} onSelectContact={(id) => { setSelectedId(id); setView('detail'); }} />}
      {view === 'pipeline' && <CRMPipeline onBack={() => setView('home')} onSelectContact={(id) => { setSelectedId(id); setView('detail'); }} />}
      {view === 'search' && <CRMSearch onBack={() => setView('home')} onSelectContact={(id) => { setSelectedId(id); setView('detail'); }} />}
      {view === 'detail' && selectedId && <CRMContactDetail contactId={selectedId} onBack={() => setView('home')} />}
    </motion.div>
  );
};

const CRMHome = ({ onViewPipeline, onViewSearch, onSelectContact }: any) => {
  const { contacts } = useContext(AppContext)!;
  const [showAdd, setShowAdd] = useState(false);

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <div><h1 className="text-2xl font-black text-white tracking-tighter">CRM</h1><p className="text-slate-500 text-[10px] font-bold uppercase tracking-widest">Leads & Relacionamento</p></div>
        <button onClick={() => setShowAdd(true)} className="w-12 h-12 bg-indigo-600 rounded-2xl flex items-center justify-center shadow-lg active:scale-90 transition-transform"><UserPlus className="text-white" size={20} /></button>
      </div>

      <div className="bg-slate-900 border border-slate-800 p-6 rounded-[32px] space-y-4 shadow-xl">
        <h3 className="text-[10px] font-black text-indigo-400 uppercase tracking-widest flex items-center gap-2"><Info size={14}/> Guia Rápido</h3>
        <div className="space-y-4">
          <div className="flex gap-4 items-start">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 flex items-center justify-center shrink-0"><AlertCircle size={18} className="text-indigo-400"/></div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-white leading-none mb-1 uppercase tracking-tight">Lead em Aberto</p>
              <p className="text-xs text-slate-500 leading-tight">Interessados em orçamentos.</p>
            </div>
          </div>
          <div className="flex gap-4 items-start">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center shrink-0"><CheckCircle2 size={18} className="text-emerald-400"/></div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-white leading-none mb-1 uppercase tracking-tight">Cliente Ativo</p>
              <p className="text-xs text-slate-500 leading-tight">Já faz parte da casa.</p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="bg-slate-900 border border-slate-800 p-5 rounded-[28px] shadow-lg">
          <p className="text-[9px] text-slate-500 font-black uppercase mb-1 tracking-widest text-center">Leads Totais</p>
          <p className="text-3xl font-black text-white text-center">{contacts.filter(c => c.status === 'lead').length}</p>
        </div>
        <div className="bg-slate-900 border border-slate-800 p-5 rounded-[28px] shadow-lg">
          <p className="text-[9px] text-slate-500 font-black uppercase mb-1 tracking-widest text-center">Clientes Ativos</p>
          <p className="text-3xl font-black text-white text-center">{contacts.filter(c => c.status === 'cliente').length}</p>
        </div>
      </div>

      <div className="space-y-3">
        <button onClick={onViewPipeline} className="w-full bg-slate-900 p-5 rounded-3xl border border-slate-800 flex items-center justify-between group active:scale-[0.98] transition-all"><div className="flex items-center gap-3"><Kanban className="text-indigo-400" size={22} /><span className="text-sm font-bold text-white uppercase tracking-widest">Painel do Funil</span></div><ChevronRight size={18} className="text-slate-800" /></button>
        <button onClick={onViewSearch} className="w-full bg-slate-900 p-5 rounded-3xl border border-slate-800 flex items-center justify-between group active:scale-[0.98] transition-all"><div className="flex items-center gap-3"><Search className="text-emerald-400" size={22} /><span className="text-sm font-bold text-white uppercase tracking-widest">Consultar Contatos</span></div><ChevronRight size={18} className="text-slate-800" /></button>
      </div>

      <div className="pt-2">
        <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-4">Atualizações Recentes</h3>
        <div className="space-y-3 pb-4">
          {contacts.slice(0, 4).map(c => (
            <div key={c.id} onClick={() => onSelectContact(c.id)} className="bg-slate-900 p-5 rounded-[32px] border border-white/5 flex items-center justify-between shadow-lg active:scale-[0.98] transition-all overflow-hidden">
              <div className="flex items-center gap-4 flex-1 min-w-0 pr-4">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 font-black text-sm ${c.status === 'cliente' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-indigo-500/10 text-indigo-500'}`}>{c.name.substring(0, 2).toUpperCase()}</div>
                <div className="flex-1 min-w-0 overflow-hidden">
                  <p className="text-white font-bold text-sm truncate">{c.name}</p>
                  <p className="text-[9px] text-slate-500 font-black uppercase tracking-widest">{c.status}</p>
                </div>
              </div>
              <ChevronRight size={18} className="text-slate-800 shrink-0" />
            </div>
          ))}
        </div>
      </div>
      <AnimatePresence>{showAdd && <NewContactModal onClose={() => setShowAdd(false)} onCreated={onSelectContact} />}</AnimatePresence>
    </div>
  );
};

const CRMPipeline = ({ onBack, onSelectContact }: any) => {
  const { contacts } = useContext(AppContext)!;
  const stages: PipelineStage[] = [
    { id: 'novo', name: 'Início', color: 'bg-blue-500' },
    { id: 'qualificado', name: 'Qualificação', color: 'bg-indigo-500' },
    { id: 'proposta', name: 'Proposta', color: 'bg-amber-500' },
    { id: 'negocio', name: 'Venda', color: 'bg-emerald-500' },
  ];
  return (
    <div className="p-6 h-full flex flex-col bg-slate-950">
      <div className="flex items-center gap-4 mb-8">
        <button onClick={onBack} className="bg-slate-900 p-3 rounded-2xl text-slate-500 active:scale-90 transition-transform"><X size={20}/></button>
        <h2 className="text-2xl font-black text-white tracking-tighter">Pipeline Profissional</h2>
      </div>
      <div className="flex-1 overflow-x-auto flex gap-4 pb-12 scrollbar-hide">
        {stages.map(s => (
          <div key={s.id} className="min-w-[280px] flex flex-col gap-4">
            <span className="text-[10px] font-black text-slate-500 uppercase flex items-center gap-2 px-3 border-b border-slate-900 pb-3 tracking-widest"><div className={`w-2.5 h-2.5 rounded-full ${s.color}`} /> {s.name} ({contacts.filter(c => c.pipelineStageId === s.id).length})</span>
            <div className="space-y-4 overflow-y-auto pr-2 scrollbar-hide">
              {contacts.filter(c => c.pipelineStageId === s.id).map(c => (
                <div key={c.id} onClick={() => onSelectContact(c.id)} className="bg-slate-900 p-6 rounded-[32px] border border-slate-800 shadow-xl active:scale-[0.98] transition-all">
                  <p className="text-sm font-black text-white mb-2">{c.name}</p>
                  <div className="flex items-center gap-2 text-slate-500"><Phone size={10}/><span className="text-[10px] font-bold uppercase tracking-tight">{c.phone}</span></div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const LoanStatusBadge: React.FC<{ status: 'ACTIVE' | 'PAID' | 'LATE' }> = ({ status }) => {
    const styles = {
        ACTIVE: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
        PAID: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
        LATE: 'bg-rose-500/10 text-rose-500 border-rose-500/20',
    };
    const text = {
        ACTIVE: 'ATIVO',
        PAID: 'PAGO',
        LATE: 'ATRASADO'
    };
    return <span className={`text-[8px] px-3 py-1.5 rounded-full border font-black tracking-widest shrink-0 shadow-inner ${styles[status]}`}>{text[status]}</span>;
};

const CRMContactDetail = ({ contactId, onBack }: any) => {
  const { contacts, budgets, loans, activities, addActivity, updateContact, settings } = useContext(AppContext)!;
  const contact = contacts.find(c => c.id === contactId);
  const [activeTab, setActiveTab] = useState<'timeline' | 'finance'>('timeline');
  const [note, setNote] = useState('');
  const [isAiLoading, setIsLoading] = useState(false);
  const [generatedMsg, setGeneratedMsg] = useState<string | null>(null);

  const financialHistory = useMemo(() => {
    if (!contact) return [];
    
    const linkedBudgets = budgets.filter(b => b.cpfNormalized === contact.cpfNormalized || b.clientName === contact.name);
    const linkedLoans = loans.filter(l => l.cpfNormalized === contact.cpfNormalized || l.clientName === contact.name);

    const history = [
        ...linkedBudgets.map(b => ({
            id: b.id,
            type: 'budget' as const,
            date: new Date(b.date),
            title: b.id,
            amount: b.total,
            statusNode: <StatusBadge status={b.status} />
        })),
        ...linkedLoans.map(l => ({
            id: l.id,
            type: 'loan' as const,
            date: new Date(l.startDate),
            title: l.id,
            amount: l.capital,
            statusNode: <LoanStatusBadge status={l.status} />
        }))
    ];
    return history.sort((a, b) => b.date.getTime() - a.date.getTime());
  }, [contact, budgets, loans]);

  if (!contact) return null;

  const generateAiMessage = async () => {
    setIsLoading(true);
  const ai = new HfInference(apiKey);
    const linkedBudgets = budgets.filter(b => b.cpfNormalized === contact.cpfNormalized || b.clientName === contact.name);
    const linkedLoans = loans.filter(l => l.cpfNormalized === contact.cpfNormalized || l.clientName === contact.name);

    const lastLoan = linkedLoans.sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime())[0];
    const lastAcceptedBudget = linkedBudgets.filter(b => b.status === 'ACCEPTED').sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];
    const lastPendingBudget = linkedBudgets.filter(b => b.status === 'PENDING').sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];

    let contextInfo = '';
    if (lastLoan) {
      contextInfo = `O cliente, ${contact.name}, já é nosso parceiro e possui um contrato de empréstimo. A mensagem deve ser de relacionamento, agradecendo a confiança e perguntando se está tudo certo ou se precisa de algum suporte financeiro.`;
    } else if (lastAcceptedBudget) {
      const serviceDescription = lastAcceptedBudget.items[0]?.description || 'nossos serviços';
      contextInfo = `O cliente, ${contact.name}, já realizou o serviço de "${serviceDescription}" conosco. A mensagem deve agradecer pela preferência, perguntar se ficou satisfeito e se podemos ajudar com algo novo.`;
    } else if (lastPendingBudget) {
      const serviceDescription = lastPendingBudget.items[0]?.description || 'nossos serviços';
      contextInfo = `Este contato, ${contact.name}, solicitou um orçamento para "${serviceDescription}" que ainda está pendente. A mensagem deve ser um follow-up amigável, para saber se ele analisou a proposta e se tem alguma dúvida.`;
    } else {
      contextInfo = `Este é um novo contato, ${contact.name}, sem histórico conosco. A mensagem deve ser uma apresentação breve e cordial da ${settings.companyName}, perguntando como podemos ajudá-lo hoje.`;
    }

    const finalPrompt = `Você é um especialista em relacionamento com o cliente. Sua tarefa é criar a melhor mensagem de WhatsApp possível, curta e direta, pronta para ser enviada para ${contact.name}. Não inclua saudações iniciais (como "Olá,"). Não ofereça múltiplas opções de texto. Gere apenas a mensagem final. Use o seguinte contexto para criar a mensagem: ${contextInfo}`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: finalPrompt,
      });
      setGeneratedMsg(response.text || 'Falha ao gerar mensagem.');
    } catch (e) {
      setGeneratedMsg('Erro na IA.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="p-6 h-full flex flex-col bg-slate-950 fixed inset-0 z-[100] pb-24">
      <div className="flex justify-between items-center mb-8 shrink-0">
        <button onClick={onBack} className="bg-slate-900 p-3 rounded-2xl text-slate-500 active:scale-90 transition-transform"><X size={20}/></button>
        <button onClick={() => updateContact(contact.id, { status: contact.status === 'lead' ? 'cliente' : 'lead' })} className={`text-[10px] font-black px-5 py-2.5 rounded-2xl uppercase tracking-widest border transition-all ${contact.status === 'cliente' ? 'bg-emerald-600 border-emerald-500 text-white shadow-lg' : 'bg-slate-900 border-slate-800 text-slate-500'}`}>
          {contact.status === 'cliente' ? 'STATUS: CLIENTE' : 'STATUS: LEAD'}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-hide space-y-8">
        <div className="bg-slate-900 p-8 rounded-[40px] border border-slate-800 shadow-2xl relative overflow-hidden">
          <div className="relative z-10 flex flex-col items-center">
             <div className="w-24 h-24 bg-indigo-600 rounded-[2.5rem] flex items-center justify-center font-black text-4xl text-white mb-6 shadow-2xl shadow-indigo-600/30">{contact.name.substring(0, 2).toUpperCase()}</div>
             <h2 className="text-3xl font-black text-white tracking-tighter text-center">{contact.name}</h2>
             <button onClick={generateAiMessage} disabled={isAiLoading} className="mt-4 w-full bg-gradient-to-r from-indigo-600 to-violet-600 p-4 rounded-2xl flex items-center justify-center gap-2 text-white font-bold text-xs uppercase tracking-widest shadow-xl">
               {isAiLoading ? <Loader2 className="animate-spin" size={16}/> : <Sparkles size={16}/>} Gerar Mensagem IA
             </button>
          </div>
        </div>
        <div className="flex bg-slate-900 p-1.5 rounded-3xl shadow-xl">
          <button onClick={() => setActiveTab('timeline')} className={`flex-1 py-4 rounded-2xl text-[11px] font-black uppercase tracking-widest ${activeTab === 'timeline' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-500'}`}>Timeline</button>
          <button onClick={() => setActiveTab('finance')} className={`flex-1 py-4 rounded-2xl text-[11px] font-black uppercase tracking-widest ${activeTab === 'finance' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-500'}`}>Histórico</button>
        </div>
        <div className="pb-10">
          {activeTab === 'timeline' ? (
            <div className="space-y-6">
              <div className="bg-slate-900 p-7 rounded-[32px] border border-slate-800 shadow-xl">
                <textarea value={note} onChange={e => setNote(e.target.value)} placeholder="Nova nota de atendimento..." className="bg-transparent w-full text-sm text-white outline-none min-h-[100px] resize-none border-b border-white/5 pb-2 mb-4" />
                <button onClick={() => { if(note){ addActivity({ contactId, type: 'note', title: 'Nota', description: note }); setNote(''); } }} className="bg-indigo-600 w-full py-5 rounded-2xl text-[11px] font-black text-white uppercase tracking-widest shadow-xl">Registrar Nota</button>
              </div>
              {activities.filter(a => a.contactId === contactId).map(a => (
                <div key={a.id} className="relative pl-10 border-l-2 border-slate-800 pb-4">
                  <div className="absolute -left-[11px] top-0 w-5 h-5 bg-indigo-600 rounded-full border-4 border-slate-950 shadow-lg" />
                  <p className="text-[10px] text-slate-600 font-black uppercase mb-1 tracking-widest">{format(new Date(a.createdAt), 'dd/MM, HH:mm')}</p>
                  <div className="bg-slate-900/60 p-6 rounded-[32px] border border-white/5 text-sm text-slate-300 leading-relaxed shadow-inner">{a.description}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-6">
              <h3 className="text-[11px] font-black text-slate-600 uppercase mb-4 tracking-widest flex items-center gap-2"><History size={16}/> Histórico Financeiro</h3>
              {financialHistory.map(item => (
                <div key={item.id} className="bg-slate-900 p-6 rounded-[32px] border border-slate-800 flex justify-between items-center shadow-lg">
                  <div>
                    <div className="flex items-center gap-2">
                       {item.type === 'budget' ? <FileText size={14} className="text-indigo-400 shrink-0"/> : <HandCoins size={14} className="text-amber-400 shrink-0"/>}
                       <p className="text-white font-black text-sm truncate">{item.title}</p>
                    </div>
                    <p className={`pl-6 text-[11px] font-black uppercase tracking-tight ${item.type === 'budget' ? 'text-indigo-400' : 'text-amber-400'}`}>
                      R$ {item.amount.toLocaleString('pt-BR')}
                    </p>
                  </div>
                  {item.statusNode}
                </div>
              ))}
              {financialHistory.length === 0 && <p className="text-center py-10 text-slate-800 text-[10px] font-black uppercase tracking-widest">Sem histórico para este contato</p>}
            </div>
          )}
        </div>
      </div>
      <AnimatePresence>
        {generatedMsg && (
          <div className="fixed inset-0 bg-black/95 backdrop-blur-xl z-[300] flex items-center justify-center p-6">
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-slate-900 w-full max-w-sm rounded-[48px] border border-white/10 p-10 space-y-8 relative shadow-2xl">
              <button onClick={() => setGeneratedMsg(null)} className="absolute top-6 right-6 text-slate-500 p-2 bg-slate-800 rounded-xl active:scale-90 transition-transform"><X size={20}/></button>
              <div className="text-center">
                <Sparkles className="text-indigo-400 mx-auto mb-2" size={32} />
                <h3 className="text-2xl font-black text-white tracking-tighter">Mensagem Sugerida</h3>
              </div>
              <div className="bg-slate-950/50 p-6 rounded-3xl border border-white/5 max-h-[250px] overflow-y-auto scrollbar-hide">
                <textarea className="w-full bg-transparent text-sm text-slate-300 leading-relaxed outline-none min-h-[150px] resize-none" value={generatedMsg} onChange={(e) => setGeneratedMsg(e.target.value)} />
              </div>
              <button onClick={() => { const url = `https://wa.me/${contact.phone.replace(/\D/g, '')}?text=${encodeURIComponent(generatedMsg)}`; window.open(url, '_blank'); }} className="w-full bg-emerald-600 p-5 rounded-3xl text-white font-black text-xs uppercase tracking-widest flex items-center justify-center gap-3 shadow-xl">
                <MessageCircle size={18}/> Enviar WhatsApp
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

// --- Dashboard ---
const Dashboard = () => {
  const context = useContext(AppContext)!;
const [insight,setInsight] = useState("");
const [loadingInsight,setLoadingInsight] = useState(false);

  const totalIncome = context.transactions.reduce((acc, t) => t.type === 'INCOME' ? acc + t.amount : acc, 0);
  const totalExpense = context.transactions.reduce((acc, t) => t.type === 'EXPENSE' ? acc + t.amount : acc, 0);
  const balance = totalIncome - totalExpense;
  const progress = context.settings.monthlyGoal > 0 ? (totalIncome / context.settings.monthlyGoal) * 100 : 0;

const generateInsight = async () => {
  setLoadingInsight(true);

  try {
    const prompt = `Você é um CFO experiente. Analise estes dados financeiros do negócio "${context.settings.companyName}":
    Saldo: R$ ${balance.toLocaleString('pt-BR')}
    Receitas: R$ ${totalIncome.toLocaleString('pt-BR')}
    Despesas: R$ ${totalExpense.toLocaleString('pt-BR')}
    Meta Mensal: R$ ${context.settings.monthlyGoal.toLocaleString('pt-BR')}
    Dê um insight curto (2 frases) sobre como melhorar os resultados hoje.`;

    // Depois (produção)
const response = await fetch("https://meufinanceiro-backend.onrender.com/api/analisar", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ texto: finalPrompt }),
});

    const data = await response.json();
    setInsight(data.text);

  } catch (e) {
    setInsight("Erro ao gerar insight estratégico.");
  } finally {
    setLoadingInsight(false);
  }
};
  useEffect(() => { generateInsight(); }, [context.transactions]);
const gerarInsight = async () => {

setLoadingInsight(true);

try{

const totalIncome = context.transactions
.filter(t=>t.type==="INCOME")
.reduce((a,b)=>a+b.amount,0);

const totalExpense = context.transactions
.filter(t=>t.type==="EXPENSE")
.reduce((a,b)=>a+b.amount,0);

const balance = totalIncome-totalExpense;

const prompt = `Você é um CFO especialista.

Empresa: ${context.settings.companyName}

Saldo atual: ${balance}

Receitas: ${totalIncome}

Despesas: ${totalExpense}

Dê 2 dicas rápidas financeiras.`;


const resposta = await fetch(
"https://meuapp-api.vercel.app/api/insight",
{

method:"POST",

headers:{
"Content-Type":"application/json"

},

body:JSON.stringify({

prompt

})

}

);

const data = await resposta.json();

setInsight(data.text);

}catch{

setInsight("Erro ao gerar insight.");

}

setLoadingInsight(false);

};
useEffect(()=>{

gerarInsight();

},[context.transactions]);
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="p-6 space-y-6">
      <header className="flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-slate-800 rounded-xl flex items-center justify-center shadow-xl overflow-hidden border border-slate-700">
            {context.settings.companyLogo ? (
              <img src={context.settings.companyLogo} alt="Logo" className="w-full h-full object-cover" />
            ) : (
              <Zap className="text-indigo-400 w-6 h-6" />
            )}
          </div>
          <div><p className="text-slate-500 text-[10px] font-black uppercase leading-none mb-1 tracking-widest">Painel Studio</p><h1 className="text-sm font-black text-white">{context.settings.companyName}</h1></div>
        </div>
      </header>

      <div className="bg-slate-900 border border-indigo-500/10 rounded-[32px] p-6 shadow-2xl relative overflow-hidden group">
        <div className="flex items-center gap-2 mb-2">
          <BrainCircuit size={16} className="text-indigo-400 group-hover:rotate-12 transition-transform" />
          <h3 className="text-[10px] font-black text-white uppercase tracking-widest">Insight da IA</h3>
        </div>
        {loadingInsight ? (
          <div className="flex items-center gap-2"><Loader2 size={14} className="animate-spin text-slate-500"/><span className="text-xs text-slate-500 font-bold uppercase tracking-widest">Analisando dados...</span></div>
        ) : (
          <p className="text-xs text-slate-300 leading-relaxed font-medium">{insight || "Gerando nova análise estratégica..."}</p>
        )}
        <div className="absolute top-0 right-0 p-3 opacity-[0.03] pointer-events-none group-hover:opacity-10 transition-opacity"><Zap size={100} /></div>
      </div>

      <div className="bg-gradient-to-br from-indigo-600 to-violet-700 p-8 rounded-[40px] shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 p-6 opacity-20"><Target size={60} className="text-white" /></div>
        <p className="text-indigo-100 text-[11px] font-black uppercase mb-1 tracking-widest">Saldo em Caixa</p>
        <h2 className="text-5xl font-black text-white mb-8 tracking-tighter">R$ {balance.toLocaleString('pt-BR')}</h2>
        <div className="space-y-3">
           <div className="flex justify-between items-end text-white font-black text-[10px] tracking-widest uppercase"><span>Meta: R$ {context.settings.monthlyGoal.toLocaleString('pt-BR')}</span><span>{progress.toFixed(0)}%</span></div>
           <div className="w-full h-2.5 bg-black/20 rounded-full overflow-hidden shadow-inner"><motion.div initial={{ width: 0 }} animate={{ width: `${Math.min(progress, 100)}%` }} className="h-full bg-emerald-400 shadow-[0_0_15px_rgba(52,211,153,0.5)]" /></div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="bg-slate-900 p-6 rounded-[32px] border border-emerald-500/10 shadow-xl">
          <TrendingUp className="text-emerald-500 mb-2" size={24} />
          <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest mb-1">Receitas</p>
          <p className="text-xl font-black text-white tracking-tighter">R$ {totalIncome.toLocaleString('pt-BR')}</p>
        </div>
        <div className="bg-slate-900 p-6 rounded-[32px] border border-rose-500/10 shadow-xl">
          <TrendingDown className="text-rose-500 mb-2" size={24} />
          <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest mb-1">Despesas</p>
          <p className="text-xl font-black text-white tracking-tighter">R$ {totalExpense.toLocaleString('pt-BR')}</p>
        </div>
      </div>
    </motion.div>
  );
};

const Finance = () => {
  const context = useContext(AppContext)!;
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ desc: '', amount: '', type: 'INCOME' as TransactionType });

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-10">
        <div><h1 className="text-3xl font-black text-white tracking-tighter">Caixa</h1><p className="text-slate-500 text-xs font-black uppercase tracking-widest">Movimentação</p></div>
        <button onClick={() => setShowAdd(true)} className="w-14 h-14 bg-indigo-600 rounded-3xl flex items-center justify-center shadow-2xl active:scale-90 transition-transform"><Plus className="text-white" size={28}/></button>
      </div>
      <div className="space-y-4 pb-24">
        {context.transactions.map(t => <TransactionItem key={t.id} transaction={t} onDelete={() => context.deleteTransaction(t.id)} />)}
        {context.transactions.length === 0 && <p className="text-center py-20 text-slate-800 text-[10px] font-black uppercase tracking-widest">Nenhum registro de caixa</p>}
      </div>
      <AnimatePresence>{showAdd && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[200] flex items-end">
          <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} className="bg-slate-900 w-full rounded-t-[40px] p-10 space-y-6 shadow-2xl border-t border-slate-800">
            <div className="flex justify-between items-center mb-2"><h2 className="text-2xl font-black text-white tracking-tight">Novo Registro</h2><button onClick={() => setShowAdd(false)} className="bg-slate-800 p-2 rounded-xl text-slate-500"><X /></button></div>
            <InputLabel label="Descrição" value={form.desc} onChange={(v: string) => setForm({...form, desc: v})} />
            <input type="number" placeholder="Valor R$" className="w-full bg-slate-800 p-5 rounded-3xl text-white outline-none font-black text-2xl border border-white/5 shadow-inner" value={form.amount} onChange={e => setForm({...form, amount: e.target.value})} />
            <div className="flex gap-3">
              <button onClick={() => setForm({...form, type: 'INCOME'})} className={`flex-1 py-5 rounded-2xl font-black text-[11px] uppercase tracking-widest transition-all ${form.type === 'INCOME' ? 'bg-emerald-600 text-white shadow-xl' : 'bg-slate-800 text-slate-600'}`}>Receita</button>
              <button onClick={() => setForm({...form, type: 'EXPENSE'})} className={`flex-1 py-5 rounded-2xl font-black text-[11px] uppercase tracking-widest transition-all ${form.type === 'EXPENSE' ? 'bg-rose-600 text-white shadow-xl' : 'bg-slate-800 text-slate-600'}`}>Despesa</button>
            </div>
            <button onClick={() => { if (form.desc && form.amount) { context.addTransaction({ description: form.desc.toUpperCase(), amount: parseFloat(form.amount), type: form.type, category: 'Manual' }); setShowAdd(false); setForm({ desc: '', amount: '', type: 'INCOME' }); } }} className="w-full bg-indigo-600 p-6 rounded-3xl text-white font-black text-sm uppercase tracking-widest shadow-2xl mt-4 active:scale-[0.98] transition-all">Confirmar Lançamento</button>
          </motion.div>
        </div>
      )}</AnimatePresence>
    </div>
  );
};

// --- BUDGETS SCREEN (PROFESSIONAL PDFs) ---
const BudgetsScreen = () => {
  const { budgets, addBudget, updateBudgetStatus, registerBudgetPayment, deleteBudget, settings, contacts } = useContext(AppContext)!;
  const [view, setView] = useState<'list' | 'analyzer'>('list');
  const [showAdd, setShowAdd] = useState(false);
  const [showPayment, setShowPayment] = useState<string | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [form, setForm] = useState({ client: '', phone: '', address: '', items: [] as BudgetItem[], cpf: '', contactId: '' });
  const [newItem, setNewItem] = useState({ desc: '', qty: '1', price: '' });
  const [clientSuggestions, setClientSuggestions] = useState<Contact[]>([]);

  if (view === 'analyzer') {
    return <PDFAnalyzerScreen onBack={() => setView('list')} />;
  }
  
  const handleClientNameChange = (val: string) => {
    setForm({ ...form, client: val });
    if (val.length > 1) {
      const filtered = contacts.filter(c => normalizeString(c.name).includes(normalizeString(val)) || (c.cpf && c.cpf.includes(val)));
      setClientSuggestions(filtered);
    } else {
      setClientSuggestions([]);
    }
  };

  const selectClient = (c: Contact) => {
    setForm({
      ...form,
      client: c.name,
      phone: c.phone,
      cpf: c.cpf || '',
      address: c.email || '',
      contactId: c.id
    });
    setClientSuggestions([]);
  };

  const addItem = () => { 
    if (newItem.desc && newItem.price) { 
      setForm({ ...form, items: [...form.items, { id: Math.random().toString(36).substr(2, 9), description: newItem.desc, quantity: parseInt(newItem.qty), price: parseFloat(newItem.price) }] }); 
      setNewItem({ desc: '', qty: '1', price: '' }); 
    } 
  };
  const totalForm = form.items.reduce((acc, i) => acc + (i.price * i.quantity), 0);

  const generatePDF = (b: Budget, type: 'ORCAMENTO' | 'CONTRATO' | 'RECIBO') => {
    const doc = new jsPDF();
    const primary = [79, 70, 229];
    const textDark = [15, 23, 42];
    const textLight = [100, 116, 139];
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 15;
    let y = 0;

    // --- CABEÇALHO PROFISSIONAL ---
    doc.setFillColor(primary[0], primary[1], primary[2]);
    doc.rect(0, 0, pageWidth, 55, 'F');
    
    let textX = margin;
    if (settings.companyLogo) {
        const logoSize = 30;
        const logoX = margin;
        const logoY = 12.5; 
        try {
            const imgData = settings.companyLogo;
            const imgProps = doc.getImageProperties(imgData);
            const aspectRatio = imgProps.width / imgProps.height;
            doc.addImage(imgData, 'PNG', logoX, logoY, logoSize, logoSize / aspectRatio);
            textX = logoX + logoSize + 10;
        } catch (e) {
            console.error("Error adding logo to PDF:", e);
        }
    }

    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(28);
    doc.text(settings.companyName.toUpperCase(), textX, 30);
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.text(`CNPJ: ${settings.cnpj} | ${settings.email} | ${settings.phone}`, textX, 42);
    doc.text(`${settings.address}`, textX, 47);

    // --- TÍTULO DO DOCUMENTO ---
    y = 70;
    doc.setTextColor(textDark[0], textDark[1], textDark[2]);
    doc.setFontSize(18);
    doc.setFont("helvetica", "bold");
    doc.text(`${type} DE PRESTAÇÃO DE SERVIÇOS`, margin, y);
    y += 7;
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(`DOC: ${b.id} | EMISSÃO: ${format(new Date(b.date), 'dd/MM/yyyy')}`, margin, y);
    y += 3;
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y, pageWidth - margin, y);

    // --- DADOS DO CLIENTE ---
    y += 12;
    doc.setFont("helvetica", "bold");
    doc.text('DADOS DO CONTRATANTE:', margin, y);
    y += 7;
    doc.setFont("helvetica", "normal");
    doc.text(`NOME: ${b.clientName.toUpperCase()}`, margin, y);
    y += 5;
    doc.text(`CPF/CNPJ: ${b.cpfNormalized || 'Não informado'}`, margin, y);
    y += 5;
    doc.text(`ENDEREÇO: ${b.clientAddress.toUpperCase()}`, margin, y);
    y += 10;
    doc.line(margin, y, pageWidth - margin, y);

    // --- CONTEÚDO ESPECÍFICO ---
    if (type === 'ORCAMENTO') {
      y += 15;
      // Tabela de itens
      doc.setFillColor(241, 245, 249);
      doc.rect(margin, y - 5, pageWidth - (margin * 2), 8, 'F');
      doc.setFont("helvetica", "bold");
      doc.setTextColor(textDark[0], textDark[1], textDark[2]);
      doc.text('DESCRIÇÃO DO SERVIÇO', margin + 5, y);
      doc.text('QTD.', 130, y);
      doc.text('VLR. UNIT.', 155, y, { align: 'right' });
      doc.text('SUBTOTAL', pageWidth - margin - 5, y, { align: 'right' });
      
      y += 15;
      doc.setFont("helvetica", "normal");
      doc.setTextColor(textLight[0], textLight[1], textLight[2]);
      b.items.forEach(i => {
        const descriptionLines = doc.splitTextToSize(i.description, 100);
        doc.text(descriptionLines, margin + 5, y);
        doc.text(i.quantity.toString(), 132, y, { align: 'center' });
        doc.text(`R$ ${i.price.toLocaleString('pt-BR')}`, 155, y, { align: 'right' });
        doc.text(`R$ ${(i.price * i.quantity).toLocaleString('pt-BR')}`, pageWidth - margin - 5, y, { align: 'right' });
        y += (descriptionLines.length * 5) + 3;
      });

      y += 10;
      doc.setFontSize(14);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(textDark[0], textDark[1], textDark[2]);
      doc.text(`VALOR TOTAL: R$ ${b.total.toLocaleString('pt-BR')}`, pageWidth - margin, y, { align: 'right' });

      y += 20;
      doc.setFontSize(10);
      doc.setFont("helvetica", "bold");
      doc.text('CONDIÇÕES E VALIDADE:', margin, y);
      y += 6;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(textLight[0], textLight[1], textLight[2]);
      const conditionsText = `- Validade da proposta: ${settings.pdfValidityDays} dias a contar da data de emissão.\n- Condições de Pagamento: ${settings.pdfPaymentTerms}\n- Prazo de Execução: ${settings.pdfExecutionTerms}`;
      const conditionsLines = doc.splitTextToSize(conditionsText, pageWidth - (margin * 2));
      doc.text(conditionsLines, margin, y);

    } else if (type === 'CONTRATO') {
      y += 10;
      doc.setFontSize(9);
      
      const addClause = (title: string, text: string) => {
        if (y > 250) {
          doc.addPage();
          y = margin;
        }
        doc.setFont("helvetica", "bold");
        doc.setTextColor(textDark[0], textDark[1], textDark[2]);
        doc.text(title, margin, y);
        y += 5;
        doc.setFont("helvetica", "normal");
        doc.setTextColor(textLight[0], textLight[1], textLight[2]);
        const lines = doc.splitTextToSize(text, pageWidth - (margin * 2));
        doc.text(lines, margin, y);
        y += (lines.length * 4) + 8;
      };

      const itemsList = b.items.map(i => `${i.quantity}x ${i.description}`).join(', ');
      const city = settings.address.split('-').pop()?.trim() || 'sede da Contratada';
      const totalValue = b.total.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

      addClause('CLÁUSULA 1ª - DO OBJETO', settings.pdfContractClause1.replace('{ORCAMENTO_ID}', b.id).replace('{LISTA_ITENS}', itemsList));
      addClause('CLÁUSULA 2ª - DAS OBRIGAÇÕES DA CONTRATADA', settings.pdfContractClause2);
      addClause('CLÁUSULA 3ª - DAS OBRIGAÇÕES DO CONTRATANTE', settings.pdfContractClause3);
      addClause('CLÁUSULA 4ª - DO VALOR E PAGAMENTO', settings.pdfContractClause4.replace('{VALOR_TOTAL}', totalValue));
      addClause('CLÁUSULA 5ª - DA VIGÊNCIA E PRAZOS', settings.pdfContractClause5);
      addClause('CLÁUSULA 6ª - DA RESCISÃO', settings.pdfContractClause6);
      addClause('CLÁUSULA 7ª - DO FORO', settings.pdfContractClause7.replace('{FORO_CIDADE}', city));

      if (y > 240) {
        doc.addPage();
        y = margin;
      }
      y += 20;

      doc.line(margin + 10, y, margin + 80, y);
      doc.line(pageWidth - margin - 80, y, pageWidth - margin - 10, y);
      y += 5;
      doc.setFontSize(8);
      doc.text(settings.companyName.toUpperCase(), margin + 45, y, { align: 'center' });
      doc.text(b.clientName.toUpperCase(), pageWidth - margin - 45, y, { align: 'center' });

    } else if (type === 'RECIBO') {
      y += 30;
      doc.setFontSize(11);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(textDark[0], textDark[1], textDark[2]);
      
      const receiptText = settings.pdfReceiptText
        .replace('{CLIENTE_NOME}', b.clientName.toUpperCase())
        .replace('{CLIENTE_CPF}', b.cpfNormalized || 'Não informado')
        .replace('{VALOR_PAGO}', b.paidAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
        .replace('{ORCAMENTO_ID}', b.id);
      
      const lines = doc.splitTextToSize(receiptText, pageWidth - (margin * 2));
      doc.text(lines, margin, y);
      y += (lines.length * 6) + 20;

      doc.text(`Pelo que firmamos o presente, para que produza seus efeitos legais.`, margin, y);
      y += 20;

      const city = settings.address.split('-')[1]?.trim().split(',')[0] || 'Nossa Cidade';
      doc.text(`${city}, ${format(new Date(), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}.`, pageWidth - margin, y, { align: 'right' });

      y += 30;
      doc.line(pageWidth/2 - 40, y, pageWidth/2 + 40, y);
      y += 5;
      doc.setFontSize(9);
      doc.text(settings.companyName.toUpperCase(), pageWidth/2, y, { align: 'center' });
      doc.text(`CNPJ: ${settings.cnpj}`, pageWidth/2, y + 4, { align: 'center' });
    }
    
    doc.save(`${type}_${b.id}.pdf`);
  };

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-10">
        <div><h1 className="text-3xl font-black text-white tracking-tighter">Vendas</h1><p className="text-slate-500 text-xs font-black uppercase tracking-widest">Orçamentos & Contratos</p></div>
        <div className="flex gap-2">
            <button onClick={() => setView('analyzer')} className="w-14 h-14 bg-slate-800 rounded-3xl flex items-center justify-center shadow-lg active:scale-90 transition-transform border border-indigo-500/30"><FileSpreadsheet className="text-indigo-400" size={24}/></button>
            <button onClick={() => setShowAdd(true)} className="w-14 h-14 bg-indigo-600 rounded-3xl flex items-center justify-center shadow-2xl active:scale-90 transition-transform"><Plus className="text-white" size={28}/></button>
        </div>
      </div>
      <div className="space-y-6 pb-24">
        {budgets.map(b => (
          <div key={b.id} className="bg-slate-900 rounded-[40px] border border-slate-800 p-8 relative overflow-hidden shadow-2xl transition-all hover:border-indigo-500/30 group">
            <div className={`absolute left-0 top-0 bottom-0 w-2.5 ${b.status === 'ACCEPTED' ? 'bg-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.5)]' : 'bg-indigo-600 animate-pulse'}`} />
            <div className="flex justify-between items-start mb-6 pl-2">
              <div className="overflow-hidden flex-1 pr-2">
                <h3 className="text-white font-black text-lg tracking-tight mb-0.5 truncate">{b.clientName}</h3>
                <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest">{b.id} • {format(new Date(b.date), 'dd/MM/yyyy')}</p>
              </div>
              <StatusBadge status={b.status} />
            </div>
            <div className="mb-6 pl-2">
              <p className="text-4xl font-black text-white tracking-tighter">R$ {b.total.toLocaleString('pt-BR')}</p>
              {b.paidAmount > 0 && <p className="text-[10px] text-emerald-400 font-bold mt-1 uppercase tracking-widest">PAGO: R$ {b.paidAmount.toLocaleString('pt-BR')}</p>}
            </div>
            <div className="grid grid-cols-2 gap-3 mt-8 pl-2">
              <button onClick={() => generatePDF(b, 'ORCAMENTO')} className="bg-slate-800 p-4 rounded-2xl text-[10px] text-white font-black flex items-center justify-center gap-2 border border-white/5 shadow-inner active:scale-95 transition-all"><Download size={16} /> ORÇAMENTO</button>
              {b.status === 'ACCEPTED' ? (
                <>
                  <button onClick={() => generatePDF(b, 'CONTRATO')} className="bg-indigo-600/10 p-4 rounded-2xl text-[10px] text-indigo-400 font-black flex items-center justify-center gap-2 border border-indigo-500/20 active:scale-95 transition-all"><Gavel size={16} /> CONTRATO</button>
                  <button onClick={() => { setPaymentAmount((b.total - b.paidAmount).toString()); setShowPayment(b.id); }} className="col-span-2 bg-emerald-600 p-4 rounded-3xl text-xs text-white font-black flex items-center justify-center gap-3 shadow-lg active:scale-95 transition-all">PAGAMENTO</button>
                  {b.paidAmount > 0 && <button onClick={() => generatePDF(b, 'RECIBO')} className="col-span-2 bg-emerald-500/10 p-4 rounded-3xl text-[10px] text-emerald-400 font-black flex items-center justify-center gap-2 border border-emerald-500/20 mt-1 active:scale-95 transition-all">GERAR RECIBO</button>}
                </>
              ) : (
                <button onClick={() => updateBudgetStatus(b.id, 'ACCEPTED')} className="col-span-2 bg-emerald-600 p-5 rounded-[2.5rem] text-sm text-white font-black flex items-center justify-center gap-3 shadow-xl active:scale-95 transition-all"><CheckCircle2 size={22}/> Aprovar Venda</button>
              )}
              <button onClick={() => deleteBudget(b.id)} className="col-span-2 text-rose-500 text-[9px] font-black uppercase opacity-20 group-hover:opacity-100 pt-4 text-center tracking-widest transition-opacity">Excluir Orçamento</button>
            </div>
          </div>
        ))}
        {budgets.length === 0 && <div className="text-center py-24 text-slate-800 uppercase font-black tracking-widest text-[10px]">Nenhum orçamento gerado</div>}
      </div>
      
      <AnimatePresence>{showAdd && (
        <div className="fixed inset-0 bg-black/95 backdrop-blur-md z-[150] flex items-end"><motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} className="bg-slate-900 w-full rounded-t-[40px] p-10 space-y-5 max-h-[95vh] overflow-y-auto shadow-2xl border-t border-slate-800 scrollbar-hide pb-20">
          <div className="flex justify-between items-center mb-2"><h2 className="text-2xl font-black text-white tracking-tight">Novo Orçamento</h2><button onClick={() => setShowAdd(false)} className="bg-slate-800 p-2 rounded-xl text-slate-500"><X /></button></div>
          
          <div className="relative">
            <InputLabel label="Vínculo CRM ou Nome Direto" value={form.client} onChange={handleClientNameChange} />
            <AnimatePresence>
              {clientSuggestions.length > 0 && (
                <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute z-[160] w-full bg-slate-800 mt-2 rounded-2xl border border-white/10 shadow-2xl overflow-hidden">
                  {clientSuggestions.map(c => (
                    <button key={c.id} onClick={() => selectClient(c)} className="w-full p-4 flex items-center gap-3 hover:bg-slate-700 transition-colors border-b border-white/5 last:border-0 text-left">
                      <div className="w-8 h-8 rounded-lg bg-indigo-600/20 flex items-center justify-center font-bold text-indigo-400 text-xs">{c.name.substring(0,2).toUpperCase()}</div>
                      <div className="flex-1 min-w-0"><p className="text-sm font-bold text-white leading-none truncate">{c.name}</p></div>
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="grid grid-cols-2 gap-3">
             <InputLabel label="CPF/CNPJ" value={form.cpf} onChange={(v: string) => setForm({...form, cpf: v})} />
             <InputLabel label="WhatsApp" value={form.phone} onChange={(v: string) => setForm({...form, phone: v})} />
          </div>
          <InputLabel label="Local da Prestação" value={form.address} onChange={(v: string) => setForm({...form, address: v})} />
          
          <div className="bg-slate-800/40 p-6 rounded-3xl border border-white/5 space-y-4">
            <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Discriminação de Itens</p>
            <input placeholder="Descrição técnica..." className="bg-slate-800 w-full p-4 rounded-xl text-sm text-white outline-none border border-white/5 shadow-inner" value={newItem.desc} onChange={e => setNewItem({...newItem, desc: e.target.value})} />
            <div className="flex gap-2">
              <input type="number" placeholder="Qtd" className="bg-slate-800 w-24 p-4 rounded-xl text-sm text-white outline-none border border-white/5 shadow-inner" value={newItem.qty} onChange={e => setNewItem({...newItem, qty: e.target.value})} />
              <input type="number" placeholder="R$ Unit" className="bg-slate-800 flex-1 p-4 rounded-xl text-sm text-white font-bold border border-white/5 shadow-inner" value={newItem.price} onChange={e => setNewItem({...newItem, price: e.target.value})} />
              <button onClick={addItem} className="bg-indigo-600 px-5 rounded-xl text-white shadow-xl active:scale-90 transition-transform"><Plus /></button>
            </div>
          </div>
          
          <div className="space-y-2">
            {form.items.map(i => (
              <div key={i.id} className="flex justify-between text-[11px] text-slate-400 bg-slate-950/50 p-4 rounded-2xl border border-white/5 shadow-inner">
                <span>{i.quantity}x {i.description}</span>
                <span className="font-black text-indigo-400">R$ {(i.price * i.quantity).toLocaleString('pt-BR')}</span>
              </div>
            ))}
            {form.items.length === 0 && <p className="text-[9px] text-slate-600 uppercase font-bold text-center pt-2">Adicione ao menos um item ao orçamento</p>}
          </div>

          <button onClick={() => { if(form.client && form.items.length > 0){ addBudget({ clientName: form.client, clientPhone: form.phone, clientAddress: form.address, items: form.items, total: totalForm, cpfNormalized: form.cpf ? normalizeCpf(form.cpf) : undefined, contactId: form.contactId }); setShowAdd(false); setForm({client:'',phone:'',address:'',items:[],cpf:'',contactId:''}); } }} className="w-full bg-indigo-600 p-6 rounded-[2rem] text-white font-black text-sm uppercase tracking-widest shadow-2xl mt-4 active:scale-[0.98] transition-all">Salvar e Gerar PDF</button>
        </motion.div></div>
      )}</AnimatePresence>

      <AnimatePresence>{showPayment && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-[200] flex items-center justify-center p-6">
          <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} className="bg-slate-900 w-full max-w-sm rounded-[40px] p-10 border border-slate-800 space-y-6 text-center shadow-2xl">
             <div className="flex justify-between items-center mb-2"><h3 className="text-xl font-black text-white tracking-tight">Receber Pagamento</h3><button onClick={() => setShowPayment(null)} className="bg-slate-800 p-2 rounded-xl text-slate-500 active:scale-90 transition-transform"><X size={18}/></button></div>
             <input type="number" className="w-full bg-slate-800 p-7 rounded-3xl text-white text-center text-4xl font-black outline-none border border-emerald-500/30" value={paymentAmount} onChange={e => setPaymentAmount(e.target.value)} />
             <button onClick={() => { if(showPayment) {registerBudgetPayment(showPayment, parseFloat(paymentAmount)); setShowPayment(null);} }} className="w-full p-6 bg-emerald-600 rounded-3xl text-white font-black text-sm uppercase tracking-widest shadow-xl active:scale-95 transition-all">Confirmar Recebimento</button>
          </motion.div>
        </div>
      )}</AnimatePresence>
    </div>
  );
};

// --- LOANS SCREEN ---
const LoansScreen = () => {
  const { loans, addLoan, payLoanInstallment, deleteLoan, contacts } = useContext(AppContext)!;
  const [showAdd, setShowAdd] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [form, setForm] = useState({ client: '', phone: '', capital: '', rate: '10', installments: '1', date: format(addMonths(new Date(), 1), 'yyyy-MM-dd'), cpf: '', address: '', contactId: '' });
  const [clientSuggestions, setClientSuggestions] = useState<Contact[]>([]);

  const activeLoans = loans.filter(l => l.status === 'ACTIVE');

  const handleClientNameChange = (val: string) => {
    setForm({ ...form, client: val });
    if (val.length > 1) {
      const filtered = contacts.filter(c => normalizeString(c.name).includes(normalizeString(val)) || (c.cpf && c.cpf.includes(val)));
      setClientSuggestions(filtered);
    } else {
      setClientSuggestions([]);
    }
  };

  const selectClient = (c: Contact) => {
    setForm({
      ...form,
      client: c.name,
      phone: c.phone,
      cpf: c.cpf || '',
      address: c.email || '',
      contactId: c.id
    });
    setClientSuggestions([]);
  };

  const handlePayment = (l: Loan, type: 'INTEREST' | 'PRINCIPAL' | 'FULL') => {
    const monthlyInterest = l.capital * (l.interestRate / 100);
    const capitalParcela = l.capital / l.installmentsCount;
    let amount = 0;
    if (type === 'INTEREST') amount = monthlyInterest;
    else if (type === 'PRINCIPAL') amount = capitalParcela + monthlyInterest;
    else amount = (l.capital - (l.installmentsPaid * capitalParcela)) + monthlyInterest;
    payLoanInstallment(l.id, amount, type);
  };

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-10">
        <div><h1 className="text-3xl font-black text-white tracking-tighter">Empréstimos</h1><p className="text-slate-500 text-xs font-black uppercase tracking-widest">Controle de Crédito</p></div>
        <button onClick={() => setShowAdd(true)} className="w-14 h-14 bg-amber-600 rounded-3xl flex items-center justify-center shadow-2xl active:scale-90 transition-transform"><Plus className="text-white" size={28}/></button>
      </div>
      <div className="space-y-6 pb-24">
        {activeLoans.map(l => (
          <div key={l.id} className="bg-slate-900 rounded-[40px] border border-slate-800 overflow-hidden shadow-2xl transition-all hover:border-amber-500/20 group">
            <div className={`h-2 w-full bg-amber-500 animate-pulse`} />
            <div className="p-8">
              <div onClick={() => setExpanded(expanded === l.id ? null : l.id)} className="flex justify-between items-start cursor-pointer group">
                <div className="flex-1 min-w-0 pr-4 overflow-hidden">
                  <h4 className="text-white font-black text-lg tracking-tight mb-1 truncate group-hover:text-amber-400 transition-colors">{l.clientName}</h4>
                  <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest leading-none">PRÓXIMO: {format(new Date(l.nextDueDate), 'dd/MM')}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-2xl font-black text-white tracking-tighter">R$ {l.capital.toLocaleString('pt-BR')}</p>
                  <p className="text-[9px] text-amber-500 font-black tracking-widest uppercase">{l.interestRate}% AM</p>
                </div>
              </div>
              
              <AnimatePresence>
                {expanded === l.id && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="pt-8 mt-8 border-t border-slate-800 space-y-6">
                    <div className="grid grid-cols-3 gap-3">
                      <button onClick={() => handlePayment(l, 'INTEREST')} className="bg-amber-500/10 text-amber-500 p-5 rounded-2xl font-black text-[9px] border border-amber-500/20 uppercase tracking-tighter active:scale-95 transition-all">SÓ JUROS</button>
                      <button onClick={() => handlePayment(l, 'PRINCIPAL')} className="bg-emerald-500/10 text-emerald-500 p-5 rounded-2xl font-black text-[9px] border border-emerald-500/20 uppercase tracking-tighter active:scale-95 transition-all">PARCELA</button>
                      <button onClick={() => handlePayment(l, 'FULL')} className="bg-indigo-600 text-white p-5 rounded-2xl font-black text-[9px] shadow-lg uppercase tracking-tighter active:scale-95 transition-all">QUITAR</button>
                    </div>
                    <div className="bg-black/20 p-6 rounded-3xl space-y-3 shadow-inner">
                      <div className="flex justify-between text-[10px] font-black uppercase tracking-widest"><span className="text-slate-500">Progresso:</span><span className="text-white">{l.installmentsPaid} de {l.installmentsCount} pagas</span></div>
                      <div className="border-t border-white/5 pt-3 space-y-2">
                        <p className="text-[11px] text-white font-bold truncate flex items-center gap-2"><Phone size={12} className="text-slate-500" /> {l.clientPhone}</p>
                        <p className="text-[11px] text-white font-bold truncate flex items-center gap-2"><MapPinned size={12} className="text-slate-500" /> {l.clientAddress}</p>
                        {l.clientCpf && <p className="text-[11px] text-white font-bold truncate flex items-center gap-2"><UserSearch size={12} className="text-slate-500" /> {l.clientCpf}</p>}
                      </div>
                    </div>
                    <button onClick={() => deleteLoan(l.id)} className="w-full text-rose-500 text-[9px] font-black uppercase opacity-20 group-hover:opacity-100 pt-4 text-center tracking-widest transition-opacity">Remover Empréstimo</button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        ))}
        {activeLoans.length === 0 && <div className="text-center py-24 text-slate-800 uppercase font-black tracking-widest text-[10px]">Sem contratos de crédito vigentes</div>}
      </div>
      <AnimatePresence>{showAdd && (
        <div className="fixed inset-0 bg-black/95 backdrop-blur-md z-[150] flex items-end"><motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} className="bg-slate-900 w-full rounded-t-[40px] p-10 space-y-5 max-h-[95vh] overflow-y-auto shadow-2xl border-t border-slate-800 scrollbar-hide pb-20">
          <div className="flex justify-between items-center mb-2"><h2 className="text-2xl font-black text-white tracking-tight">Novo Crédito</h2><button onClick={() => setShowAdd(false)} className="bg-slate-800 p-2 rounded-xl text-slate-500"><X /></button></div>
          <InputLabel label="Vínculo CRM ou Nome Direto" value={form.client} onChange={handleClientNameChange} />
          <AnimatePresence>
            {clientSuggestions.length > 0 && (
              <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="bg-slate-800 mt-2 rounded-2xl border border-white/10 shadow-2xl overflow-hidden">
                {clientSuggestions.map(c => (
                  <button key={c.id} onClick={() => selectClient(c)} className="w-full p-4 flex items-center gap-3 hover:bg-slate-700 transition-colors border-b border-white/5 last:border-0 text-left">
                    <div className="w-8 h-8 rounded-lg bg-amber-600/20 flex items-center justify-center font-bold text-amber-400 text-xs">{c.name.substring(0,2).toUpperCase()}</div>
                    <div className="flex-1 min-w-0"><p className="text-sm font-bold text-white leading-none truncate">{c.name}</p></div>
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
          <div className="grid grid-cols-2 gap-3">
             <InputLabel label="WhatsApp" value={form.phone} onChange={(v: string) => setForm({...form, phone: v})} />
             <InputLabel label="CPF Tomador" value={form.cpf} onChange={(v: string) => setForm({...form, cpf: v})} />
          </div>
          <InputLabel label="Endereço Contratual" value={form.address} onChange={(v: string) => setForm({...form, address: v})} />
          <div className="grid grid-cols-2 gap-3"><InputLabel label="Capital R$" type="number" value={form.capital} onChange={(v: string) => setForm({...form, capital: v})} /><InputLabel label="Juros Mensais %" type="number" value={form.rate} onChange={(v: string) => setForm({...form, rate: v})} /></div>
          <div className="grid grid-cols-2 gap-3"><InputLabel label="Parcelas" type="number" value={form.installments} onChange={(v: string) => setForm({...form, installments: v})} /><InputLabel label="Primeira Parcela" type="date" value={form.date} onChange={(v: string) => setForm({...form, date: v})} /></div>
          <button onClick={() => { 
            if(form.client && form.capital){ 
              const capital = parseFloat(form.capital);
              const interestRate = parseFloat(form.rate);
              const installmentsCount = parseInt(form.installments);
              const totalDue = capital * (1 + (interestRate / 100) * installmentsCount);

              addLoan({ 
                clientName: form.client, 
                clientPhone: form.phone, 
                clientAddress: form.address, 
                capital: capital, 
                interestRate: interestRate, 
                installmentsCount: installmentsCount, 
                firstPaymentDate: new Date(form.date).toISOString(), 
                cpfNormalized: form.cpf ? normalizeCpf(form.cpf) : undefined, 
                clientCpf: form.cpf, 
                paymentType: 'INSTALLMENTS', 
                dueDateDay: 10, 
                contactId: form.contactId,
                totalDue: totalDue
              }); 
              setShowAdd(false); 
              setForm({client:'',phone:'',capital:'',rate:'10',installments:'1',date:format(addMonths(new Date(), 1), 'yyyy-MM-dd'),cpf:'',address:'',contactId:''}); 
            } 
          }} className="w-full bg-amber-600 p-6 rounded-3xl text-white font-black text-sm uppercase tracking-widest shadow-2xl mt-4 active:scale-95 transition-transform">Confirmar e Liberar</button>
        </motion.div></div>
      )}</AnimatePresence>
    </div>
  );
};

const Settings = ({ onLogout }: { onLogout: () => void }) => {
  const context = useContext(AppContext)!;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const base64String = event.target?.result as string;
        context.updateSettings({ ...context.settings, companyLogo: base64String });
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="p-6 space-y-10 pb-32">
      <div>
        <h1 className="text-3xl font-black text-white tracking-tighter">Perfil & Negócio</h1>
        <p className="text-slate-500 text-sm font-medium mt-1">Personalize as informações da sua empresa.</p>
      </div>

      <div className="space-y-6">
        <div>
          <label className="text-[10px] text-slate-500 font-black uppercase ml-3 tracking-widest">Logo da Empresa</label>
          <div className="mt-2 flex items-center gap-6">
            <div className="w-20 h-20 bg-slate-800 rounded-full flex items-center justify-center border-2 border-slate-700 overflow-hidden">
              {context.settings.companyLogo ? (
                <img src={context.settings.companyLogo} alt="Logo" className="w-full h-full object-cover" />
              ) : (
                <Briefcase className="w-8 h-8 text-slate-500" />
              )}
            </div>
            <div className="flex flex-col gap-3">
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleLogoUpload}
                accept="image/*"
                className="hidden"
              />
              <button onClick={() => fileInputRef.current?.click()} className="bg-slate-700 text-white text-xs font-bold px-4 py-3 rounded-xl active:scale-95 transition-transform">
                Alterar Logo
              </button>
              {context.settings.companyLogo && (
                <button onClick={() => context.updateSettings({ ...context.settings, companyLogo: '' })} className="text-rose-500 text-xs font-bold text-left">
                  Remover
                </button>
              )}
            </div>
          </div>
        </div>

        <InputLabel label="Nome da Empresa / Fantasia" value={context.settings.companyName} onChange={(v: string) => context.updateSettings({...context.settings, companyName: v})} />
        <InputLabel label="CNPJ / MEI" value={context.settings.cnpj} onChange={(v: string) => context.updateSettings({...context.settings, cnpj: v})} />
        <InputLabel label="E-mail Administrativo" value={context.settings.email} onChange={(v: string) => context.updateSettings({...context.settings, email: v})} />
        <InputLabel label="Telefone de Atendimento" value={context.settings.phone} onChange={(v: string) => context.updateSettings({...context.settings, phone: v})} />
        <InputLabel label="Endereço Comercial" value={context.settings.address} onChange={(v: string) => context.updateSettings({...context.settings, address: v})} />
        <InputLabel label="Meta Faturamento R$" type="number" value={context.settings.monthlyGoal} onChange={(v: string) => context.updateSettings({...context.settings, monthlyGoal: parseFloat(v)})} />
      </div>

      <div className="pt-6 border-t border-slate-800">
        <h2 className="text-2xl font-black text-white tracking-tighter">Padrões do Orçamento</h2>
        <p className="text-slate-500 text-sm font-medium mt-1">Defina as informações padrão para a geração de novos orçamentos.</p>
      </div>
      <div className="space-y-6">
        <InputLabel label="Validade da Proposta (dias)" type="number" value={context.settings.pdfValidityDays} onChange={(v: string) => context.updateSettings({...context.settings, pdfValidityDays: parseInt(v)})} />
        <InputLabel label="Condições de Pagamento" value={context.settings.pdfPaymentTerms} onChange={(v: string) => context.updateSettings({...context.settings, pdfPaymentTerms: v})} />
        <InputLabel label="Prazo de Execução" value={context.settings.pdfExecutionTerms} onChange={(v: string) => context.updateSettings({...context.settings, pdfExecutionTerms: v})} />
      </div>
      <div className="pt-6 border-t border-slate-800">
         <button onClick={onLogout} className="w-full flex items-center justify-center gap-3 bg-rose-600/10 p-5 rounded-3xl text-rose-500 font-black text-sm uppercase tracking-widest border border-rose-500/20 shadow-lg active:scale-95 transition-transform">
            <LogOut size={20}/>
            Sair da Conta
         </button>
      </div>
    </div>
  );
};

// --- PDF ANALYZER SCREEN ---
const PDFAnalyzerScreen = ({ onBack }: { onBack: () => void }) => {
  const [file, setFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [progressMessage, setProgressMessage] = useState('');
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    if (selectedFile && selectedFile.type === 'application/pdf') {
      setFile(selectedFile);
      setFileName(selectedFile.name);
      setError(null);
      setAnalysisResult(null);
      processPDF(selectedFile);
    } else {
      setError('Por favor, selecione um arquivo PDF válido.');
    }
  };

  const processPDF = async (pdfFile: File) => {
    setIsLoading(true);
    setError(null);
    setAnalysisResult(null);
    
    try {
      setProgressMessage('Lendo o arquivo PDF...');
      const base64File = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(pdfFile);
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = (error) => reject(error);
      });
      
      const base64Data = base64File.split(',')[1];

      setProgressMessage('Analisando projeto com IA...');
console.log("CHAVE:", import.meta.env.VITE_API_KEY);
const API_KEY = import.meta.env.VITE_API_KEY;
const textoDoPDF = base64Data;

     const response = await fetch(
  "https://api-inference.huggingface.co/models/mistralai/Mistral-7B-Instruct-v0.2",
  {
    method: "POST",
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      inputs: textoDoPDF
    })
  }
);

const parsedResult = await aiResponse.json();
      const prompt = `Você é um engenheiro especialista em análise de projetos elétricos e luminotécnicos. Sua tarefa é analisar o arquivo PDF fornecido e extrair os dados técnicos de forma precisa. Some todas as quantidades encontradas no documento para fornecer totais. Evite contar itens em legendas. Se um dado não for encontrado, retorne 0 para valores numéricos, ou strings/arrays vazios para outros tipos. A resposta DEVE ser um JSON válido. Extraia as seguintes informações:
      - Iluminação: Total de metros de fita LED; Tipos de luminárias (ex: spot, plafon, pendente) e suas respectivas quantidades; Total de pontos de luz.
      - Tomadas e Interruptores: Total de tomadas, separando TUG (Uso Geral) e TUE (Uso Específico); Total de interruptores; Menções sobre remanejamento de pontos.
      - Distribuição Elétrica: Total de circuitos; Total de disjuntores; Carga total instalada (em W ou kW).
      - Observações: Qualquer outra observação técnica relevante encontrada.`;

    const aiResponse = await ai.textGeneration({
  model: "mistralai/Mistral-7B-Instruct-v0.2",
  inputs: textoDoPDF, // 👈 ESSA VÍRGULA É O SEGREDO

  config: {
    responseMimeType: "application/json",
    responseSchema: {
      type: Type.OBJECT,
      properties: {
              lighting: { type: Type.OBJECT, properties: {
                ledStripsMeters: { type: Type.NUMBER },
                fixtureTypes: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { name: { type: Type.STRING }, quantity: { type: Type.NUMBER } } } },
                lightPoints: { type: Type.NUMBER }
              }},
              outletsAndSwitches: { type: Type.OBJECT, properties: {
                totalOutlets: { type: Type.NUMBER },
                tugOutlets: { type: Type.NUMBER },
                tueOutlets: { type: Type.NUMBER },
                switches: { type: Type.NUMBER },
                relocations: { type: Type.STRING }
              }},
              electricalDistribution: { type: Type.OBJECT, properties: {
                circuits: { type: Type.NUMBER },
                breakers: { type: Type.NUMBER },
                installedLoad: { type: Type.STRING }
              }},
              observations: { type: Type.STRING }
            }
          }
        }
      });

     const finalResult = JSON.parse(aiResponse.generated_text || '{}');
      setAnalysisResult(finalResult);

    } catch (e: any) {
      console.error(e);
      setError('Falha ao processar o PDF com a IA. Verifique o arquivo ou tente novamente.');
    } finally {
      setIsLoading(false);
      setProgressMessage('');
    }
  };

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="p-6 space-y-8 pb-10">
      <div className="flex justify-between items-center">
        <div><h1 className="text-3xl font-black text-white tracking-tighter">Analisador de Projetos</h1><p className="text-slate-500 text-xs font-black uppercase tracking-widest">Extração Inteligente de PDF</p></div>
        <button onClick={onBack} className="bg-slate-800 p-3 rounded-xl text-slate-400"><X size={20}/></button>
      </div>

      {isLoading && (
        <div className="text-center p-10 bg-slate-900 rounded-3xl border border-slate-800">
          <Loader2 className="mx-auto h-12 w-12 text-indigo-500 animate-spin mb-4" />
          <p className="text-lg font-bold text-white">{progressMessage}</p>
          <p className="text-sm text-slate-400">Isso pode levar alguns instantes...</p>
        </div>
      )}

      {!isLoading && !analysisResult && (
        <div className="bg-slate-900 border-2 border-dashed border-slate-800 rounded-3xl p-10 flex flex-col items-center justify-center text-center">
          <UploadCloud className="w-16 h-16 text-slate-700 mb-4" />
          <h3 className="text-xl font-bold text-white mb-2">Upload de Projeto</h3>
          <p className="text-slate-500 mb-6 max-w-sm">Arraste e solte seu arquivo PDF ou clique no botão para iniciar a análise técnica automatizada.</p>
          <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="application/pdf" className="hidden" />
          <button onClick={handleUploadClick} className="bg-indigo-600 px-8 py-4 rounded-xl text-white font-bold text-sm shadow-lg active:scale-95 transition-transform">
            Selecionar PDF
          </button>
          {error && <p className="text-rose-500 mt-4 text-sm font-bold">{error}</p>}
        </div>
      )}
      
      {analysisResult && !isLoading && (
        <ReportDisplay initialResult={analysisResult} fileName={fileName || 'projeto.pdf'} onReset={() => { setAnalysisResult(null); setFile(null); setFileName(null); }} />
      )}
    </motion.div>
  );
};

const ReportDisplay = ({ initialResult, fileName, onReset }: { initialResult: AnalysisResult, fileName: string, onReset: () => void }) => {
    const [result, setResult] = useState(initialResult);

    useEffect(() => {
        const newTotal = (result.outletsAndSwitches.tugOutlets || 0) + (result.outletsAndSwitches.tueOutlets || 0);
        if (newTotal !== result.outletsAndSwitches.totalOutlets) {
            handleUpdate('outletsAndSwitches', 'totalOutlets', newTotal);
        }
    }, [result.outletsAndSwitches.tugOutlets, result.outletsAndSwitches.tueOutlets]);

    const handleUpdate = (section: keyof AnalysisResult, field: any, value: any) => {
        setResult(prev => {
            const newResult = { ...prev };
            (newResult[section] as any)[field] = value;
            return newResult;
        });
    };

    const handleFixtureUpdate = (index: number, field: 'name' | 'quantity', value: any) => {
        setResult(prev => {
            const newFixtures = [...prev.lighting.fixtureTypes];
            newFixtures[index] = { ...newFixtures[index], [field]: value };
            return { ...prev, lighting: { ...prev.lighting, fixtureTypes: newFixtures }};
        });
    };

    const handleCopy = () => {
        const reportText = `
Relatório de Análise do Projeto: ${fileName}

## SEÇÃO 1 – ILUMINAÇÃO ##
- Total de metros de LED: ${result.lighting.ledStripsMeters} m
- Total de pontos de luz: ${result.lighting.lightPoints}
- Tipos de luminárias:
${result.lighting.fixtureTypes.map(f => `  • ${f.name}: ${f.quantity} un.`).join('\n')}

## SEÇÃO 2 – TOMADAS E INTERRUPTORES ##
- Total de tomadas: ${result.outletsAndSwitches.totalOutlets}
- Total de TUG: ${result.outletsAndSwitches.tugOutlets}
- Total de TUE: ${result.outletsAndSwitches.tueOutlets}
- Total de interruptores: ${result.outletsAndSwitches.switches}
- Remanejamentos: ${result.outletsAndSwitches.relocations || 'Nenhum identificado'}

## SEÇÃO 3 – DISTRIBUIÇÃO ELÉTRICA ##
- Total de circuitos: ${result.electricalDistribution.circuits}
- Total de disjuntores: ${result.electricalDistribution.breakers}
- Carga total instalada: ${result.electricalDistribution.installedLoad || 'Não identificado'}

## SEÇÃO 4 – OBSERVAÇÕES ##
${result.observations || 'Nenhuma observação relevante encontrada.'}
        `;
        navigator.clipboard.writeText(reportText.trim());
    };

    const handleExportPDF = () => {
        const doc = new jsPDF();
        let y = 20;

        doc.setFontSize(18);
        doc.text(`Relatório de Análise: ${fileName}`, 15, y);
        y += 15;

        const addSection = (title: string, content: string[]) => {
            if (y > 260) { doc.addPage(); y = 20; }
            doc.setFontSize(12);
            doc.setFont('helvetica', 'bold');
            doc.text(title, 15, y);
            y += 7;
            doc.setFontSize(10);
            doc.setFont('helvetica', 'normal');
            content.forEach(line => {
                const lines = doc.splitTextToSize(line, 175);
                doc.text(lines, 20, y);
                y += lines.length * 5;
            });
            y += 5;
        };
        
        addSection("SEÇÃO 1 – ILUMINAÇÃO", [
            `Total de metros de LED: ${result.lighting.ledStripsMeters} m`,
            `Total de pontos de luz: ${result.lighting.lightPoints}`,
            'Tipos de luminárias:',
            ...result.lighting.fixtureTypes.map(f => `  • ${f.name}: ${f.quantity} un.`)
        ]);

        addSection("SEÇÃO 2 – TOMADAS E INTERRUPTORES", [
            `Total de tomadas: ${result.outletsAndSwitches.totalOutlets}`,
            `Total de TUG: ${result.outletsAndSwitches.tugOutlets}`,
            `Total de TUE: ${result.outletsAndSwitches.tueOutlets}`,
            `Total de interruptores: ${result.outletsAndSwitches.switches}`,
            `Remanejamentos: ${result.outletsAndSwitches.relocations || 'Nenhum'}`
        ]);
        
        addSection("SEÇÃO 3 – DISTRIBUIÇÃO ELÉTRICA", [
            `Total de circuitos: ${result.electricalDistribution.circuits}`,
            `Total de disjuntores: ${result.electricalDistribution.breakers}`,
            `Carga total instalada: ${result.electricalDistribution.installedLoad || 'Não identificado'}`
        ]);

        addSection("SEÇÃO 4 – OBSERVAÇÕES", [result.observations || 'Nenhuma.']);

        doc.save(`relatorio_${fileName}.pdf`);
    };

    return (
        <div className="space-y-6">
             <div className="p-6 bg-slate-900 rounded-3xl border border-slate-800 flex justify-between items-center">
                <div>
                    <p className="text-sm font-bold text-white truncate max-w-[200px]">{fileName}</p>
                    <p className="text-xs text-emerald-400 font-bold">Análise Concluída</p>
                </div>
                <button onClick={onReset} className="bg-slate-800 px-4 py-2 rounded-lg text-white text-xs font-bold">Analisar Outro</button>
            </div>
            <div className="grid grid-cols-2 gap-3">
                <button onClick={handleCopy} className="bg-slate-800/70 col-span-1 p-4 rounded-2xl text-[10px] text-white font-black flex items-center justify-center gap-2 border border-white/5 shadow-inner active:scale-95 transition-all"><Copy size={14} /> COPIAR RELATÓRIO</button>
                <button onClick={handleExportPDF} className="bg-indigo-600/10 col-span-1 p-4 rounded-2xl text-[10px] text-indigo-400 font-black flex items-center justify-center gap-2 border border-indigo-500/20 active:scale-95 transition-all"><Download size={14} /> EXPORTAR PDF</button>
            </div>
            
            <div className="bg-slate-900 rounded-3xl border border-slate-800 p-6 space-y-3">
                <h4 className="font-bold text-white text-lg">Iluminação</h4>
                <EditableReportField label="Total de Metros de LED" value={result.lighting.ledStripsMeters} onChange={v => handleUpdate('lighting', 'ledStripsMeters', v)} type="number" />
                <EditableReportField label="Total de Pontos de Luz" value={result.lighting.lightPoints} onChange={v => handleUpdate('lighting', 'lightPoints', v)} type="number" />
                {result.lighting.fixtureTypes.map((f, i) => (
                    <div key={i} className="flex gap-2">
                        <EditableReportField label={`Luminária ${i+1}`} value={f.name} onChange={v => handleFixtureUpdate(i, 'name', v)} />
                        <EditableReportField label="Qtd" value={f.quantity} onChange={v => handleFixtureUpdate(i, 'quantity', v)} type="number" />
                    </div>
                ))}
            </div>

            <div className="bg-slate-900 rounded-3xl border border-slate-800 p-6 space-y-3">
                <h4 className="font-bold text-white text-lg">Tomadas e Interruptores</h4>
                <EditableReportField label="Total de Tomadas" value={result.outletsAndSwitches.totalOutlets} readOnly />
                <EditableReportField label="Tomadas de Uso Geral (TUG)" value={result.outletsAndSwitches.tugOutlets} onChange={v => handleUpdate('outletsAndSwitches', 'tugOutlets', v)} type="number" />
                <EditableReportField label="Tomadas de Uso Específico (TUE)" value={result.outletsAndSwitches.tueOutlets} onChange={v => handleUpdate('outletsAndSwitches', 'tueOutlets', v)} type="number" />
                <EditableReportField label="Interruptores" value={result.outletsAndSwitches.switches} onChange={v => handleUpdate('outletsAndSwitches', 'switches', v)} type="number" />
            </div>
             
            <div className="bg-slate-900 rounded-3xl border border-slate-800 p-6 space-y-3">
                <h4 className="font-bold text-white text-lg">Distribuição Elétrica</h4>
                <EditableReportField label="Circuitos" value={result.electricalDistribution.circuits} onChange={v => handleUpdate('electricalDistribution', 'circuits', v)} type="number" />
                <EditableReportField label="Disjuntores" value={result.electricalDistribution.breakers} onChange={v => handleUpdate('electricalDistribution', 'breakers', v)} type="number" />
                <EditableReportField label="Carga Total Instalada" value={result.electricalDistribution.installedLoad} onChange={v => handleUpdate('electricalDistribution', 'installedLoad', v)} />
            </div>

            <div className="bg-slate-900 rounded-3xl border border-slate-800 p-6">
                <h4 className="font-bold text-white text-lg mb-3">Observações</h4>
                <textarea
                    value={result.observations}
                    onChange={e => handleUpdate('observations', 'observations', e.target.value)}
                    className="w-full bg-black/20 p-3 rounded-lg text-sm text-slate-300 min-h-[100px] border border-slate-700 focus:ring-1 focus:ring-indigo-500 outline-none"
                />
            </div>
        </div>
    );
};

const EditableReportField = ({ label, value, onChange, type = 'text', readOnly = false }: { label: string, value: string | number, onChange?: (v: any) => void, type?: string, readOnly?: boolean }) => (
    <div className="flex justify-between items-center bg-black/20 p-3 rounded-lg w-full">
        <p className="text-sm text-slate-400">{label}</p>
        <input 
            type={type}
            value={value}
            onChange={e => onChange?.(type === 'number' ? parseInt(e.target.value) || 0 : e.target.value)}
            readOnly={readOnly}
            className={`font-bold text-white text-sm bg-transparent text-right w-24 outline-none ${readOnly ? 'text-slate-500' : 'focus:ring-1 focus:ring-indigo-500 rounded px-1'}`}
        />
    </div>
);

// --- MODAIS E HELPERS ---
const NewContactModal = ({ onClose, onCreated }: any) => {
  const { addContact } = useContext(AppContext)!;
  const [f, setF] = useState({ name: '', cpf: '', phone: '', email: '' });
  return (
    <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-[200] flex items-end">
      <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} className="bg-slate-900 w-full rounded-t-[40px] p-10 space-y-6 shadow-2xl border-t border-slate-800">
        <div className="flex justify-between items-center mb-2"><h2 className="text-2xl font-black text-white tracking-tight">Novo Cadastro</h2><button onClick={onClose} className="bg-slate-800 p-2 rounded-xl text-slate-500 active:scale-90 transition-transform"><X /></button></div>
        <InputLabel label="Nome Completo" value={f.name} onChange={(v: string) => setF({...f, name: v})} />
        <div className="grid grid-cols-2 gap-4"><InputLabel label="CPF" value={f.cpf} onChange={(v: string) => setF({...f, cpf: v})} /><InputLabel label="WhatsApp" value={f.phone} onChange={(v: string) => setF({...f, phone: v})} /></div>
        <InputLabel label="Localidade" value={f.email} onChange={(v: string) => setF({...f, email: v})} />
        <button onClick={async () => { if(f.name && f.phone){ const id = await addContact({ ...f, status: 'lead', pipelineStageId: 'novo' }); onCreated(id); onClose(); } }} className="w-full bg-indigo-600 p-6 rounded-3xl text-white font-black text-sm uppercase tracking-widest shadow-2xl mt-4 active:scale-95 transition-transform">Salvar Registro CRM</button>
      </motion.div>
    </div>
  );
};

const CRMSearch = ({ onBack, onSelectContact }: any) => {
  const { contacts } = useContext(AppContext)!;
  const [q, setQ] = useState('');
  const filtered = q ? contacts.filter(c => normalizeString(c.name).includes(normalizeString(q)) || (c.cpfNormalized && c.cpfNormalized.includes(q))) : contacts;
  return (
    <div className="p-6 h-full flex flex-col bg-slate-950">
      <div className="flex items-center gap-4 mb-10 shrink-0">
        <button onClick={onBack} className="bg-slate-900 p-3 rounded-2xl text-slate-500 shadow-xl border border-slate-800 active:scale-90 transition-transform"><X size={20}/></button>
        <input placeholder="Buscar Contato..." className="bg-slate-900 border border-slate-800 p-5 rounded-3xl flex-1 text-white outline-none text-sm font-bold shadow-inner" value={q} onChange={e => setQ(e.target.value)} />
      </div>
      <div className="flex-1 overflow-y-auto pb-20 pr-1 scrollbar-hide">
        {filtered.map(c => (
          <div key={c.id} onClick={() => onSelectContact(c.id)} className="bg-slate-900 p-6 rounded-[36px] border border-slate-800 flex justify-between items-center shadow-lg active:scale-[0.98] transition-all mb-4 overflow-hidden">
            <div className="flex flex-col flex-1 min-w-0 pr-4 overflow-hidden"> 
              <span className="text-white font-black tracking-tight truncate">{c.name}</span> 
              <span className="text-[10px] text-slate-500 font-bold uppercase tracking-widest truncate">{c.cpf || 'Sem CPF'}</span> 
            </div>
            <ChevronRight size={18} className="text-slate-700 shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
};

const InputLabel = ({ label, value, onChange, type = "text" }: any) => (
  <div className="space-y-1.5"><label className="text-[10px] text-slate-500 font-black uppercase ml-3 tracking-widest">{label}</label><input type={type} className="w-full bg-slate-800 p-5 rounded-2xl text-white outline-none border border-white/5 font-bold focus:border-indigo-500 transition-all shadow-inner" value={value} onChange={e => onChange?.(e.target.value)} /></div>
);

const TextareaLabel = ({ label, value, onChange }: any) => (
  <div className="space-y-1.5">
    <label className="text-[10px] text-slate-500 font-black uppercase ml-3 tracking-widest">{label}</label>
    <textarea
      className="w-full bg-slate-800 p-5 rounded-3xl text-white outline-none border border-white/5 font-bold focus:border-indigo-500 transition-all shadow-inner min-h-[120px] resize-y"
      value={value}
      onChange={e => onChange?.(e.target.value)}
    />
  </div>
);


const TabButton: React.FC<any> = ({ icon: Icon, label, active, onClick }) => (
  <button onClick={onClick} className={`flex flex-col items-center gap-1.5 w-14 group relative transition-all ${active ? 'text-indigo-400' : 'text-slate-500 hover:text-slate-300'}`}>{active && <motion.div layoutId="nav-active" className="absolute -top-3 w-8 h-1 bg-indigo-500 rounded-full shadow-[0_0_10px_rgba(79,70,229,0.5)]" />}<Icon size={22} strokeWidth={active ? 3 : 2} className="transition-transform group-active:scale-90" /><span className="text-[7px] font-black uppercase tracking-widest">{label}</span></button>
);

const TransactionItem: React.FC<{ transaction: Transaction; onDelete: () => void }> = ({ transaction, onDelete }) => (
  <div className="bg-slate-900 p-5 rounded-[36px] border border-slate-800 flex items-center justify-between group shadow-xl transition-all hover:border-slate-700">
    <div className="flex items-center gap-4 flex-1 min-w-0 pr-4">
      <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${transaction.type === 'INCOME' ? 'bg-emerald-500/10 text-emerald-500 shadow-[inset_0_0_10px_rgba(16,185,129,0.1)]' : 'bg-rose-500/10 text-rose-500'}`}>{transaction.type === 'INCOME' ? <TrendingUp size={20} /> : <TrendingDown size={20} />}</div>
      <div className="flex-1 min-w-0 overflow-hidden">
        <p className="text-white font-black text-sm tracking-tight leading-none mb-1 truncate">{transaction.description}</p>
        <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest truncate">{transaction.category}</p>
      </div>
    </div>
    <div className="flex items-center gap-3 shrink-0">
      <p className={`font-black text-base tracking-tighter ${transaction.type === 'INCOME' ? 'text-emerald-500' : 'text-white'}`}>R$ {transaction.amount.toLocaleString('pt-BR')}</p>
      <button onClick={onDelete} className="text-slate-800 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-all"><Trash2 size={18} /></button>
    </div>
  </div>
);

const StatusBadge: React.FC<{ status: BudgetStatus }> = ({ status }) => (
  <span className={`text-[8px] px-3 py-1.5 rounded-full border font-black tracking-widest shrink-0 ${status === 'ACCEPTED' ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20 shadow-inner' : 'bg-amber-500/10 text-amber-500 border-amber-500/20 shadow-inner'}`}>{status === 'ACCEPTED' ? 'FECHADO' : 'PENDENTE'}</span>
);

export default App;
