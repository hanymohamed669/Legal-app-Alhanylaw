import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, Mail, User as UserIcon, ArrowRight, ShieldCheck, Globe, ExternalLink } from 'lucide-react';
import { useAuth } from '../services/hooks/useAuth';
import { isValidGmail } from '../services/inviteCodes';
import { GavelIcon } from '../components/icons';

const SignUpPage: React.FC = () => {
  const { registerWithCode, loading, error, errorCode, clearError } = useAuth();
  const navigate = useNavigate();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    clearError();
  }, [clearError]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearError();

    if (firstName.trim().length < 2) {
      setLocalError('يرجى إدخال الاسم الأول (حرفين على الأقل).');
      return;
    }
    if (lastName.trim().length < 2) {
      setLocalError('يرجى إدخال الاسم الثاني (حرفين على الأقل).');
      return;
    }
    if (!isValidGmail(email)) {
      setLocalError('يرجى إدخال بريد Gmail صحيح ينتهي بـ @gmail.com.');
      return;
    }
    if (accessCode.trim().replace(/[\s-]+/g, '').length < 8) {
      setLocalError('يرجى إدخال كود الدخول الخاص بك كما أرسله لك مالك التطبيق.');
      return;
    }

    const ok = await registerWithCode({
      firstName,
      lastName,
      email,
      accessCode,
    });
    if (ok) {
      navigate('/');
    }
  };

  const displayError = localError || error;

  return (
    <div className="min-h-screen bg-[#001a33] flex items-center justify-center p-4 py-8">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-2xl p-7 sm:p-9 space-y-6 border border-white/10">
        <div className="text-center">
          <div className="bg-[#003366] w-16 h-16 rounded-full flex items-center justify-center mx-auto shadow-lg mb-4">
            <GavelIcon className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-[#003366] tracking-tight">
            إنشاء حساب جديد
          </h1>
          <p className="font-serif text-sm text-[#ca8a04] tracking-[0.2em] mt-1">
            ALHANYLAW • SIGN UP
          </p>
          <div className="h-1 w-16 bg-[#ca8a04] mx-auto mt-3 rounded-full" />
          <p className="mt-4 text-xs sm:text-sm text-gray-500 leading-relaxed">
            أدخل بريدك في Gmail واسمك الأول والثاني، ثم استخدم كود الدخول المخصص لبريدك من مالك التطبيق.
          </p>
        </div>

        {displayError && (
          <div className="bg-red-50 border-r-4 border-red-500 p-3.5 rounded-l-lg text-right space-y-2">
            <p className="text-sm text-red-800 font-bold leading-relaxed">{displayError}</p>
            {errorCode === 'already-registered' && (
              <Link
                to="/login"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#003366] hover:underline"
              >
                <span>الانتقال إلى صفحة تسجيل الدخول</span>
                <ArrowRight className="w-3.5 h-3.5 rotate-180" />
              </Link>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="signup-first-name" className="block text-xs font-bold text-gray-700 mb-1.5 text-right">
                الاسم الأول
              </label>
              <div className="relative">
                <input
                  id="signup-first-name"
                  type="text"
                  required
                  maxLength={80}
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="مثال: أحمد"
                  className="w-full pr-9 pl-3 py-2.5 border border-gray-300 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366] transition"
                />
                <UserIcon className="w-4 h-4 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            <div>
              <label htmlFor="signup-last-name" className="block text-xs font-bold text-gray-700 mb-1.5 text-right">
                الاسم الثاني
              </label>
              <div className="relative">
                <input
                  id="signup-last-name"
                  type="text"
                  required
                  maxLength={80}
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="مثال: محمد"
                  className="w-full pr-9 pl-3 py-2.5 border border-gray-300 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366] transition"
                />
                <UserIcon className="w-4 h-4 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="signup-email" className="block text-xs font-bold text-gray-700 mb-1.5 text-right">
              البريد الإلكتروني (Gmail)
            </label>
            <div className="relative">
              <input
                id="signup-email"
                type="email"
                dir="ltr"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="example@gmail.com"
                className="w-full pl-9 pr-3 py-2.5 border border-gray-300 rounded-xl text-sm text-gray-900 text-left focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366] transition"
              />
              <Mail className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          <div>
            <label htmlFor="signup-code" className="block text-xs font-bold text-gray-700 mb-1.5 text-right">
              كود الدخول (كلمة المرور)
            </label>
            <div className="relative">
              <input
                id="signup-code"
                type={showCode ? 'text' : 'password'}
                dir="ltr"
                required
                autoComplete="one-time-code"
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value)}
                placeholder="HL-XXXX-XXXX-XXXX"
                className="w-full pl-10 pr-10 py-2.5 border border-gray-300 rounded-xl text-sm font-mono tracking-wider text-gray-900 text-left focus:outline-none focus:ring-2 focus:ring-[#003366]/30 focus:border-[#003366] transition"
              />
              <KeyRound className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <button
                type="button"
                onClick={() => setShowCode((prev) => !prev)}
                aria-label={showCode ? 'إخفاء الكود' : 'إظهار الكود'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#003366]"
              >
                {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-gray-500 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>الكود مرتبط ببريدك الإلكتروني فقط ولا يمكن استخدامه مع أي بريد آخر.</span>
            </p>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl bg-[#003366] hover:bg-[#004d99] text-white text-sm font-bold shadow-md hover:shadow-lg transition-all duration-200 disabled:opacity-60"
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <svg className="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                <span>جاري التحقق وتفعيل الحساب...</span>
              </span>
            ) : (
              <span>تفعيل الحساب والدخول</span>
            )}
          </button>
        </form>

        <div className="pt-4 border-t border-gray-100 text-center space-y-3">
          <p className="text-sm text-gray-500">
            لديك حساب مفعّل بالفعل؟{' '}
            <Link to="/login" className="font-bold text-[#003366] hover:text-[#ca8a04] transition-colors">
              تسجيل الدخول
            </Link>
          </p>
          <Link
            to="/website"
            className="w-full flex items-center justify-between px-4 py-2.5 rounded-xl bg-gradient-to-l from-[#003366] to-[#004d99] hover:from-[#002244] hover:to-[#003366] text-white shadow-sm hover:shadow-md transition-all duration-200 border border-[#ca8a04]/40 group"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#ca8a04]/20 border border-[#ca8a04]/50 flex items-center justify-center shrink-0">
                <Globe className="w-4 h-4 text-[#ffab00] group-hover:scale-110 transition-transform" />
              </div>
              <div className="text-right">
                <div className="text-xs font-bold leading-tight">تصفح الموقع الرسمي</div>
                <div dir="ltr" className="text-[11px] text-[#ffab00]/90 font-mono text-right">
                  alhanylaw.vercel.app
                </div>
              </div>
            </div>
            <ExternalLink className="w-4 h-4 text-[#ffab00] shrink-0" />
          </Link>
          <p className="text-xs text-gray-400">
            جميع الحقوق محفوظة &copy; {new Date().getFullYear()} ALHANYLAW
          </p>
        </div>
      </div>
    </div>
  );
};

export default SignUpPage;
