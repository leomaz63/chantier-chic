import React, { useState } from 'react';
import { useLanguage } from '@/i18n/LanguageContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Users, KeyRound, Trash2, Pencil, Archive, ChevronDown, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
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
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [showArchived, setShowArchived] = useState(false);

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
      const { data } = await supabase.from('attendance').select('worker_id, date').order('date', { ascending: false });
      const map = new Map<string, string>();
      data?.forEach((a: any) => { if (!map.has(a.worker_id)) map.set(a.worker_id, a.date); });
      return map;
    },
  });

  const activeWorkers = workers?.filter((w) => w.is_active) || [];
  const archivedWorkers = workers?.filter((w) => !w.is_active) || [];

  const getWorkerStatus = (workerId: string) => {
    const lastDate = lastAttendance?.get(workerId);
    if (!lastDate) return 'late';
    return differenceInCalendarDays(new Date(), new Date(lastDate)) <= 4 ? 'upToDate' : 'late';
  };

  const createWorker = useMutation({
    mutationFn: async () => {
      // Création du compte via l'Edge Function (service role) : fiche worker
      // + compte Supabase Auth + rôle, en une seule opération.
      const { data, error } = await supabase.functions.invoke('admin-workers', {
        body: { action: 'create', name: newName, password: newPassword, vacation_days: parseInt(newVacationDays) || 25 },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
    },
    onSuccess: () => {
      toast.success(t('common.save'));
      setNewName(''); setNewPassword(''); setNewVacationDays('25'); setShowCreate(false);
      queryClient.invalidateQueries({ queryKey: ['workers-all'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const updateWorkerName = useMutation({
    mutationFn: async () => {
      if (!editId) return;
      const { error } = await supabase.from('workers').update({ name: editName }).eq('id', editId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t('admin.nameUpdated'));
      setEditId(null);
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
      const { data, error } = await supabase.functions.invoke('admin-workers', {
        body: { action: 'reset_password', worker_id: resetPasswordId, password: resetPasswordValue },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
    },
    onSuccess: () => {
      toast.success(t('admin.passwordSet'));
      setResetPasswordId(null); setResetPasswordValue('');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // Migration : crée les comptes Auth des compagnons existants qui n'en ont pas.
  const workersWithoutAccount = (workers || []).filter((w: any) => w.is_active && !w.auth_user_id);
  const syncAccounts = useMutation({
    mutationFn: async (defaultPassword: string) => {
      const { data, error } = await supabase.functions.invoke('admin-workers', {
        body: { action: 'sync', default_password: defaultPassword },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: () => {
      toast.success(t('admin.accountsSynced'));
      queryClient.invalidateQueries({ queryKey: ['workers-all'] });
    },
    onError: (e: Error) => toast.error(e.message),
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

  const renderWorkerCard = (w: any) => {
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
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1 text-sm text-muted-foreground">
              <span>{t('admin.vacationDaysAllowed')}:</span>
              <Input type="number" className="w-16 h-7 text-sm" value={w.vacation_days_allowed}
                onChange={(e) => updateVacationDays.mutate({ id: w.id, days: parseInt(e.target.value) || 0 })} />
            </div>
            <div className="flex items-center gap-1 ml-auto">
              <Button variant="ghost" size="sm" onClick={() => { setEditId(w.id); setEditName(w.name); }}>
                <Pencil className="w-3 h-3" />
              </Button>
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
  };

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
              <Button className="w-full" onClick={() => createWorker.mutate()} disabled={!newName.trim() || !newPassword.trim()}>{t('common.create')}</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {workersWithoutAccount.length > 0 && (
        <Card className="border-warning/40 bg-warning/5">
          <CardContent className="py-3 flex items-center justify-between gap-3 flex-wrap">
            <p className="text-sm text-foreground">
              {t('admin.accountsMissing')} ({workersWithoutAccount.length})
            </p>
            <Button
              size="sm"
              variant="outline"
              disabled={syncAccounts.isPending}
              onClick={() => {
                const pw = window.prompt(t('admin.syncPasswordPrompt'));
                if (pw) syncAccounts.mutate(pw);
              }}
            >
              <KeyRound className="w-3 h-3 mr-1" />
              {t('admin.createAccounts')}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Edit name dialog */}
      <Dialog open={!!editId} onOpenChange={(open) => { if (!open) setEditId(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t('admin.editName')}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <Input placeholder={t('admin.workerName')} value={editName} onChange={(e) => setEditName(e.target.value)} />
            <Button className="w-full" onClick={() => updateWorkerName.mutate()} disabled={!editName.trim()}>{t('common.save')}</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reset password dialog */}
      <Dialog open={!!resetPasswordId} onOpenChange={(open) => { if (!open) setResetPasswordId(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t('admin.resetPassword')}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <Input type="password" placeholder={t('admin.newPassword')} value={resetPasswordValue} onChange={(e) => setResetPasswordValue(e.target.value)} />
            <Button className="w-full" onClick={() => resetPassword.mutate()} disabled={!resetPasswordValue.trim()}>{t('admin.setPassword')}</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Active workers */}
      <div className="grid gap-3">
        {activeWorkers.map(renderWorkerCard)}
        {activeWorkers.length === 0 && (
          <p className="text-muted-foreground text-center py-8">{t('common.noData')}</p>
        )}
      </div>

      {/* Archived folder */}
      {archivedWorkers.length > 0 && (
        <Collapsible open={showArchived} onOpenChange={setShowArchived}>
          <CollapsibleTrigger asChild>
            <Button variant="outline" className="w-full justify-between">
              <span className="flex items-center gap-2">
                <Archive className="w-4 h-4" />
                {t('admin.archivedFolder')} ({archivedWorkers.length})
              </span>
              {showArchived ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-3 grid gap-3">
            {archivedWorkers.map(renderWorkerCard)}
          </CollapsibleContent>
        </Collapsible>
      )}
    </div>
  );
};

export default AdminWorkers;
