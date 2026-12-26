
import React, { useEffect, useState } from 'react';
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../services/hooks/useAuth';
import { getMySharedAccounts } from '../services/accounts';
import { UserRole } from '../types';
import { DashboardIcon, CaseIcon, CalendarIcon, TaskIcon, TeamIcon, LogoutIcon, GavelIcon, ChevronDownIcon, BellIcon, ClockIcon, UsersIcon, ArchiveIcon, SearchIcon } from './icons';
import { useNotifications } from '../services/hooks/useNotifications';
import { Menu, X, KeyRound, Globe, UserCircle, Wallet } from 'lucide-react';

type NavItemProps = {
  to: string;
  icon: React.ReactElement<{ className?: string }>;
  label: string;
  onClick?: () => void;
};

const NavItem: React.FC<NavItemProps> = ({ to, icon, label, onClick }) => {
    const location = useLocation();
    const isActive = location.pathname === to || (to === '/calendar' && location.pathname.startsWith('/sessions'));
  
    return (
        <NavLink
            to={to}
            onClick={onClick}
            className={`flex items-center px-4 py-3 text-sm font-medium rounded-lg transition-colors duration-200 ${
            isActive
                ? 'bg-[#004d99] text-white shadow-inner'
                : 'text-gray-300 hover:bg-[#004d99]/50 hover:text-white'
            }`}
        >
            <span className="ml-3">{label}</span>
            {React.cloneElement(icon, { className: 'w-5 h-5' })}
        </NavLink>
    );
};


