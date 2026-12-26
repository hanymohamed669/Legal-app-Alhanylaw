
import React from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { GoogleAuthProvider } from './context/GoogleAuthContext';
import LoginPage from './pages/LoginPage';
import SignUpPage from './pages/SignUpPage';
import InviteCodesPage from './pages/InviteCodesPage';
import DashboardPage from './pages/DashboardPage';
import CasesPage from './pages/CasesPage';
import CaseDetailPage from './pages/CaseDetailPage';
import CalendarPage from './pages/CalendarPage';
import DocumentsPage from './pages/DocumentsPage';
import TasksPage from './pages/TasksPage';
import TeamPage from './pages/TeamPage';
import SettingsPage from './pages/SettingsPage';
import Layout from './components/Layout';
import ClientsPage from './pages/ClientsPage';
import ArchivePage from './pages/ArchivePage';
import WebsitePage from './pages/WebsitePage';
import ProfilePage from './pages/ProfilePage';
import AccountsPage from './pages/AccountsPage';
import MyAccountPage from './pages/MyAccountPage';

const PrivateRoute: React.FC<{ children: React.ReactElement }> = ({ children }) => {
  const { user, loading } = useAuth();
  
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
      </div>
    );
  }
  
  return user ? children : <Navigate to="/login" />;
};

const OwnerRoute: React.FC<{ children: React.ReactElement }> = ({ children }) => {
  const { user, isOwner, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!user) return <Navigate to="/login" />;
  if (!isOwner) return <Navigate to="/" />;
  return children;
};

const AppRoutes: React.FC = () => {
    const { user, loading } = useAuth();

    if (loading) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-100">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
        </div>
      );
    }

    return (
        <Routes>
            <Route path="/login" element={user ? <Navigate to="/" /> : <LoginPage />} />
            <Route path="/signup" element={user ? <Navigate to="/" /> : <SignUpPage />} />
            <Route path="/website" element={user ? <Layout><WebsitePage /></Layout> : <WebsitePage />} />
            <Route 
                path="/" 
                element={
                    <PrivateRoute>
                        <Layout>
                            <DashboardPage />
                        </Layout>
                    </PrivateRoute>
                } 
            />
            <Route 
                path="/cases" 
                element={
                    <PrivateRoute>
                        <Layout>
                            <CasesPage />
                        </Layout>
                    </PrivateRoute>
                } 
            />
            <Route 
                path="/archive" 
                element={
                    <PrivateRoute>
                        <Layout>
                            <ArchivePage />
                        </Layout>
                    </PrivateRoute>
                } 
            />
            <Route 
                path="/cases/:caseId" 
                element={
                    <PrivateRoute>
                        <Layout>
                            <CaseDetailPage />
                        </Layout>
                    </PrivateRoute>
                } 
            />
            <Route 
                path="/calendar" 
                element={
                    <PrivateRoute>
                        <Layout>
                            <CalendarPage />
                        </Layout>
                    </PrivateRoute>
                } 
            />
             <Route 
                path="/clients" 
                element={
                    <PrivateRoute>
                        <Layout>
                            <ClientsPage />
                        </Layout>
                    </PrivateRoute>
                } 
            />
            <Route 
                path="/documents" 
                element={
                    <PrivateRoute>
                        <Layout>
                            <DocumentsPage />
                        </Layout>
                    </PrivateRoute>
                } 
            />
            <Route 
                path="/tasks" 
                element={
                    <PrivateRoute>
                        <Layout>
                            <TasksPage />
                        </Layout>
                    </PrivateRoute>
                } 
            />
             <Route 
                path="/team" 
                element={
                    <PrivateRoute>
                        <Layout>
                            <TeamPage />
                        </Layout>
                    </PrivateRoute>
                } 
            />
            <Route 
                path="/invite-codes" 
                element={
                    <OwnerRoute>
                        <Layout>
                            <InviteCodesPage />
                        </Layout>
                    </OwnerRoute>
                } 
            />
            <Route 
                path="/accounts" 
                element={
                    <OwnerRoute>
                        <Layout>
                            <AccountsPage />
                        </Layout>
                    </OwnerRoute>
                } 
            />
            <Route 
                path="/accounts/:accountId" 
                element={
                    <OwnerRoute>
                        <Layout>
                            <AccountsPage />
                        </Layout>
                    </OwnerRoute>
                } 
            />
            <Route 
                path="/my-account" 
                element={
                    <PrivateRoute>
                        <Layout>
                            <MyAccountPage />
                        </Layout>
                    </PrivateRoute>
                } 
            />
            <Route 
                path="/profile" 
                element={
                    <PrivateRoute>
                        <Layout>
                            <ProfilePage />
                        </Layout>
                    </PrivateRoute>
                } 
            />
            {/* The settings page is no longer configurable from the UI */}
            {/* Kept for users who might have it bookmarked */}
            <Route 
                path="/settings" 
                element={
                    <PrivateRoute>
                        <Layout>
                            <SettingsPage />
                        </Layout>
                    </PrivateRoute>
                } 
            />
            <Route path="*" element={<Navigate to="/" />} />
        </Routes>
    );
};


const App: React.FC = () => {
  return (
    <AuthProvider>
        <div className="bg-slate-200 min-h-screen font-sans">
            <HashRouter>
                <AppRoutes/>
            </HashRouter>
        </div>
    </AuthProvider>
  );
};

export default App;