import React, { useState, useEffect } from 'react';
import { useLanguage } from '@/i18n/LanguageContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Settings, MapPin, KeyRound, Palmtree } from 'lucide-react';
import { toast } from 'sonner';

const AdminSettings: React.FC = () => {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [gdRate, setGdRate] = useState('');
  const [adminPw, setAdminPw] = useState('');

  const { data: settings } = useQuery({
    queryKey: ['app-settings'],
    queryFn: async () => {
      const { data } = await supabase.from('app_settings').select('*');
      const map: Record<string, string> = {};
      data?.forEach((s: any) => { map[s.key] = s.value; });
      return map;
    },
  });

  useEffect(() => {
    if (settings) {
      setGdRate(settings.grand_deplacement_daily_rate || '90');
    }
  }, [settings]);

  const updateSetting = useMutation({
    mutationFn: async ({ key, value }: { key: string; value: string }) => {
      const { error } = await supabase
        .from('app_settings')
        .update({ value } as any)
        .eq('key', key);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t('admin.settingsSaved'));
      queryClient.invalidateQueries({ queryKey: ['app-settings'] });
    },
  });

  const { data: vacationRequests } = useQuery({
    queryKey: ['vacation-requests-pending'],
    queryFn: async () => {
      const { data } = await supabase
        .from('vacation_requests')
        .select('*, workers(name)')
        .eq('status', 'pending')
        .order('created_at', { ascending: false });
      return data || [];
    },
  });

  const changeAdminPassword = useMutation({
    mutationFn: async (password: string) => {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t('admin.passwordSet'));
      setAdminPw('');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const updateVacation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase.from('vacation_requests').update({ status } as any).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t('common.save'));
      queryClient.invalidateQueries({ queryKey: ['vacation-requests-pending'] });
    },
  });

  return (
    <div className="space-y-4">
      {/* Vacation requests */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Palmtree className="w-5 h-5 text-primary" />
            {t('admin.vacationRequests')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {vacationRequests && vacationRequests.length > 0 ? (
            <div className="space-y-3">
              {vacationRequests.map((v: any) => (
                <div key={v.id} className="flex items-center justify-between py-2 px-3 rounded-md bg-muted/50">
                  <div>
                    <p className="font-semibold text-foreground">{v.workers?.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {v.start_date} → {v.end_date} ({v.days_count}j)
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => updateVacation.mutate({ id: v.id, status: 'approved' })}>
                      {t('admin.approveVacation')}
                    </Button>
                    <Button size="sm" variant="destructive" onClick={() => updateVacation.mutate({ id: v.id, status: 'rejected' })}>
                      {t('admin.rejectVacation')}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">{t('common.noData')}</p>
          )}
        </CardContent>
      </Card>

      {/* Grand deplacement rate */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MapPin className="w-5 h-5 text-primary" />
            {t('admin.grandDeplacementRate')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-3">
            <Input
              type="number"
              value={gdRate}
              onChange={(e) => setGdRate(e.target.value)}
              className="w-32"
            />
            <span className="text-muted-foreground">€ / {t('common.days')}</span>
            <Button onClick={() => updateSetting.mutate({ key: 'grand_deplacement_daily_rate', value: gdRate })}>
              {t('common.save')}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Admin password — via Supabase Auth (plus jamais stocké en clair) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-primary" />
            {t('admin.resetPassword')} (Associé)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-3">
            <Input
              type="password"
              placeholder={t('admin.newPassword')}
              value={adminPw}
              onChange={(e) => setAdminPw(e.target.value)}
              className="flex-1"
            />
            <Button
              onClick={() => changeAdminPassword.mutate(adminPw)}
              disabled={adminPw.trim().length < 6 || changeAdminPassword.isPending}
            >
              {t('common.save')}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">{t('admin.passwordMinLength')}</p>
        </CardContent>
      </Card>
    </div>
  );
};

export default AdminSettings;