const Sidebar: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
    const { user, isOwner, logout } = useAuth();
    const canManageTeam = user?.role === UserRole.ADMIN || user?.role === UserRole.PARTNER;
    const [hasSharedAccount, setHasSharedAccount] = useState(false);

    useEffect(() => {
        if (!user || isOwner) {
            setHasSharedAccount(false);
            return;
        }
        let active = true;
        getMySharedAccounts()
            .then((items) => {
                if (active) setHasSharedAccount(items.length > 0);
            })
            .catch(() => {
                if (active) setHasSharedAccount(false);
            });
        return () => {
            active = false;
        };
    }, [user, isOwner]);

    return (
        <>
            {/* Mobile Overlay */}
            <div 
                className={`fixed inset-0 bg-black/50 z-40 md:hidden transition-opacity duration-300 ${isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
                onClick={onClose}
            />
            
            {/* Sidebar Container */}
            <div className={`fixed inset-y-0 right-0 w-64 bg-[#003366] text-on-primary z-50 transform transition-transform duration-300 ease-in-out md:relative md:translate-x-0 ${isOpen ? 'translate-x-0' : 'translate-x-full'} flex flex-col shadow-2xl md:shadow-none`}>
                <div className="flex items-center justify-between h-20 px-4 border-b border-primary-light/20">
                    <div className="flex items-center">
                        <GavelIcon className="w-8 h-8 text-secondary ml-3" />
                        <div className="text-right">
                            <h1 className="text-xl font-bold">إدارة قانونية</h1>
                            <p className="font-serif text-xs text-secondary tracking-widest">ALHANYLAW</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="md:hidden text-white hover:text-secondary">
                        <X className="w-6 h-6" />
                    </button>
                </div>
                <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
                    <NavItem to="/" icon={<DashboardIcon />} label="لوحة التحكم" onClick={onClose} />
                    <NavItem to="/cases" icon={<CaseIcon />} label="القضايا" onClick={onClose} />
                    <NavItem to="/archive" icon={<ArchiveIcon />} label="الأرشيف" onClick={onClose} />
                    <NavItem to="/calendar" icon={<CalendarIcon />} label="التقويم" onClick={onClose} />
                    <NavItem to="/clients" icon={<UsersIcon />} label="العملاء" onClick={onClose} />
                    {user?.role !== UserRole.CLIENT && (
                        <NavItem to="/tasks" icon={<TaskIcon />} label="المهام" onClick={onClose} />
                    )}
                    {canManageTeam && (
                        <NavItem to="/team" icon={<TeamIcon />} label="الفريق" onClick={onClose} />
                    )}
                    {isOwner && (
                        <>
                            <NavItem to="/accounts" icon={<Wallet />} label="حسابات الموكلين" onClick={onClose} />
                            <NavItem to="/invite-codes" icon={<KeyRound />} label="أكواد الدخول" onClick={onClose} />
                        </>
                    )}
                    {!isOwner && hasSharedAccount && (
                        <NavItem to="/my-account" icon={<Wallet />} label="حسابي المالي" onClick={onClose} />
                    )}
                    <div className="pt-3 mt-3 border-t border-white/10">
                        <NavLink
                            to="/website"
                            onClick={onClose}
                            className={({ isActive }) =>
                                `flex items-center justify-between px-4 py-3 text-sm font-bold rounded-xl transition-all duration-200 border ${
                                    isActive
                                        ? 'bg-[#ca8a04] text-[#001a33] border-[#ffab00] shadow-lg'
                                        : 'bg-[#002244]/80 text-[#ffab00] border-[#ca8a04]/40 hover:bg-[#ca8a04] hover:text-[#001a33] hover:border-[#ffab00]'
                                }`
                            }
                        >
                            <div className="flex items-center gap-2.5">
                                <Globe className="w-5 h-5 shrink-0" />
                                <span>الموقع الرسمي</span>
                            </div>
                            <span className="text-[10px] font-serif tracking-wider opacity-80">WEB</span>
                        </NavLink>
                    </div>
                </nav>
                <div className="p-4 border-t border-primary-light/20">
                    <button
                        onClick={() => {
                            logout();
                            onClose();
                        }}
                        className="flex items-center w-full px-4 py-3 text-sm font-medium text-gray-300 rounded-lg hover:bg-primary-dark/50 hover:text-white transition-colors duration-200"
                    >
                        <span className="ml-3">تسجيل الخروج</span>
                        <LogoutIcon className="w-5 h-5" />
                    </button>
                </div>
            </div>
        </>
    );
};

const NotificationBell: React.FC = () => {
    const { notifications } = useNotifications();
    const [isOpen, setIsOpen] = useState(false);

    return (
        <div className="relative">
            <button onClick={() => setIsOpen(!isOpen)} className="relative text-gray-500 hover:text-primary">
                <BellIcon className="w-6 h-6" />
                {notifications.length > 0 && (
                    <span className="absolute top-0 right-0 block h-2.5 w-2.5 rounded-full bg-red-500 border-2 border-surface"></span>
                )}
            </button>
            {isOpen && (
                <div className="absolute left-0 mt-2 w-80 bg-surface rounded-lg shadow-xl py-1 z-20">
                    <div className="font-bold text-sm text-gray-700 px-4 py-2 border-b text-right">الإشعارات</div>
                    {notifications.length > 0 ? (
                        <ul className="max-h-96 overflow-y-auto">
                            {notifications.map(n => (
                                <li key={n.id} className="px-4 py-3 hover:bg-gray-100 border-b last:border-b-0 text-right">
                                    <p className="text-sm text-gray-800 font-medium">{n.message}</p>
                                    <div className="flex items-center justify-end text-xs text-gray-500 mt-1">
                                        <span>{n.timeUntil} {n.session && `في ${new Date(n.session.dateTime).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}`}</span>
                                        <ClockIcon className="w-3 h-3 mr-1" />
                                    </div>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-sm text-gray-500 text-center p-4">لا توجد إشعارات جديدة.</p>
                    )}
                </div>
            )}
        </div>
    );
}

const Header: React.FC<{ onMenuClick: () => void }> = ({ onMenuClick }) => {
    const { user, isOwner } = useAuth();
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const navigate = useNavigate();
    const location = useLocation();

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault();
        const targetPath = location.pathname.startsWith('/archive') ? '/archive' : '/cases';
        navigate(`${targetPath}?search=${encodeURIComponent(searchQuery)}`);
    };

    if (!user) return null;

    return (
        <header className="bg-surface h-20 flex items-center justify-between px-4 md:px-8 shadow-sm z-30">
             <div className="flex items-center flex-1 max-w-lg">
                <button onClick={onMenuClick} className="md:hidden p-2 ml-2 text-gray-600 hover:text-primary">
                    <Menu className="w-6 h-6" />
                </button>
                <form onSubmit={handleSearch} className="flex-1">
                    <div className="relative">
                        <input
                            type="search"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="بحث شامل..."
                            className="w-full pl-4 pr-10 py-2 border rounded-full bg-background focus:ring-primary-light focus:border-primary-light text-right"
                        />
                        <button type="submit" className="absolute right-3 top-1/2 -translate-y-1/2">
                            <SearchIcon className="w-5 h-5 text-gray-400" />
                        </button>
                    </div>
                </form>
             </div>
             <div className="flex items-center space-x-3 md:space-x-5 space-x-reverse">
                <Link
                    to="/website"
                    title="تصفح الموقع الرسمي ALHANYLAW"
                    className="inline-flex items-center gap-2 px-2.5 sm:px-3.5 py-2 rounded-full bg-gradient-to-l from-[#003366] to-[#004d99] hover:from-[#002244] hover:to-[#003366] text-white text-xs font-bold shadow-sm hover:shadow-md transition-all duration-200 border border-[#ca8a04]/40 shrink-0"
                >
                    <Globe className="w-4 h-4 text-[#ffab00] shrink-0" />
                    <span className="hidden sm:inline">الموقع الرسمي</span>
                </Link>
                <NotificationBell />
                <div className="relative">
                    <button onClick={() => setDropdownOpen(!dropdownOpen)} className="flex items-center space-x-3 space-x-reverse">
                        <img src={user.avatarUrl} alt="User Avatar" className="w-8 h-8 md:w-10 md:h-10 rounded-full" />
                        <div className="hidden sm:block text-right">
                            <div className="text-sm font-semibold text-on-surface">{user.name}</div>
                            <div className="text-xs text-gray-500">
                                {isOwner ? 'المستشار' : user.role === UserRole.CLIENT ? 'موكل' : user.role === UserRole.SECRETARY ? 'سكرتير' : user.role === UserRole.PARTNER ? 'شريك' : user.role}
                            </div>
                        </div>
                        <ChevronDownIcon className={`w-4 h-4 md:w-5 md:h-5 text-gray-500 transition-transform ${dropdownOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {dropdownOpen && (
                        <div className="absolute left-0 mt-2 w-48 bg-surface rounded-xl shadow-xl border border-slate-100 py-1.5 z-20">
                            <Link
                                to="/profile"
                                onClick={() => setDropdownOpen(false)}
                                className="flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-[#003366] hover:bg-slate-100 text-right transition-colors"
                            >
                                <UserCircle className="w-4 h-4 text-[#ca8a04] shrink-0" />
                                <span>الملف الشخصي</span>
                            </Link>
                        </div>
                    )}
                </div>
            </div>
        </header>
    );
};

const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const isWebsiteRoute = location.pathname.startsWith('/website');

  const getGradientClass = () => {
    const { pathname } = location;
    if (pathname.startsWith('/website')) return 'bg-gradient-to-br from-[#001a33]/10 to-slate-200';
    if (pathname.startsWith('/cases')) return 'bg-gradient-to-br from-primary to-slate-400';
    if (pathname.startsWith('/archive')) return 'bg-gradient-to-br from-slate-600 to-stone-500';
    if (pathname.startsWith('/clients')) return 'bg-gradient-to-br from-teal-600 to-sky-400';
    if (pathname.startsWith('/calendar')) return 'bg-gradient-to-br from-purple-600 to-slate-400';
    if (pathname.startsWith('/team')) return 'bg-gradient-to-br from-green-700 to-slate-500';
    if (pathname.startsWith('/tasks')) return 'bg-gradient-to-br from-slate-700 to-slate-500';
    return 'bg-gradient-to-br from-slate-50 to-slate-200';
  };

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header onMenuClick={() => setIsSidebarOpen(true)} />
        <main className={`flex-1 min-h-0 ${isWebsiteRoute ? 'flex flex-col overflow-hidden p-2 md:p-3' : 'overflow-x-hidden overflow-y-auto p-4 md:p-8'} ${getGradientClass()}`}>
            {children}
        </main>
      </div>
    </div>
  );
};

export default Layout;
