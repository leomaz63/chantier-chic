import React, { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/i18n/LanguageContext';
import { LanguageToggle } from '@/components/LanguageToggle';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { HardHat, Shield, ArrowLeft, Lock, Mail } from 'lucide-react';

const LoginPage: React.FC = () => {
  const { loginAsWorker, loginAsAdmin } = useAuth();
  const { t } = useLanguage();
  const [mode, setMode] = useState<'select' | 'worker' | 'admin'>('select');
  const [selectedWorker, setSelectedWorker] = useState('');
  const [workerPassword, setWorkerPassword] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const { data: workers } = useQuery({
    queryKey: ['login-directory'],
    queryFn: async () => {
      // Annuaire minimal (id + nom) exposé par une fonction SECURITY DEFINER :
      // rien d'autre n'est lisible sans session.
      const { data } = await supabase.rpc('get_login_directory');
      return data || [];
    },
  });

  const handleWorkerLogin = async () => {
    if (!selectedWorker) return;
    setError('');
    setIsLoading(true);
    const success = await loginAsWorker(selectedWorker, workerPassword);
    setIsLoading(false);
    if (!success) setError(t('auth.wrongPassword'));
  };

  const handleAdminLogin = async () => {
    setError('');
    setIsLoading(true);
    const success = await loginAsAdmin(adminEmail.trim(), adminPassword);
    setIsLoading(false);
    if (!success) setError(t('auth.wrongPassword'));
  };

  if (mode === 'select') {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 relative overflow-hidden">
        {/* Background decoration */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute -top-40 -right-40 w-80 h-80 rounded-full gradient-primary opacity-[0.07] blur-3xl" />
          <div className="absolute -bottom-40 -left-40 w-96 h-96 rounded-full gradient-primary opacity-[0.05] blur-3xl" />
        </div>

        <div className="absolute top-4 right-4 z-10 flex items-center gap-2">
          <ThemeToggle />
          <LanguageToggle />
        </div>

        <div className="relative z-10 flex flex-col items-center page-enter">
          {/* Logo */}
          <div className="mb-8 text-center">
            <div className="inline-flex items-center justify-center w-24 h-24 rounded-3xl gradient-primary shadow-primary-glow mb-5 animate-float">
              <HardHat className="w-12 h-12 text-primary-foreground" />
            </div>
            <h1 className="text-4xl font-extrabold text-foreground tracking-tight">
              {t('app.title')}
            </h1>
            <p className="text-muted-foreground mt-2 text-base">
              Gestion de présence & chantiers
            </p>
          </div>

          {/* Buttons */}
          <div className="flex flex-col gap-4 w-full max-w-sm stagger-children">
            <Button
              size="xl"
              className="w-full gradient-primary text-primary-foreground shadow-primary-glow hover:shadow-xl transition-all duration-300 hover:-translate-y-0.5 rounded-2xl h-16 text-lg font-bold"
              onClick={() => setMode('worker')}
            >
              <HardHat className="w-6 h-6 mr-3" />
              {t('auth.workerLogin')}
            </Button>
            <Button
              size="xl"
              className="w-full gradient-dark text-accent-foreground shadow-strong hover:shadow-xl transition-all duration-300 hover:-translate-y-0.5 rounded-2xl h-16 text-lg font-bold"
              onClick={() => setMode('admin')}
            >
              <Shield className="w-6 h-6 mr-3" />
              {t('auth.adminLogin')}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'worker') {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 relative overflow-hidden">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute -top-40 -right-40 w-80 h-80 rounded-full gradient-primary opacity-[0.07] blur-3xl" />
        </div>
        <div className="absolute top-4 right-4 z-10 flex items-center gap-2">
          <ThemeToggle />
          <LanguageToggle />
        </div>
        <div className="w-full max-w-sm relative z-10 page-enter">
          <Card className="glass-card border-0 shadow-strong overflow-hidden">
            <div className="h-2 gradient-primary w-full" />
            <CardHeader className="pb-4 pt-6">
              <CardTitle className="flex items-center gap-3 text-xl">
                <div className="w-10 h-10 rounded-xl gradient-primary flex items-center justify-center shadow-primary-glow">
                  <HardHat className="w-5 h-5 text-primary-foreground" />
                </div>
                {t('auth.workerLogin')}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pb-6">
              <Select value={selectedWorker} onValueChange={setSelectedWorker}>
                <SelectTrigger className="h-12 rounded-xl bg-muted/50 border-border/50 focus:border-primary transition-colors">
                  <SelectValue placeholder={t('auth.selectWorker')} />
                </SelectTrigger>
                <SelectContent>
                  {workers?.map((w) => (
                    <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  type="password"
                  placeholder={t('auth.password')}
                  value={workerPassword}
                  onChange={(e) => setWorkerPassword(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleWorkerLogin()}
                  className="h-12 pl-10 rounded-xl bg-muted/50 border-border/50 focus:border-primary transition-colors"
                />
              </div>
              {error && (
                <div className="flex items-center gap-2 text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-lg animate-fade-in">
                  <span>⚠️</span> {error}
                </div>
              )}
              <Button
                size="lg"
                className="w-full gradient-primary text-primary-foreground shadow-primary-glow rounded-xl h-12 font-bold transition-all duration-300 hover:-translate-y-0.5"
                onClick={handleWorkerLogin}
                disabled={!selectedWorker || !workerPassword || isLoading}
              >
                {isLoading ? (
                  <div className="animate-spin w-5 h-5 border-2 border-primary-foreground border-t-transparent rounded-full" />
                ) : (
                  t('auth.login')
                )}
              </Button>
              <Button
                variant="ghost"
                className="w-full text-muted-foreground hover:text-foreground rounded-xl"
                onClick={() => { setMode('select'); setError(''); }}
              >
                <ArrowLeft className="w-4 h-4 mr-2" />
                {t('common.back')}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -left-40 w-80 h-80 rounded-full gradient-dark opacity-[0.05] blur-3xl" />
      </div>
        <div className="absolute top-4 right-4 z-10 flex items-center gap-2">
          <ThemeToggle />
          <LanguageToggle />
        </div>
      <div className="w-full max-w-sm relative z-10 page-enter">
        <Card className="glass-card border-0 shadow-strong overflow-hidden">
          <div className="h-2 gradient-dark w-full" />
          <CardHeader className="pb-4 pt-6">
            <CardTitle className="flex items-center gap-3 text-xl">
              <div className="w-10 h-10 rounded-xl gradient-dark flex items-center justify-center">
                <Shield className="w-5 h-5 text-accent-foreground" />
              </div>
              {t('auth.adminLogin')}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pb-6">
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                type="email"
                placeholder={t('auth.adminEmail')}
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                className="h-12 pl-10 rounded-xl bg-muted/50 border-border/50 focus:border-primary transition-colors"
              />
            </div>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                type="password"
                placeholder={t('auth.password')}
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAdminLogin()}
                className="h-12 pl-10 rounded-xl bg-muted/50 border-border/50 focus:border-primary transition-colors"
              />
            </div>
            {error && (
              <div className="flex items-center gap-2 text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-lg animate-fade-in">
                <span>⚠️</span> {error}
              </div>
            )}
            <Button
              size="lg"
              className="w-full gradient-dark text-accent-foreground shadow-strong rounded-xl h-12 font-bold transition-all duration-300 hover:-translate-y-0.5"
              onClick={handleAdminLogin}
              disabled={!adminEmail.trim() || !adminPassword || isLoading}
            >
              {isLoading ? (
                <div className="animate-spin w-5 h-5 border-2 border-accent-foreground border-t-transparent rounded-full" />
              ) : (
                t('auth.login')
              )}
            </Button>
            <Button
              variant="ghost"
              className="w-full text-muted-foreground hover:text-foreground rounded-xl"
              onClick={() => { setMode('select'); setError(''); }}
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              {t('common.back')}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default LoginPage;
