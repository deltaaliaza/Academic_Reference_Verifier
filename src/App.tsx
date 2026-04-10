import React, { useState, useEffect } from 'react';
import { Loader2, CheckCircle2, AlertTriangle, AlertCircle, HelpCircle, ChevronDown, ChevronUp, Database, ExternalLink, Info, Key, Languages } from 'lucide-react';
import { parseReference, generateExplanation } from './lib/gemini';
import pLimit from 'p-limit';

const translations: any = {
  zh: {
    title: "學術引用驗證工具",
    beta: "測試版",
    description: "貼入最多 20 條學術引用（每行一條），以驗證其是否與外部學術元數據來源一致。可使用 AI 輔助將引用文獻整理成每行一條。",
    configured: "已配置",
    availableLimited: "可用 (未配置)",
    unavailable: "不可用 (未配置)",
    providersUnavailable: "部分提供者不可用",
    providersSkipped: "以下提供者因未配置 API 而無法使用：",
    addKeys: "請在設定中添加 API 金鑰以啟用它們。",
    apiGuidance: "API 申請與設定指引",
    optional: "非強制 (Optional)",
    recommended: "建議申請 (Recommended)",
    mandatory: "必須申請 (Mandatory)",
    crossrefDesc: "只需提供 Email 即可加入 \"Polite Pool\" 獲得更穩定的存取速度。未設定時仍可使用基本查詢。",
    openalexDesc: "提供免費層級，若需更高額度可申請 API Key。未設定時仍可使用基本查詢。",
    semanticScholarDesc: "必須申請 API Key 才能進行檢索。若未設定，此來源將被跳過。",
    applyGuidance: "申請指引",
    apiTip: "提示：Crossref 與 OpenAlex 在未設定 API 時仍可運作，但 Semantic Scholar 必須設定 API Key 才能正常檢索。",
    references: "引用文獻",
    placeholder: "在此貼入引用文獻，每行一條...",
    refCount: "條引用",
    verifyBtn: "驗證引用",
    verifyingBtn: "驗證中...",
    errorEmpty: "請輸入至少一條引用。",
    errorLimit: "一次最多請輸入 20 條引用。",
    results: "結果",
    statusQueued: "排隊中...",
    statusParsing: "解析中...",
    statusSearching: "搜尋來源中...",
    statusExplaining: "生成說明中...",
    statusError: "錯誤",
    manualReview: "建議手動審核",
    openRecord: "開啟紀錄",
    verifySource: "驗證來源",
    parsedMetadata: "解析後的元數據",
    bestMatch: "最佳外部匹配",
    aiExplanation: "AI 說明",
    matched: "匹配：",
    mismatched: "不匹配/缺失：",
    noCandidate: "在外部來源中找不到候選對象。",
    categoryConfirmed: "已確認",
    categoryLikely: "可能存在但引用有誤",
    categoryNearMatch: "可能的近似匹配",
    categoryNotVerified: "未驗證",
    unknown: "未知"
  },
  en: {
    title: "Academic Reference Verifier",
    beta: "Beta",
    description: "Paste up to 20 academic references (one per line) to verify them against external scholarly metadata sources. You can use AI assistance to organize your references into one per line.",
    configured: "Configured",
    availableLimited: "Available (Limited)",
    unavailable: "Unavailable (Missing Key)",
    providersUnavailable: "Some providers are unavailable",
    providersSkipped: "The following providers are unavailable due to missing API configuration:",
    addKeys: "Add their API keys in the settings to enable them.",
    apiGuidance: "API Application Guidance",
    optional: "Optional",
    recommended: "Recommended",
    mandatory: "Mandatory",
    crossrefDesc: "Simply provide an Email to join the \"Polite Pool\" for more stable access. Basic queries work without it.",
    openalexDesc: "Provides a free tier; apply for an API Key for higher limits. Basic queries work without it.",
    semanticScholarDesc: "An API Key is mandatory for searching. This source will be skipped if not configured.",
    applyGuidance: "Application Guidance",
    apiTip: "Tip: Crossref and OpenAlex work without an API, but Semantic Scholar requires an API Key to function.",
    references: "References",
    placeholder: "Paste references here, one per line...",
    refCount: "references",
    verifyBtn: "Verify References",
    verifyingBtn: "Verifying...",
    errorEmpty: "Please enter at least one reference.",
    errorLimit: "Please enter a maximum of 20 references at a time.",
    results: "Results",
    statusQueued: "Queued...",
    statusParsing: "Parsing...",
    statusSearching: "Searching Sources...",
    statusExplaining: "Generating Explanation...",
    statusError: "Error",
    manualReview: "Manual Review Suggested",
    openRecord: "Open Record",
    verifySource: "Verify Source",
    parsedMetadata: "Parsed Metadata",
    bestMatch: "Best External Match",
    aiExplanation: "AI Explanation",
    matched: "Matched: ",
    mismatched: "Mismatched/Missing: ",
    noCandidate: "No candidate found in external sources.",
    categoryConfirmed: "Confirmed",
    categoryLikely: "Likely Exists But Citation Incorrect",
    categoryNearMatch: "Possible Near Match",
    categoryNotVerified: "Not Verified",
    unknown: "Unknown"
  }
};

