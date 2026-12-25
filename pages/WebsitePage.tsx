import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Globe, Home, Lock, LogIn, RotateCw, UserPlus } from 'lucide-react';
import { useAuth } from '../services/hooks/useAuth';
import { GavelIcon } from '../components/icons';

const OFFICIAL_WEBSITE_URL = 'https://alhanylaw.vercel.app/';
const OFFICIAL_WEBSITE_HOST = 'alhanylaw.vercel.app';

const WebsitePage: React.FC = () => {
  const { user } = useAuth();
  const [iframeKey, setIframeKey] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  const handleRefresh = () => {
    setIsLoading(true);
    setIframeKey((prev) => prev + 1);
  };

  const handleGoHome = () => {
    setIsLoading(true);
    setIframeKey((prev) => prev + 1);
  };

  return (
    <div className={user ? 'flex flex-col flex-1 min-h-0 h-full gap-2.5' : 'flex flex-col h-screen bg-[#001a33]'}>
      {/* Top Bar */}
      <div
        className={
          user
            ? 'bg-white rounded-xl shadow-sm border border-slate-200/80 px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shrink-0'
            : 'bg-[#002244] border-b border-white/10 px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-lg'
        }
      >
        {/* Brand / Title */}
        <div className="flex items-center gap-2.5 min-w-0">
          {!user ? (
            <Link to="/login" className="flex items-center gap-2.5 group shrink-0">
              <div className="w-9 h-9 rounded-full bg-[#ca8a04] flex items-center justify-center shadow-md">
                <GavelIcon className="w-5 h-5 text-[#001a33]" />
              </div>
              <div className="text-right">
                <div className="text-sm font-bold text-white leading-tight group-hover:text-[#ffab00] transition-colors">
                  الموقع الرسمي
                </div>
                <div className="font-serif text-[11px] text-[#ffab00] tracking-[0.18em]">
                  ALHANYLAW
                </div>
              </div>
            </Link>
          ) : (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-[#003366] to-[#004d99] flex items-center justify-center shadow-sm shrink-0">
                <Globe className="w-5 h-5 text-[#ffab00]" />
              </div>
              <div className="text-right min-w-0">
                <h1 className="text-sm sm:text-base font-bold text-[#003366] leading-tight truncate">
                  الموقع الرسمي لمكتب ALHANYLAW
                </h1>
                <p className="text-[11px] text-slate-500 hidden sm:block">
                  تصفح الموقع بالكامل مباشرة داخل التطبيق
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Center Address Bar */}
        <div
          dir="ltr"
          className={`hidden md:flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-mono border min-w-0 max-w-xs flex-1 justify-center ${
            user
              ? 'bg-slate-50 border-slate-200 text-slate-700'
              : 'bg-[#001a33]/80 border-white/15 text-slate-200'
          }`}
        >
          <Lock className={`w-3.5 h-3.5 shrink-0 ${user ? 'text-emerald-600' : 'text-emerald-400'}`} />
          <span className="truncate select-all">{OFFICIAL_WEBSITE_HOST}</span>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={handleGoHome}
            title="الصفحة الرئيسية للموقع"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              user
                ? 'bg-slate-100 text-[#003366] hover:bg-slate-200'
                : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            <Home className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">الرئيسية</span>
          </button>

          <button
            type="button"
            onClick={handleRefresh}
            title="تحديث الصفحة"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              user
                ? 'bg-slate-100 text-[#003366] hover:bg-slate-200'
                : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            <RotateCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">تحديث</span>
          </button>

          <a
            href={OFFICIAL_WEBSITE_URL}
            target="_blank"
            rel="noopener noreferrer"
            title="فتح الموقع في تبويب جديد"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              user
                ? 'bg-[#003366] text-white hover:bg-[#004d99]'
                : 'bg-[#ca8a04] text-[#001a33] hover:bg-[#ffab00]'
            }`}
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">فتح خارجياً</span>
          </a>

          {!user && (
            <>
              <div className="h-5 w-px bg-white/15 mx-0.5 hidden sm:block" />
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold text-white border border-white/25 hover:bg-white/10 transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>دخول</span>
              </Link>
              <Link
                to="/signup"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-[#004d99] hover:bg-[#0060bf] transition-colors"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>تسجيل</span>
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Embedded Website Frame */}
      <div
        className={
          user
            ? 'relative flex-1 min-h-0 w-full bg-white rounded-xl overflow-hidden shadow-md border border-slate-200/80'
            : 'relative flex-1 min-h-0 w-full bg-white overflow-hidden'
        }
      >
        {isLoading && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-slate-50/95 gap-3 p-6 text-center">
            <div className="relative flex items-center justify-center">
              <div className="w-14 h-14 rounded-full border-4 border-[#003366]/15 border-t-[#ca8a04] animate-spin" />
              <Globe className="w-6 h-6 text-[#003366] absolute" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#003366]">جاري تحميل الموقع الرسمي...</p>
              <p dir="ltr" className="text-xs text-slate-500 font-mono mt-1">
                {OFFICIAL_WEBSITE_HOST}
              </p>
            </div>
          </div>
        )}

        <iframe
          key={iframeKey}
          src={OFFICIAL_WEBSITE_URL}
          title="ALHANYLAW Official Website"
          onLoad={() => setIsLoading(false)}
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
          referrerPolicy="no-referrer-when-downgrade"
          className="w-full h-full border-0 bg-white"
        />
      </div>
    </div>
  );
};

export default WebsitePage;
