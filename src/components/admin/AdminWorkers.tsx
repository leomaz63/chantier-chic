import React, { useState } from 'react';
import { useLanguage } from '@/i18n/LanguageContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Users, KeyRound, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { differenceInCalendarDays } from 'date-fns';

const AdminWorkers: React.FC = () => {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newVacationDays, setNewVacationDays] = useState('25');
  const [resetPasswordId, setResetPasswordId] = useState<string | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');

  const { data: workers } = useQuery({
    queryKey: ['workers-all'],
    queryFn: async () => {
      const { data } = await supabase.from('workers').select('*').order('name');
      return data || [];
    },
  });

  const { data: lastAttendance } = useQuery({
    queryKey: ['last-attendance-all'],
    queryFn: async () => {
      const { data } = await supabase
        .from('attendance')
        .select('worker_id, date')
        .order('date', { ascending: false });
      // Get latest date per worker
      const map = new Map<string, string>();
      data?.forEach((a: any) => {
        if (!map.has(a.worker_id)) map.set(a.worker_id, a.date);
      });
      return map;
    },
  });

  const getWorkerStatus = (workerId: string) => {
    const lastDate = lastAttendance?.get(workerId);
    if (!lastDate) return 'late';
    const days = differenceInCalendarDays(new Date(), new Date(lastDate));
    return days <= 4 ? 'upToDate' : 'late';
  };

  const createWorker = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.from('workers').insert({
        name: newName,
        vacation_days_allowed: parseInt(newVacationDays) || 25,
      }).select().single();
      if (error) throw error;
      // Set password
      await supabase.rpc('set_worker_password', { p_worker_id: data.id, p_password: newPassword });
    },
    onSuccess: () => {
      toast.success(t('common.save'));
      setNewName('');
      setNewPassword('');
      setNewVacationDays('25');
      setShowCreate(false);
      queryClient.invalidateQueries({ queryKey: ['workers-all'] });
    },
  });

  const toggleActive = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase.from('workers').update({ is_active }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['workers-all'] }),
  });

  const deleteWorker = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('workers').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t('admin.workerDeleted'));
      queryClient.invalidateQueries({ queryKey: ['workers-all'] });
    },
  });

  const resetPassword = useMutation({
    mutationFn: async () => {
      if (!resetPasswordId) return;
      await supabase.rpc('set_worker_password', { p_worker_id: resetPasswordId, p_password: resetPasswordValue });
    },
    onSuccess: () => {
      toast.success(t('admin.passwordSet'));
      setResetPasswordId(null);
      setResetPasswordValue('');
    },
  });

  const updateVacationDays = useMutation({
    mutationFn: async ({ id, days }: { id: string; days: number }) => {
      const { error } = await supabase.from('workers').update({ vacation_days_allowed: days } as any).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t('common.save'));
      queryClient.invalidateQueries({ queryKey: ['workers-all'] });
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-foreground">{t('admin.manageWorkers')}</h2>
        <Dialog open={showCreate} onOpenChange={setShowCreate}>
          <DialogTrigger asChild>
            <Button><Plus className="w-4 h-4 mr-1" />{t('admin.createWorker')}</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>{t('admin.createWorker')}</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <Input placeholder={t('admin.workerName')} value={newName} onChange={(e) => setNewName(e.target.value)} />
              <Input type="password" placeholder={t('auth.password')} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
              <Input type="number" placeholder={t('admin.vacationDaysAllowed')} value={newVacationDays} onChange={(e) => setNewVacationDays(e.target.value)} />
              <Button className="w-full" onClick={() => createWorker.mutate()} disabled={!newName.trim() || !newPassword.trim()}>
                {t('common.create')}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Reset password dialog */}
      <Dialog open={!!resetPasswordId} onOpenChange={(open) => { if (!open) setResetPasswordId(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t('admin.resetPassword')}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <Input type="password" placeholder={t('admin.newPassword')} value={resetPasswordValue} onChange={(e) => setResetPasswordValue(e.target.value)} />
            <Button className="w-full" onClick={() => resetPassword.mutate()} disabled={!resetPasswordValue.trim()}>
              {t('admin.setPassword')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <div className="grid gap-3">
        {workers?.map((w: any) => {
          const status = getWorkerStatus(w.id);
          return (
            <Card key={w.id}>
              <CardContent className="py-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Users className="w-5 h-5 text-primary" />
                    <p className="font-semibold text-foreground">{w.name}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={status === 'upToDate' ? 'default' : 'destructive'}>
                      {status === 'upToDate' ? t('admin.upToDate') : t('admin.late')}
                    </Badge>
                    <Badge variant={w.is_active ? 'default' : 'secondary'}>
                      {w.is_active ? t('common.active') : t('common.archived')}
                    </Badge>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="flex items-center gap-1 text-sm text-muted-foreground">
                    <span>{t('admin.vacationDaysAllowed')}:</span>
                    <Input
                      type="number"
                      className="w-16 h-7 text-sm"
                      value={w.vacation_days_allowed}
                      onChange={(e) => updateVacationDays.mutate({ id: w.id, days: parseInt(e.target.value) || 0 })}
                    />
                  </div>
                  <div className="flex items-center gap-1 ml-auto">
                    <Button variant="outline" size="sm" onClick={() => setResetPasswordId(w.id)}>
                      <KeyRound className="w-3 h-3 mr-1" />{t('admin.resetPassword')}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => toggleActive.mutate({ id: w.id, is_active: !w.is_active })}>
                      {w.is_active ? t('admin.archiveSite') : t('admin.activateSite')}
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="destructive" size="sm"><Trash2 className="w-3 h-3" /></Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>{t('admin.deleteWorker')}</AlertDialogTitle>
                          <AlertDialogDescription>{t('admin.deleteWorkerConfirm')}</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
                          <AlertDialogAction onClick={() => deleteWorker.mutate(w.id)}>{t('common.delete')}</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
        {(!workers || workers.length === 0) && (
          <p className="text-muted-foreground text-center py-8">{t('common.noData')}</p>
        )}
      </div>
    </div>
  );
};

export default AdminWorkers;