export default function App() {
  const [language, setLanguage] = useState<'en' | 'zh'>('zh');
  const t = translations[language];

  const [input, setInput] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [config, setConfig] = useState<any>({ 
    crossref: { isConfigured: false, isMandatory: false }, 
    openalex: { isConfigured: false, isMandatory: false }, 
    semanticScholar: { isConfigured: false, isMandatory: true } 
  });

  useEffect(() => {
    fetch('/api/config')
      .then(res => res.json())
      .then(setConfig)
      .catch(err => console.error('Failed to load config', err));
  }, []);

  const handleVerify = async () => {
    const lines = input.split('\n').filter(line => line.trim().length > 0);
    if (lines.length === 0) {
      setError(t.errorEmpty);
      return;
    }
    if (lines.length > 20) {
      setError(t.errorLimit);
      return;
    }

    setError('');
    setLoading(true);
    
    // Initialize results with queued status
    const initialResults = lines.map(line => ({
      rawInput: line,
      status: 'queued'
    }));
    setResults(initialResults);

    // Limit concurrency to 3 parallel reference verifications
    const limit = pLimit(3);

    const processReference = async (rawRef: string, index: number) => {
      try {
        setResults(prev => {
          const newResults = [...prev];
          newResults[index] = { ...newResults[index], status: 'parsing' };
          return newResults;
        });

        // 1. Parse reference
        const parsed = await parseReference(rawRef);

        setResults(prev => {
          const newResults = [...prev];
          newResults[index] = { ...newResults[index], status: 'searching', parsedMetadata: parsed };
          return newResults;
        });

        // 2. Query external APIs via backend
        const searchResponse = await fetch('/api/searchExternal', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ parsedReference: parsed }),
        });

        if (!searchResponse.ok) {
          throw new Error(`Server error: ${searchResponse.statusText}`);
        }

        const bestScoredMatch = await searchResponse.json();

        setResults(prev => {
          const newResults = [...prev];
          newResults[index] = { ...newResults[index], status: 'explaining', bestCandidate: bestScoredMatch.bestCandidate };
          return newResults;
        });

        // 3. Generate explanation
        const explanation = await generateExplanation(parsed, bestScoredMatch);

        // Determine confirmation URL
        let confirmationUrl = null;
        if (bestScoredMatch.bestCandidate) {
          if (bestScoredMatch.bestCandidate.doi) {
            confirmationUrl = `https://doi.org/${bestScoredMatch.bestCandidate.doi}`;
          } else if (bestScoredMatch.bestCandidate.url) {
            confirmationUrl = bestScoredMatch.bestCandidate.url;
          }
        }

        setResults(prev => {
          const newResults = [...prev];
          newResults[index] = {
            rawInput: rawRef,
            status: 'completed',
            parsedMetadata: parsed,
            bestCandidate: bestScoredMatch.bestCandidate,
            resultCategory: bestScoredMatch.category,
            confidenceScore: bestScoredMatch.score,
            matchedFields: bestScoredMatch.matchedFields,
            mismatchedFields: bestScoredMatch.mismatchedFields,
            explanation,
            confirmationUrl,
            needsManualReview: parsed.needs_manual_review || bestScoredMatch.category === 'not_verified' || bestScoredMatch.category === 'possible_near_match',
          };
          return newResults;
        });
      } catch (err: any) {
        console.error(`Error processing reference: ${rawRef}`, err);
        setResults(prev => {
          const newResults = [...prev];
          newResults[index] = {
            rawInput: rawRef,
            status: 'error',
            error: err.message || 'Failed to process reference',
            resultCategory: 'not_verified',
          };
          return newResults;
        });
      }
    };

    const promises = lines.map((line, index) => limit(() => processReference(line, index)));
    await Promise.all(promises);

    setLoading(false);
  };

  const getBadgeColor = (category: string) => {
    switch (category) {
      case 'confirmed':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'likely_exists_but_citation_incorrect':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'possible_near_match':
        return 'bg-orange-100 text-orange-800 border-orange-200';
      case 'not_verified':
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getIcon = (category: string) => {
    switch (category) {
      case 'confirmed':
        return <CheckCircle2 className="w-4 h-4 text-green-600" />;
      case 'likely_exists_but_citation_incorrect':
        return <AlertTriangle className="w-4 h-4 text-yellow-600" />;
      case 'possible_near_match':
        return <AlertCircle className="w-4 h-4 text-orange-600" />;
      case 'not_verified':
      default:
        return <HelpCircle className="w-4 h-4 text-gray-600" />;
    }
  };

  const formatCategory = (category: string) => {
    if (!category) return t.unknown;
    switch (category) {
      case 'confirmed': return t.categoryConfirmed;
      case 'likely_exists_but_citation_incorrect': return t.categoryLikely;
      case 'possible_near_match': return t.categoryNearMatch;
      case 'not_verified': return t.categoryNotVerified;
      default: return category.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 font-sans p-4 sm:p-8">
      <div className="max-w-5xl mx-auto space-y-8">
        
        <div className="flex justify-start">
          <button 
            onClick={() => setLanguage(language === 'en' ? 'zh' : 'en')}
            className="flex items-center gap-2 px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors shadow-sm"
          >
            <Languages className="w-4 h-4 text-blue-600" />
            {language === 'en' ? '中文' : 'English'}
          </button>
        </div>

        <header className="space-y-4">
          <div className="space-y-2">
            <h1 className="text-3xl font-semibold tracking-tight">
              {t.title} <span className="text-sm font-normal text-gray-400 align-top">{t.beta}</span>
            </h1>
            <p className="text-gray-500">
              {t.description}
            </p>
          </div>
          
          <div className="flex flex-wrap gap-3">
            <ConfigBadge name="Crossref" status={config.crossref} t={t} />
            <ConfigBadge name="OpenAlex" status={config.openalex} t={t} />
            <ConfigBadge name="Semantic Scholar" status={config.semanticScholar} t={t} />
          </div>
        </header>

        {config.semanticScholar.isMandatory && !config.semanticScholar.isConfigured && (
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
            <div className="text-sm text-yellow-800">
              <p className="font-medium">{t.providersUnavailable}</p>
              <p className="mt-1">
                {t.providersSkipped} <span className="font-semibold">Semantic Scholar</span>. {t.addKeys}
              </p>
            </div>
          </div>
        )}

        <ApiGuidance t={t} />

        <section className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 space-y-4">
          <div>
            <label htmlFor="references" className="block text-sm font-medium text-gray-700 mb-2">
              {t.references}
            </label>
            <textarea
              id="references"
              rows={8}
              className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all font-mono text-sm"
              placeholder={t.placeholder}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={loading}
            />
          </div>
          
          <div className="flex items-center justify-between">
            <div className="text-sm text-gray-500">
              {input.split('\n').filter(line => line.trim().length > 0).length} / 20 {t.refCount}
            </div>
            <button
              onClick={handleVerify}
              disabled={loading || input.trim().length === 0}
              className="px-6 py-2.5 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {t.verifyingBtn}
                </>
              ) : (
                t.verifyBtn
              )}
            </button>
          </div>

          {error && (
            <div className="p-4 bg-red-50 text-red-700 rounded-lg border border-red-200 text-sm">
              {error}
            </div>
          )}
        </section>

        {results.length > 0 && (
          <section className="space-y-4">
            <h2 className="text-xl font-medium">{t.results}</h2>
            <div className="space-y-4">
              {results.map((result, index) => (
                <ResultCard key={index} result={result} index={index} getBadgeColor={getBadgeColor} getIcon={getIcon} formatCategory={formatCategory} t={t} />
              ))}
            </div>
          </section>
        )}

      </div>
    </div>
  );
}

