import React, { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/i18n/LanguageContext';
import { LanguageToggle } from '@/components/LanguageToggle';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { HardHat, Shield } from 'lucide-react';

const LoginPage: React.FC = () => {
  const { loginAsWorker, loginAsAdmin } = useAuth();
  const { t } = useLanguage();
  const [mode, setMode] = useState<'select' | 'worker' | 'admin'>('select');
  const [selectedWorker, setSelectedWorker] = useState('');
  const [workerPassword, setWorkerPassword] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const { data: workers } = useQuery({
    queryKey: ['workers-login'],
    queryFn: async () => {
      const { data } = await supabase
        .from('workers')
        .select('*')
        .eq('is_active', true)
        .order('name');
      return data || [];
    },
  });

  const handleWorkerLogin = async () => {
    const worker = workers?.find((w) => w.id === selectedWorker);
    if (!worker) return;
    setError('');
    setIsLoading(true);
    const success = await loginAsWorker(worker.id, worker.name, workerPassword);
    setIsLoading(false);
    if (!success) {
      setError(t('auth.wrongPassword'));
    }
  };

  const handleAdminLogin = async () => {
    setError('');
    setIsLoading(true);
    const success = await loginAsAdmin(adminPassword);
    setIsLoading(false);
    if (!success) {
      setError(t('auth.wrongPassword'));
    }
  };

  if (mode === 'select') {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
        <div className="absolute top-4 right-4">
          <LanguageToggle />
        </div>
        <div className="mb-8 text-center">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-primary/10 mb-4">
            <HardHat className="w-10 h-10 text-primary" />
          </div>
          <h1 className="text-3xl font-bold text-foreground">{t('app.title')}</h1>
        </div>
        <div className="flex flex-col gap-4 w-full max-w-sm">
          <Button size="xl" className="w-full" onClick={() => setMode('worker')}>
            <HardHat className="w-5 h-5 mr-2" />
            {t('auth.workerLogin')}
          </Button>
          <Button size="xl" variant="worker" className="w-full" onClick={() => setMode('admin')}>
            <Shield className="w-5 h-5 mr-2" />
            {t('auth.adminLogin')}
          </Button>
        </div>
      </div>
    );
  }

  if (mode === 'worker') {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
        <div className="absolute top-4 right-4">
          <LanguageToggle />
        </div>
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <HardHat className="w-5 h-5 text-primary" />
              {t('auth.workerLogin')}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Select value={selectedWorker} onValueChange={setSelectedWorker}>
              <SelectTrigger>
                <SelectValue placeholder={t('auth.selectWorker')} />
              </SelectTrigger>
              <SelectContent>
                {workers?.map((w) => (
                  <SelectItem key={w.id} value={w.id}>
                    {w.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              type="password"
              placeholder={t('auth.password')}
              value={workerPassword}
              onChange={(e) => setWorkerPassword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleWorkerLogin()}
            />
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button size="lg" className="w-full" onClick={handleWorkerLogin} disabled={!selectedWorker || !workerPassword || isLoading}>
              {t('auth.login')}
            </Button>
            <Button variant="ghost" className="w-full" onClick={() => { setMode('select'); setError(''); }}>
              {t('common.back')}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
      <div className="absolute top-4 right-4">
        <LanguageToggle />
      </div>
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-primary" />
            {t('auth.adminLogin')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input
            type="password"
            placeholder={t('auth.password')}
            value={adminPassword}
            onChange={(e) => setAdminPassword(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAdminLogin()}
          />
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button size="lg" className="w-full" onClick={handleAdminLogin} disabled={!adminPassword || isLoading}>
            {t('auth.login')}
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => { setMode('select'); setError(''); }}>
            {t('common.back')}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};

export default LoginPage;
