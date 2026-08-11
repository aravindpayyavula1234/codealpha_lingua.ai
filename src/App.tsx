import { useState, useEffect, useCallback } from 'react';
import { 
  Volume2, 
  Copy, 
  Check, 
  Trash2, 
  ArrowLeftRight, 
  Sparkles, 
  X, 
  Globe, 
  AlertCircle, 
  BookOpen, 
  History,
  BookMarked,
  Tag,
  Repeat,
  User as UserIcon,
  LogOut,
  LogIn,
  Database
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { SynonymAntonymItem, ExampleSentence, HistoryItem, Language, TranslationResponse, User } from './types';
import LoginPage from './components/LoginPage';
import { 
  saveTranslationToFirestore, 
  subscribeToTranslationHistory, 
  clearUserHistoryInFirestore,
  testFirestoreConnection,
  saveUserProfileToFirestore
} from './firebase';

const LANGUAGES: Language[] = [
  { code: 'en', name: 'English', native: 'English' },
  { code: 'es', name: 'Spanish', native: 'Español' },
  { code: 'fr', name: 'French', native: 'Français' },
  { code: 'de', name: 'German', native: 'Deutsch' },
  { code: 'it', name: 'Italian', native: 'Italiano' },
  { code: 'pt', name: 'Portuguese', native: 'Português' },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी' },
  { code: 'ja', name: 'Japanese', native: '日本語' },
  { code: 'zh', name: 'Chinese', native: '简体中文' },
  { code: 'ko', name: 'Korean', native: '한국어' },
  { code: 'ar', name: 'Arabic', native: 'العربية' },
  { code: 'ru', name: 'Russian', native: 'Русский' },
];

const QUICK_PHRASES: Record<string, string[]> = {
  en: [
    "happy",
    "courageous",
    "Where is the nearest train station?",
    "beautiful",
    "innovation"
  ],
  es: [
    "feliz",
    "valiente",
    "¿Dónde está la estación de tren más cercana?",
    "hermoso",
    "innovación"
  ],
  fr: [
    "heureux",
    "courageux",
    "Où se trouve la gare la plus proche ?",
    "magnifique",
    "innovation"
  ],
  de: [
    "glücklich",
    "mutig",
    "Wo ist der nächste Bahnhof?",
    "wunderschön",
    "Innovation"
  ],
  it: [
    "felice",
    "coraggioso",
    "Dov'è la stazione ferroviaria più vicina?",
    "bellissimo",
    "innovazione"
  ],
  ja: [
    "幸せ",
    "勇敢な",
    "一番近い駅はどこですか？",
    "美しい",
    "革新"
  ]
};

interface Toast {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export default function App() {
  // Navigation & User Auth view mode
  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    try {
      const saved = localStorage.getItem('lingua_user');
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  });

  const [viewMode, setViewMode] = useState<'app' | 'login'>('app');

  // Translator core state
  const [inputText, setInputText] = useState('');
  const [outputText, setOutputText] = useState('');
  const [sourceLang, setSourceLang] = useState('en');
  const [targetLang, setTargetLang] = useState('es');
  const [isTranslating, setIsTranslating] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  
  // Lexicon features
  const [synonyms, setSynonyms] = useState<SynonymAntonymItem[]>([]);
  const [antonyms, setAntonyms] = useState<SynonymAntonymItem[]>([]);
  const [partOfSpeech, setPartOfSpeech] = useState<string>('');
  const [exampleSentences, setExampleSentences] = useState<ExampleSentence[]>([]);

  // UI state
  const [copiedInput, setCopiedInput] = useState(false);
  const [copiedOutput, setCopiedOutput] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [isDbConnected, setIsDbConnected] = useState(true);

  // Test Firestore Connection on startup
  useEffect(() => {
    testFirestoreConnection().then(connected => {
      setIsDbConnected(connected);
    });
  }, []);

  // Save/Load historical logs with Firestore Realtime Sync
  useEffect(() => {
    let unsubscribe: () => void = () => {};

    // First load from local storage cache for instant UI rendering
    try {
      const storageKey = currentUser ? `translation_history_${currentUser.id}` : 'translation_history_guest';
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        setHistory(JSON.parse(stored));
      }
    } catch (e) {
      console.error("Failed loading cached history", e);
    }

    // Subscribe to Firebase Firestore database updates
    unsubscribe = subscribeToTranslationHistory(currentUser?.id, (items) => {
      if (items && items.length > 0) {
        setHistory(items);
        const storageKey = currentUser ? `translation_history_${currentUser.id}` : 'translation_history_guest';
        localStorage.setItem(storageKey, JSON.stringify(items));
      }
    });

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [currentUser]);

  const saveToHistory = async (
    source: string, 
    result: string, 
    srcL: string, 
    tgtL: string,
    syns?: SynonymAntonymItem[],
    ants?: SynonymAntonymItem[],
    pos?: string
  ) => {
    if (!source.trim() || !result.trim()) return;
    try {
      const newItem: HistoryItem = {
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
        userId: currentUser?.id || 'guest',
        sourceText: source.trim(),
        translatedText: result.trim(),
        sourceLang: srcL,
        targetLang: tgtL,
        synonyms: syns,
        antonyms: ants,
        partOfSpeech: pos,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      
      const storageKey = currentUser ? `translation_history_${currentUser.id}` : 'translation_history_guest';
      const updated = [newItem, ...history.filter(item => item.sourceText !== source.trim()).slice(0, 7)];
      setHistory(updated);
      localStorage.setItem(storageKey, JSON.stringify(updated));

      // Save into Firebase Firestore database
      await saveTranslationToFirestore(newItem);
    } catch (e) {
      console.error("Failed to save translation to database", e);
    }
  };

  const clearHistory = async () => {
    setHistory([]);
    const storageKey = currentUser ? `translation_history_${currentUser.id}` : 'translation_history_guest';
    localStorage.removeItem(storageKey);
    await clearUserHistoryInFirestore(currentUser?.id);
    showToast('Translation history cleared from Firebase database', 'info');
  };

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = String(Date.now() + Math.random());
    setToasts(prev => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  };

  const handleLoginSuccess = (user: User) => {
    setCurrentUser(user);
    localStorage.setItem('lingua_user', JSON.stringify(user));
    setViewMode('app');
  };

  const handleLogout = () => {
    setCurrentUser(null);
    localStorage.removeItem('lingua_user');
    setShowUserDropdown(false);
    showToast('Logged out successfully', 'info');
  };

  // Copy handler
  const handleCopy = async (text: string, isOutput: boolean) => {
    if (!text.trim()) {
      showToast('Nothing to copy', 'info');
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      if (isOutput) {
        setCopiedOutput(true);
        setTimeout(() => setCopiedOutput(false), 2000);
      } else {
        setCopiedInput(true);
        setTimeout(() => setCopiedInput(false), 2000);
      }
      showToast('Copied to clipboard!', 'success');
    } catch (err) {
      showToast('Unable to copy automatically.', 'error');
    }
  };

  // Text-to-speech audio reader
  const handleSpeak = (text: string, langCode: string) => {
    if (!text.trim()) {
      showToast('No translation to read aloud', 'info');
      return;
    }
    
    if (!('speechSynthesis' in window)) {
      showToast('Your browser does not support text-to-speech.', 'error');
      return;
    }

    try {
      if (window.speechSynthesis.speaking) {
        window.speechSynthesis.cancel();
        setIsSpeaking(false);
        showToast('Playback stopped', 'info');
        return;
      }

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = langCode;
      
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = (e) => {
        setIsSpeaking(false);
        if (e.error !== 'interrupted') {
          showToast('Speech playback issue encountered.', 'error');
        }
      };

      window.speechSynthesis.speak(utterance);
    } catch (err) {
      setIsSpeaking(false);
      showToast('Audio playback error', 'error');
    }
  };

  // Swap translation languages
  const handleSwap = () => {
    setSourceLang(targetLang);
    setTargetLang(sourceLang);
    setInputText(outputText);
    setOutputText(inputText);
    setSynonyms([]);
    setAntonyms([]);
    setPartOfSpeech('');
    setExampleSentences([]);
    showToast('Languages swapped!', 'success');
  };

  // Core API call using Express backend + Gemini 3.6 Flash
  const handleTranslate = useCallback(async (textToTranslate: string = inputText) => {
    const trimmed = textToTranslate.trim();
    if (!trimmed) {
      showToast('Please type a word or phrase to translate.', 'info');
      return;
    }

    setIsTranslating(true);

    try {
      const response = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: trimmed,
          sourceLang,
          targetLang,
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! Status: ${response.status}`);
      }

      const data: TranslationResponse = await response.json();

      setOutputText(data.translatedText || '');
      setPartOfSpeech(data.partOfSpeech || '');
      setSynonyms(data.synonyms || []);
      setAntonyms(data.antonyms || []);
      setExampleSentences(data.exampleSentences || []);

      saveToHistory(
        trimmed,
        data.translatedText || '',
        sourceLang,
        targetLang,
        data.synonyms,
        data.antonyms,
        data.partOfSpeech
      );
    } catch (err) {
      console.error('Translation error:', err);
      showToast('Translation request failed. Please try again.', 'error');
    } finally {
      setIsTranslating(false);
    }
  }, [inputText, sourceLang, targetLang, currentUser]);

  const handleClear = () => {
    setInputText('');
    setOutputText('');
    setSynonyms([]);
    setAntonyms([]);
    setPartOfSpeech('');
    setExampleSentences([]);
    showToast('Text cleared', 'info');
  };

  const fillPhrase = (phrase: string) => {
    setInputText(phrase);
    handleTranslate(phrase);
  };

  // If viewMode === 'login', render the dedicated Login Page component
  if (viewMode === 'login') {
    return (
      <LoginPage 
        onLogin={handleLoginSuccess}
        onSkipAsGuest={() => setViewMode('app')}
        showToast={showToast}
      />
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-600 via-purple-600 to-rose-500 flex flex-col font-sans text-gray-100 pb-12">
      
      {/* Toast Alert Drawer container */}
      <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
        <AnimatePresence>
          {toasts.map(toast => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: -20, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              className={`p-4 rounded-xl shadow-lg border flex items-center gap-3 backdrop-blur-md pointer-events-auto ${
                toast.type === 'success' 
                  ? 'bg-emerald-950/90 text-emerald-300 border-emerald-500/30' 
                  : toast.type === 'error'
                  ? 'bg-rose-950/90 text-rose-300 border-rose-500/30'
                  : 'bg-indigo-950/90 text-indigo-300 border-indigo-500/30'
              }`}
            >
              {toast.type === 'error' ? (
                <AlertCircle size={18} className="text-rose-400 shrink-0" />
              ) : (
                <Globe size={18} className="text-emerald-400 shrink-0" />
              )}
              <span className="text-xs sm:text-sm font-medium">{toast.message}</span>
              <button 
                onClick={() => setToasts(prev => prev.filter(t => t.id !== toast.id))}
                className="ml-auto text-gray-400 hover:text-white p-0.5 rounded-lg"
              >
                <X size={14} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Navigation Bar matching Workspace Theme */}
      <nav className="h-16 shrink-0 flex items-center justify-between px-6 sm:px-8 bg-white/10 backdrop-blur-md border-b border-white/20 select-none mb-6 relative z-40">
        <div className="flex items-center gap-3 cursor-pointer" onClick={() => setViewMode('app')}>
          <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center shadow-lg">
            <span className="text-indigo-600 font-bold text-xl">L</span>
          </div>
          <span className="text-white font-semibold text-lg tracking-tight font-display">LINGUA.AI</span>
        </div>
        
        <div className="flex items-center gap-4 text-white/90 text-sm font-medium">
          <div className="hidden sm:flex items-center gap-2 px-3 py-1 bg-white/10 backdrop-blur-sm rounded-full border border-white/20">
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400"></span>
            </span>
            <span className="text-[10px] font-mono font-bold tracking-wider text-emerald-100">SYSTEMS ACTIVE</span>
          </div>

          {/* User Account State */}
          {currentUser ? (
            <div className="relative">
              <button
                onClick={() => setShowUserDropdown(!showUserDropdown)}
                className="flex items-center gap-2.5 px-3 py-1.5 bg-white/15 hover:bg-white/25 rounded-full border border-white/20 transition-all cursor-pointer"
              >
                {currentUser.avatarUrl ? (
                  <img src={currentUser.avatarUrl} alt={currentUser.name} className="w-6 h-6 rounded-full object-cover bg-white" />
                ) : (
                  <div className="w-6 h-6 rounded-full bg-indigo-500 flex items-center justify-center text-white text-xs font-bold">
                    {currentUser.name.charAt(0)}
                  </div>
                )}
                <span className="text-xs font-bold text-white max-w-[100px] truncate">{currentUser.name}</span>
              </button>

              {/* User Dropdown Menu */}
              {showUserDropdown && (
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-2xl border border-slate-100 py-2 text-slate-800 z-50 animate-in fade-in zoom-in-95">
                  <div className="px-4 py-2 border-b border-slate-100">
                    <p className="text-xs font-bold text-slate-800">{currentUser.name}</p>
                    <p className="text-[11px] text-slate-400 truncate">{currentUser.email}</p>
                  </div>
                  <button
                    onClick={() => {
                      setShowUserDropdown(false);
                      showToast(`Personalized workspace active for ${currentUser.name}`, 'info');
                    }}
                    className="w-full text-left px-4 py-2 text-xs font-semibold hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                  >
                    <UserIcon size={14} className="text-indigo-600" />
                    <span>My Profile</span>
                  </button>
                  <button
                    onClick={handleLogout}
                    className="w-full text-left px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer border-t border-slate-100 mt-1"
                  >
                    <LogOut size={14} />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              onClick={() => setViewMode('login')}
              className="flex items-center gap-2 px-4 py-1.5 bg-white text-indigo-700 hover:bg-indigo-50 rounded-full font-bold text-xs shadow-md transition-all cursor-pointer"
            >
              <LogIn size={14} />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </nav>

      {/* Main Core Form Card Container */}
      <main className="flex-grow max-w-5xl w-full mx-auto px-4 sm:px-8 flex flex-col gap-6">
        
        {/* Header Title */}
        <div className="text-center">
          <h1 className="text-3xl sm:text-5xl font-bold text-white mb-2 font-display tracking-tight">
            Universal Translator & Lexicon
          </h1>
          <p className="text-indigo-100/90 text-sm sm:text-base font-medium opacity-80 max-w-xl mx-auto">
            Translates words and sentences with synonyms, antonyms, and context examples.
          </p>
        </div>

        {/* Translator Interface */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 relative">
          
          {/* Floating Swap button inside md screens */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 hidden md:block">
            <motion.button
              whileHover={{ scale: 1.15, rotate: 180 }}
              whileTap={{ scale: 0.9 }}
              onClick={handleSwap}
              type="button"
              className="p-3 bg-white hover:bg-slate-50 active:bg-slate-100 text-indigo-600 rounded-full shadow-2xl border border-indigo-100 transition-all flex items-center justify-center cursor-pointer"
              title="Swap Languages"
            >
              <ArrowLeftRight className="w-5 h-5" />
            </motion.button>
          </div>

          {/* Input Panel Box */}
          <div className="bg-white rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-slate-100 transition-all duration-300">
            <div className="h-14 bg-slate-50 border-b border-slate-100 flex items-center px-6 justify-between shrink-0 select-none">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">From</span>
                <div className="relative">
                  <select 
                    value={sourceLang}
                    onChange={(e) => setSourceLang(e.target.value)}
                    className="appearance-none bg-indigo-50/80 hover:bg-indigo-100/80 text-xs sm:text-sm font-semibold text-indigo-700 px-4 py-1.5 pr-7 rounded-full outline-none border border-indigo-100 cursor-pointer transition-colors"
                  >
                    {LANGUAGES.map(lang => (
                      <option key={lang.code} value={lang.code} className="bg-white text-slate-800 text-sm">
                        {lang.name} ({lang.native})
                      </option>
                    ))}
                  </select>
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[9px] text-indigo-500 pointer-events-none">▼</span>
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                {inputText.length > 0 && (
                  <button 
                    onClick={handleClear}
                    className="p-1.5 hover:bg-slate-200/60 rounded-lg text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                    title="Clear Text"
                  >
                    <Trash2 size={15} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleCopy(inputText, false)}
                  className="p-1.5 hover:bg-slate-200/60 rounded-lg text-slate-400 hover:text-indigo-600 transition-colors flex items-center gap-1 cursor-pointer"
                  title="Copy Input Text"
                >
                  {copiedInput ? <Check size={15} className="text-emerald-500" /> : <Copy size={15} />}
                </button>
              </div>
            </div>

            <div className="flex-1 p-6 sm:p-8 min-h-[160px] flex flex-col">
              <textarea
                className="w-full h-40 bg-transparent text-slate-800 placeholder-slate-400 text-xl sm:text-2xl font-medium outline-none resize-none leading-relaxed py-2 flex-grow"
                placeholder="Enter a word or sentence..."
                value={inputText}
                maxLength={2000}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    handleTranslate();
                  }
                }}
              />
            </div>

            <div className="h-12 px-6 flex items-center justify-between text-xs text-slate-400 border-t border-slate-50 bg-slate-50/50 font-mono shrink-0 select-none">
              <span>{inputText.length} / 2000 chars</span>
              <span className="hidden sm:inline opacity-75">Press Ctrl+Enter to translate</span>
            </div>
          </div>

          {/* Output Panel Box */}
          <div className="bg-white/95 backdrop-blur-xs rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-white/20 transition-all duration-300 relative">
            <div className="h-14 bg-indigo-600/5 border-b border-indigo-100 flex items-center px-6 justify-between shrink-0 select-none">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">To</span>
                <div className="relative">
                  <select 
                    value={targetLang}
                    onChange={(e) => setTargetLang(e.target.value)}
                    className="appearance-none bg-indigo-50/80 hover:bg-indigo-100/80 text-xs sm:text-sm font-semibold text-indigo-700 px-4 py-1.5 pr-7 rounded-full outline-none border border-indigo-100 cursor-pointer transition-colors"
                  >
                    {LANGUAGES.map(lang => (
                      <option key={lang.code} value={lang.code} className="bg-white text-slate-800 text-sm">
                        {lang.name} ({lang.native})
                      </option>
                    ))}
                  </select>
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[9px] text-indigo-500 pointer-events-none">▼</span>
                </div>
                {partOfSpeech && (
                  <span className="ml-2 text-[11px] font-bold uppercase tracking-wide px-2.5 py-0.5 bg-indigo-100 text-indigo-700 rounded-full">
                    {partOfSpeech}
                  </span>
                )}
              </div>
              
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleSpeak(outputText, targetLang)}
                  className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                    isSpeaking 
                      ? 'bg-rose-500/10 text-rose-500 animate-pulse' 
                      : 'hover:bg-slate-100 text-slate-400 hover:text-indigo-600'
                  }`}
                  title={isSpeaking ? "Pause Audio" : "Listen 🔊"}
                >
                  <Volume2 size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy(outputText, true)}
                  className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-indigo-600 transition-colors cursor-pointer"
                  title="Copy Translation Result"
                >
                  {copiedOutput ? <Check size={16} className="text-emerald-500" /> : <Copy size={16} />}
                </button>
              </div>
            </div>

            {/* Simulated overlay loader when fetching API */}
            <div className="flex-1 p-6 sm:p-8 min-h-[160px] relative flex flex-col">
              <AnimatePresence>
                {isTranslating && (
                  <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 bg-white/80 backdrop-blur-xs rounded-3xl flex flex-col items-center justify-center gap-3 z-20"
                  >
                    <div className="w-8 h-8 rounded-full border-2 border-indigo-600/30 border-t-indigo-500 animate-spin" />
                    <span className="text-xs text-indigo-600 font-bold tracking-wide">Syncing lexicon & translation...</span>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className={`text-xl sm:text-2xl leading-relaxed h-full overflow-y-auto pr-1 select-text h-40 flex-grow font-medium ${
                outputText ? 'text-indigo-900' : 'text-slate-400 italic font-normal'
              }`}>
                {outputText || "The translation result will appear here dynamically..."}
              </div>
            </div>

            <div className="h-12 bg-slate-50 border-t border-slate-100 px-6 flex items-center justify-between shrink-0 font-mono select-none">
              <span className="flex items-center gap-1.5 text-xs text-slate-400 font-medium">
                <Sparkles size={13} className="text-indigo-500 animate-pulse" /> Ready
              </span>
              <span className="text-xs text-indigo-600 font-bold uppercase bg-indigo-50/85 px-2.5 py-1 rounded">
                Target: {LANGUAGES.find(l => l.code === targetLang)?.name}
              </span>
            </div>
          </div>

        </div>

        {/* Translation Submit Button */}
        <div className="flex flex-col sm:flex-row gap-3 items-stretch">
          <motion.button
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.99 }}
            onClick={() => handleTranslate()}
            disabled={isTranslating || !inputText.trim()}
            className={`flex-grow py-4 px-6 rounded-2xl text-white font-bold text-base sm:text-lg transition-all shadow-xl flex items-center justify-center gap-2 select-none cursor-pointer ${
              !inputText.trim() 
                ? 'bg-white/10 text-white/40 border border-white/10 cursor-not-allowed shadow-none' 
                : 'bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 shadow-indigo-600/20 active:shadow-none border border-indigo-500/30'
            }`}
          >
            {isTranslating ? (
              <>
                <div className="w-5 h-5 rounded-full border-2 border-white/20 border-t-white animate-spin" />
                <span>Processing...</span>
              </>
            ) : (
              <>
                <Globe size={18} className="animate-spin-slow" />
                <span>Translate & Get Synonyms</span>
              </>
            )}
          </motion.button>
        </div>

        {/* Synonyms & Antonyms Cards Section */}
        {(synonyms.length > 0 || antonyms.length > 0) && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* Synonyms Card */}
            {synonyms.length > 0 && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white/95 backdrop-blur-md rounded-3xl p-6 shadow-xl border border-white/20 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between border-b border-emerald-100 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
                      <Tag size={16} />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-800 text-sm sm:text-base">Synonyms (Similar Words)</h3>
                      <p className="text-[11px] text-slate-500">Words with similar meanings</p>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                    {synonyms.length} items
                  </span>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  {synonyms.map((item, idx) => (
                    <motion.button
                      key={idx}
                      whileHover={{ scale: 1.03 }}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => fillPhrase(item.word)}
                      className="group flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200/80 rounded-xl text-xs font-medium transition-all cursor-pointer shadow-2xs"
                      title={`Click to lookup: "${item.word}"`}
                    >
                      <span className="font-bold">{item.word}</span>
                      <span className="text-emerald-600 font-normal opacity-85">({item.translation})</span>
                    </motion.button>
                  ))}
                </div>
              </motion.div>
            )}

            {/* Antonyms Card */}
            {antonyms.length > 0 && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white/95 backdrop-blur-md rounded-3xl p-6 shadow-xl border border-white/20 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between border-b border-rose-100 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="p-2 bg-rose-100 text-rose-700 rounded-xl">
                      <Repeat size={16} />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-800 text-sm sm:text-base">Antonyms (Opposites)</h3>
                      <p className="text-[11px] text-slate-500">Words with opposite meanings</p>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold text-rose-700 bg-rose-50 px-2.5 py-1 rounded-full">
                    {antonyms.length} items
                  </span>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  {antonyms.map((item, idx) => (
                    <motion.button
                      key={idx}
                      whileHover={{ scale: 1.03 }}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => fillPhrase(item.word)}
                      className="group flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-900 border border-rose-200/80 rounded-xl text-xs font-medium transition-all cursor-pointer shadow-2xs"
                      title={`Click to lookup: "${item.word}"`}
                    >
                      <span className="font-bold">{item.word}</span>
                      <span className="text-rose-600 font-normal opacity-85">({item.translation})</span>
                    </motion.button>
                  ))}
                </div>
              </motion.div>
            )}

          </section>
        )}

        {/* Example Sentences Section */}
        {exampleSentences.length > 0 && (
          <motion.section 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white/95 backdrop-blur-md rounded-3xl p-6 shadow-xl border border-white/20 flex flex-col gap-3"
          >
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <div className="p-2 bg-indigo-100 text-indigo-700 rounded-xl">
                <BookMarked size={16} />
              </div>
              <div>
                <h3 className="font-bold text-slate-800 text-sm sm:text-base">Example Context Sentences</h3>
                <p className="text-[11px] text-slate-500">How to use this word in conversation</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              {exampleSentences.map((example, idx) => (
                <div key={idx} className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex flex-col gap-1.5">
                  <p className="text-xs sm:text-sm font-semibold text-slate-800">"{example.source}"</p>
                  <p className="text-xs text-indigo-700 font-medium italic">"{example.target}"</p>
                </div>
              ))}
            </div>
          </motion.section>
        )}

        {/* Try Out Preset Chips */}
        <section className="flex flex-col gap-3 bg-white/10 backdrop-blur-md border border-white/15 p-5 rounded-3xl">
          <h2 className="text-xs font-bold text-white uppercase tracking-wider font-mono flex items-center gap-2">
            <BookOpen size={13} className="text-indigo-200" /> Need inspiration? Try a preset
          </h2>
          <div className="flex flex-wrap gap-2 pt-1">
            {(QUICK_PHRASES[sourceLang] || QUICK_PHRASES['en']).map((phrase, idx) => (
              <button
                key={idx}
                onClick={() => fillPhrase(phrase)}
                className="text-xs bg-white/10 hover:bg-white/20 text-white border border-white/10 px-3.5 py-2 rounded-xl transition-all text-left truncate max-w-full duration-250 cursor-pointer font-semibold shadow-xs"
              >
                "{phrase}"
              </button>
            ))}
          </div>
        </section>

        {/* Translation History Tray */}
        {history.length > 0 && (
          <section className="flex flex-col gap-3 bg-white/10 backdrop-blur-md border border-white/15 p-5 rounded-3xl">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold text-white uppercase tracking-wider font-mono flex items-center gap-2">
                <History size={13} className="text-indigo-200" /> 
                {currentUser ? `${currentUser.name}'s Translation Logs` : 'Recent Translation Logs'}
              </h2>
              <button
                onClick={clearHistory}
                className="text-white/60 hover:text-rose-300 transition-colors text-xs font-semibold cursor-pointer"
              >
                Clear logs
              </button>
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {history.map((hItem) => {
                const srcLabel = LANGUAGES.find(l => l.code === hItem.sourceLang)?.name || hItem.sourceLang;
                const tgtLabel = LANGUAGES.find(l => l.code === hItem.targetLang)?.name || hItem.targetLang;
                return (
                  <div 
                    key={hItem.id} 
                    className="p-4 bg-white/5 hover:bg-white/10 rounded-2xl border border-white/10 flex flex-col justify-between items-start gap-2 transition-all duration-200 text-xs"
                  >
                    <div className="w-full min-w-0">
                      <div className="flex items-center gap-2 text-[10px] text-indigo-200 font-mono mb-1 select-none">
                        <span className="font-bold text-white">{srcLabel}</span>
                        <span>→</span>
                        <span className="font-bold text-indigo-100">{tgtLabel}</span>
                        {hItem.partOfSpeech && (
                          <span className="bg-white/20 text-white px-1.5 py-0.2 rounded text-[9px] font-sans font-medium">
                            {hItem.partOfSpeech}
                          </span>
                        )}
                        <span className="opacity-55">•</span>
                        <span>{hItem.timestamp}</span>
                      </div>
                      <p className="text-white font-semibold truncate leading-normal">{hItem.sourceText}</p>
                      <p className="text-indigo-100/85 truncate leading-normal mt-0.5">{hItem.translatedText}</p>
                      
                      {hItem.synonyms && hItem.synonyms.length > 0 && (
                        <div className="flex gap-1 flex-wrap mt-2 pt-1 border-t border-white/10">
                          <span className="text-[10px] text-emerald-300 font-medium">Synonyms:</span>
                          {hItem.synonyms.slice(0, 3).map((s, idx) => (
                            <span key={idx} className="text-[10px] text-white/80 bg-white/10 px-1.5 py-0.5 rounded">
                              {s.word}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    
                    <button
                      onClick={() => {
                        setInputText(hItem.sourceText);
                        setOutputText(hItem.translatedText);
                        setSourceLang(hItem.sourceLang);
                        setTargetLang(hItem.targetLang);
                        setSynonyms(hItem.synonyms || []);
                        setAntonyms(hItem.antonyms || []);
                        setPartOfSpeech(hItem.partOfSpeech || '');
                        showToast('Restored translation from history', 'success');
                      }}
                      className="px-3 py-1 bg-white/20 hover:bg-white text-[10px] text-white hover:text-indigo-600 rounded-lg font-bold transition-all mt-1 cursor-pointer shadow-xs"
                    >
                      Restore
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

      </main>

      {/* Styled Footer Status Bar */}
      <footer className="h-10 mt-12 px-6 sm:px-8 bg-black/20 flex items-center justify-between text-[10px] text-white/50 w-full shrink-0 select-none font-mono">
        <div className="flex gap-4">
          <span>Status: Connected</span>
          <span>Engine: Neural Lexicon v4.2</span>
          {currentUser && <span className="text-indigo-200">User: {currentUser.email}</span>}
        </div>
        <div>© {new Date().getFullYear()} Lingua Global Systems</div>
      </footer>
    </div>
  );
}