function ResultCard({ result, index, getBadgeColor, getIcon, formatCategory, t }: any) {
  const [expanded, setExpanded] = useState(false);

  const isPending = ['queued', 'parsing', 'searching', 'explaining'].includes(result.status);

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
      <div 
        className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${!isPending ? 'cursor-pointer hover:bg-gray-50' : ''}`}
        onClick={() => !isPending && setExpanded(!expanded)}
      >
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-gray-900 truncate" title={result.rawInput}>
            {index + 1}. {result.rawInput}
          </p>
          <div className="flex items-center gap-2 mt-2">
            {isPending ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border bg-blue-50 text-blue-700 border-blue-200">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {result.status === 'queued' && t.statusQueued}
                {result.status === 'parsing' && t.statusParsing}
                {result.status === 'searching' && t.statusSearching}
                {result.status === 'explaining' && t.statusExplaining}
              </span>
            ) : result.status === 'error' ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border bg-red-50 text-red-700 border-red-200">
                <AlertTriangle className="w-3.5 h-3.5" />
                {t.statusError}
              </span>
            ) : (
              <>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${getBadgeColor(result.resultCategory)}`}>
                  {getIcon(result.resultCategory)}
                  {formatCategory(result.resultCategory)}
                </span>
                {result.bestCandidate?.source && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-700">
                    <Database className="w-3 h-3" />
                    {result.bestCandidate.source}
                  </span>
                )}
                <span className="text-xs text-gray-500">
                  Score: {result.confidenceScore}
                </span>
                {result.needsManualReview && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-purple-100 text-purple-800">
                    {t.manualReview}
                  </span>
                )}
              </>
            )}
          </div>
        </div>
        <div className="flex-shrink-0 flex items-center gap-3">
          {result.confirmationUrl && (
            <a 
              href={result.confirmationUrl} 
              target="_blank" 
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-sm text-blue-600 hover:text-blue-800 hover:underline"
              onClick={(e) => e.stopPropagation()}
            >
              <ExternalLink className="w-4 h-4" />
              <span className="hidden sm:inline">{t.openRecord}</span>
            </a>
          )}
          {!isPending && (
            <div className="text-gray-400">
              {expanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
            </div>
          )}
        </div>
      </div>

      {expanded && !isPending && (
        <div className="p-4 border-t border-gray-200 bg-gray-50 space-y-4 text-sm">
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <h3 className="font-medium text-gray-900">{t.parsedMetadata}</h3>
              <div className="bg-white p-3 rounded-lg border border-gray-200 overflow-auto max-h-60">
                <pre className="text-xs text-gray-600 whitespace-pre-wrap">
                  {JSON.stringify(result.parsedMetadata, null, 2)}
                </pre>
              </div>
            </div>
            
            <div className="space-y-3">
              <h3 className="font-medium text-gray-900 flex items-center justify-between">
                {t.bestMatch}
                {result.confirmationUrl && (
                  <a 
                    href={result.confirmationUrl} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 hover:underline font-normal"
                  >
                    <ExternalLink className="w-3 h-3" />
                    {t.verifySource}
                  </a>
                )}
              </h3>
              <div className="bg-white p-3 rounded-lg border border-gray-200 overflow-auto max-h-60">
                {result.bestCandidate ? (
                  <pre className="text-xs text-gray-600 whitespace-pre-wrap">
                    {JSON.stringify(result.bestCandidate, null, 2)}
                  </pre>
                ) : (
                  <p className="text-gray-500 italic">{t.noCandidate}</p>
                )}
              </div>
            </div>
          </div>

          <div className="bg-white p-4 rounded-lg border border-gray-200 space-y-2">
            <h3 className="font-medium text-gray-900">{t.aiExplanation}</h3>
            <p className="text-gray-700 leading-relaxed whitespace-pre-wrap">
              {result.explanation}
            </p>
            
            {result.matchedFields && result.matchedFields.length > 0 && (
              <div className="mt-2 text-xs">
                <span className="font-medium text-green-700">{t.matched}</span>
                <span className="text-gray-600">{result.matchedFields.join(', ')}</span>
              </div>
            )}
            {result.mismatchedFields && result.mismatchedFields.length > 0 && (
              <div className="text-xs">
                <span className="font-medium text-red-700">{t.mismatched}</span>
                <span className="text-gray-600">{result.mismatchedFields.join(', ')}</span>
              </div>
            )}
          </div>

        </div>
      )}
    </div>
  );
}

function ApiGuidance({ t }: { t: any }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="w-full p-4 flex items-center justify-between hover:bg-gray-50 transition-colors"
      >
        <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
          <Key className="w-4 h-4 text-blue-600" />
          {t.apiGuidance}
        </div>
        {isOpen ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
      </button>
      
      {isOpen && (
        <div className="p-4 border-t border-gray-200 bg-gray-50 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white p-4 rounded-lg border border-gray-200 space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-sm">Crossref</h4>
                <span className="text-[10px] px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded">{t.optional}</span>
              </div>
              <p className="text-xs text-gray-500 leading-relaxed">
                {t.crossrefDesc}
              </p>
              <a 
                href="https://www.crossref.org/documentation/retrieve-metadata/rest-api/access-and-authentication/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline"
              >
                {t.applyGuidance} <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="bg-white p-4 rounded-lg border border-gray-200 space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-sm">OpenAlex</h4>
                <span className="text-[10px] px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded">{t.optional}</span>
              </div>
              <p className="text-xs text-gray-500 leading-relaxed">
                {t.openalexDesc}
              </p>
              <a 
                href="https://developers.openalex.org/guides/authentication"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline"
              >
                {t.applyGuidance} <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="bg-white p-4 rounded-lg border border-gray-200 space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-sm">Semantic Scholar</h4>
                <span className="text-[10px] px-1.5 py-0.5 bg-red-100 text-red-700 rounded">{t.mandatory}</span>
              </div>
              <p className="text-xs text-gray-500 leading-relaxed">
                {t.semanticScholarDesc}
              </p>
              <a 
                href="https://www.semanticscholar.org/product/api#api-key"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline"
              >
                {t.applyGuidance} <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
          
          <div className="flex items-start gap-2 p-3 bg-blue-50 rounded-lg border border-blue-100">
            <Info className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
            <p className="text-[11px] text-blue-800">
              {t.apiTip}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function ConfigBadge({ name, status, t }: { name: string, status: { isConfigured: boolean, isMandatory: boolean }, t: any }) {
  const isAvailable = status.isConfigured || !status.isMandatory;
  const isLimited = !status.isConfigured && !status.isMandatory;

  return (
    <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${
      status.isConfigured 
        ? 'bg-green-50 text-green-700 border-green-200' 
        : isAvailable 
          ? 'bg-blue-50 text-blue-700 border-blue-200'
          : 'bg-gray-50 text-gray-500 border-gray-200'
    }`}>
      <Database className="w-3.5 h-3.5" />
      {name}: {status.isConfigured ? t.configured : isAvailable ? t.availableLimited : t.unavailable}
    </div>
  );
}
